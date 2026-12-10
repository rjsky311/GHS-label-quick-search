from collections import Counter, deque
from contextlib import asynccontextmanager
from dataclasses import dataclass
from fastapi import FastAPI, APIRouter, HTTPException, Request, Path as ApiPath, Query
from fastapi.responses import Response, StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from ipaddress import ip_address
import json
import os
import secrets
import logging
from pathlib import Path
from typing import List, Optional, Dict, Any, Tuple
import uuid
from datetime import datetime, timezone
import httpx
import asyncio
from io import BytesIO
from openpyxl import Workbook
from openpyxl.styles import Border, Side
import csv
import random
import re
import subprocess
import threading
import time
from cachetools import TTLCache
from pilot_store import (
    APPROVED_MANUAL_ENTRY_STATUS,
    APPROVED_ALIAS_STATUS,
    PilotStore,
    ReviewQueueLimitError,
    infer_locale,
    normalize_compact_text,
)
from api_models import (
    CASQuery,
    ChemicalResult,
    DictionaryAliasPayload,
    DictionaryCorrectionRequestPayload,
    DictionaryCorrectionRequestStatusPayload,
    DictionaryManualEntryPayload,
    DictionaryMissQueryPayload,
    DictionaryMissQueryResolutionPayload,
    DictionaryMissQueryRetentionPayload,
    DictionaryReferenceLinkPayload,
    ExportRequest,
    GHSReport,
    MAX_EXPORT_ROWS,
    TelemetryEventPayload,
    WorkspaceDocumentPayload,
)
from agent_label_summary import (
    DEFAULT_LOOKUP_BASE_URL,
    AgentLabelSummaryV0,
    build_agent_label_summary_v0,
)
from api_validation import (
    WORKSPACE_DOC_TYPES,
    MAX_ADMIN_NAME_LENGTH,
    MAX_ALIAS_TEXT_LENGTH,
    MAX_CORRECTION_CANDIDATE_JSON_CHARS,
    MAX_MISS_CONTEXT_JSON_CHARS,
    MAX_MISS_CONTEXT_SCALAR_CHARS,
    MAX_MISS_QUERY_LENGTH,
    MAX_PUBLIC_SEARCH_QUERY_LENGTH,
    MAX_REFERENCE_PRIORITY,
    MAX_WORKSPACE_DOCUMENT_JSON_CHARS,
    _is_safe_reference_url,
    _preferred_duplicate_reference_link,
    _reference_link_type_rank,
    _safe_reference_link_type,
    _sanitize_dictionary_miss_context,
    is_valid_cas,
    normalize_cas,
)

# Import expanded chemical dictionaries (1714 CAS entries, 1863 English entries)
# + alias dictionaries for common/colloquial chemical names
from chemical_dict import (
    CAS_TO_ZH, CAS_TO_EN, CHEMICAL_NAMES_ZH_EXPANDED,
    EN_TO_CAS, ZH_TO_CAS, ALIASES_ZH, ALIASES_EN,
)
from h_code_translations import H_CODE_MISSING_TEXT_ZH, H_CODE_TRANSLATIONS
from p_code_translations import P_CODE_TRANSLATIONS, P_CODE_TEXTS_EN
from reviewed_cas_resolutions import REVIEWED_CAS_RESOLUTIONS, foreign_report_numbers
from export_helpers import (
    EXPORT_DATA_HEADERS,
    _add_export_pilot_summary_sheet,
    add_export_results_sheet,
    build_export_data_row,
    build_export_triage_sheets,
    spreadsheet_safe,
)
from pilot_admin_routes import create_pilot_admin_router
from observability import emit_structured_event, record_telemetry_event
from pdf_render import (
    PdfRenderBusyError,
    PdfRenderError,
    PdfRenderUnavailableError,
    PrintPdfRenderer,
    PrintPdfRequest,
)
from resource_limits import PublicJsonBodyLimitMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')


APP_VERSION = "1.10.0"


def _bounded_env_int(
    name: str,
    default: int,
    *,
    minimum: int,
    maximum: int,
) -> int:
    raw_value = os.environ.get(name)
    try:
        value = int(raw_value) if raw_value is not None else default
    except (TypeError, ValueError):
        value = default
    return max(minimum, min(maximum, value))


def _resolve_build_git_sha() -> str:
    """Resolve a deploy commit SHA from hosting metadata, falling back to git."""
    for key in (
        "VITE_GIT_SHA",
        "GITHUB_SHA",
        "RAILWAY_GIT_COMMIT_SHA",
        "SOURCE_COMMIT",
        "COMMIT_SHA",
        "SOURCE_VERSION",
        "BUILD_GIT_SHA",
    ):
        value = (os.environ.get(key) or "").strip()
        if value:
            return value

    try:
        result = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=ROOT_DIR.parent,
            check=False,
            capture_output=True,
            text=True,
            timeout=2,
        )
    except Exception:
        return ""
    if result.returncode != 0:
        return ""
    return result.stdout.strip()


BUILD_GIT_SHA = _resolve_build_git_sha()
PUBLIC_APP_URL = (
    os.environ.get("PUBLIC_APP_URL") or DEFAULT_LOOKUP_BASE_URL
).strip().rstrip("/")
PILOT_STORE_PATH = Path(os.environ.get("PILOT_STORE_PATH") or (ROOT_DIR / "data" / "pilot.db"))
pilot_store = PilotStore(PILOT_STORE_PATH)
ADMIN_API_TOKEN = (os.environ.get("ADMIN_API_TOKEN") or "").strip()
CAPTURE_DICTIONARY_MISSES = (
    (os.environ.get("CAPTURE_DICTIONARY_MISSES") or "").strip().lower()
    in {"1", "true", "yes", "on"}
)
RATE_LIMIT_STORAGE_URI = (
    os.environ.get("RATE_LIMIT_STORAGE_URI")
    or os.environ.get("LIMITS_STORAGE_URI")
    or os.environ.get("REDIS_URL")
    or ""
).strip()

# Shared httpx client (initialized in lifespan)
shared_http_client: Optional[httpx.AsyncClient] = None
pdf_renderer = PrintPdfRenderer()

# In-memory caches (TTL = 24 hours)
PUBCHEM_RESPONSE_MAX_BYTES = _bounded_env_int(
    "PUBCHEM_RESPONSE_MAX_BYTES",
    8 * 1024 * 1024,
    minimum=64 * 1024,
    maximum=64 * 1024 * 1024,
)
GHS_CACHE_MAX_BYTES = _bounded_env_int(
    "GHS_CACHE_MAX_BYTES",
    64 * 1024 * 1024,
    minimum=1024 * 1024,
    maximum=512 * 1024 * 1024,
)
_GHS_CACHE_ENTRY_OVERHEAD_BYTES = 64


def _ghs_cache_entry_size(value: tuple) -> int:
    data, retrieved_at = value
    payload_bytes = json.dumps(
        data,
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode("utf-8")
    timestamp_bytes = str(retrieved_at).encode("utf-8")
    return (
        len(payload_bytes)
        + len(timestamp_bytes)
        + _GHS_CACHE_ENTRY_OVERHEAD_BYTES
    )


# CID lookup remains entry-bounded; GHS payloads are byte-bounded.
cid_cache: TTLCache = TTLCache(maxsize=5000, ttl=86400)
# (ranked substance records, earliest record's CID) per CAS, for looking past a top
# record with no GHS data.
cid_candidates: TTLCache = TTLCache(maxsize=5000, ttl=86400)
# A runner-up record may stand in only with real support. Below a quarter of the
# top record's votes, the records of a CAS start to include unrelated compounds:
# for polyethylenimine (25987-06-8), a nitrile at 4 votes against 17.
CID_ALTERNATE_MIN_VOTES = 3
CID_ALTERNATE_MIN_SHARE = 0.25
CID_ALTERNATE_MAX_TRIES = 4
ghs_cache: TTLCache = TTLCache(
    maxsize=GHS_CACHE_MAX_BYTES,
    ttl=86400,
    getsizeof=_ghs_cache_entry_size,
)
ops_counters: Counter = Counter()
ops_recent_events = deque(maxlen=50)
OPS_STALE_THRESHOLD_HOURS = float(os.environ.get("OPS_STALE_THRESHOLD_HOURS", "12"))
SEARCH_CHEMICAL_TIMEOUT_SECONDS = float(
    os.environ.get("SEARCH_CHEMICAL_TIMEOUT_SECONDS", "24")
)

# ─── Outbound PubChem concurrency gate ──────────────────────
#
# Limits how many concurrent PubChem requests this process can have in
# flight regardless of how many client requests come in. Without this
# gate, a single burst of batch searches (100 CAS numbers × 3-4 PubChem
# calls each) could blow past PubChem's published rate limits and get
# the whole deploy temporarily blocked. 8 is a conservative default
# that still benefits from the shared httpx client's keep-alive pool.
PUBCHEM_OUTBOUND_CONCURRENCY = int(os.environ.get("PUBCHEM_CONCURRENCY", "8"))
_pubchem_semaphore = asyncio.Semaphore(PUBCHEM_OUTBOUND_CONCURRENCY)
PUBCHEM_MIN_REQUEST_INTERVAL_SECONDS = float(
    os.environ.get("PUBCHEM_MIN_REQUEST_INTERVAL_SECONDS", "0.22")
)
_pubchem_rate_lock = asyncio.Lock()
_last_pubchem_request_monotonic = 0.0


async def _wait_for_pubchem_rate_slot() -> None:
    """Pace outbound PubChem requests to stay under public usage limits."""
    global _last_pubchem_request_monotonic
    if PUBCHEM_MIN_REQUEST_INTERVAL_SECONDS <= 0:
        return

    async with _pubchem_rate_lock:
        now = time.monotonic()
        wait_seconds = (
            _last_pubchem_request_monotonic
            + PUBCHEM_MIN_REQUEST_INTERVAL_SECONDS
            - now
        )
        if wait_seconds > 0:
            await asyncio.sleep(wait_seconds)
            now = time.monotonic()
        _last_pubchem_request_monotonic = now


def _record_ops_counter(key: str, amount: int = 1) -> None:
    ops_counters[key] += amount


def _record_ops_event(event_type: str, **payload: Any) -> None:
    event = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "type": event_type,
        **payload,
    }
    ops_recent_events.append(event)
    emit_structured_event(event_type, source="backend", payload=event)


def _parse_iso_ts(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _cache_age_hours(retrieved_at: Optional[str]) -> Optional[float]:
    parsed = _parse_iso_ts(retrieved_at)
    if parsed is None:
        return None
    return max(0.0, (datetime.now(timezone.utc) - parsed).total_seconds() / 3600)


def _cache_age_bucket(age_hours: float) -> str:
    if age_hours < 1:
        return "<1h"
    if age_hours < 6:
        return "1-6h"
    if age_hours < 12:
        return "6-12h"
    if age_hours < 24:
        return "12-24h"
    return "24h+"


def _observe_ghs_cache_hit(cid: int, retrieved_at: Optional[str]) -> None:
    _record_ops_counter("cache.ghs.hit")
    age_hours = _cache_age_hours(retrieved_at)
    if age_hours is None:
        return
    _record_ops_counter(f"cache.ghs.age_bucket.{_cache_age_bucket(age_hours)}")
    if age_hours >= OPS_STALE_THRESHOLD_HOURS:
        _record_ops_counter("cache.ghs.stale_hit")
        _record_ops_event(
            "cache_stale_hit",
            cid=cid,
            age_hours=round(age_hours, 2),
            threshold_hours=OPS_STALE_THRESHOLD_HOURS,
        )


def _record_upstream_failure(kind: str, url: str, attempt: int, **payload: Any) -> None:
    _record_ops_counter("upstream.total")
    _record_ops_counter(f"upstream.{kind}")
    _record_ops_event(
        "upstream_error",
        kind=kind,
        attempt=attempt,
        url=url,
        **payload,
    )


def _require_admin(request: Request) -> None:
    if not ADMIN_API_TOKEN:
        raise HTTPException(
            status_code=503,
            detail="Admin API is not configured on this server.",
        )

    supplied_token = (request.headers.get("x-ghs-admin-key") or "").strip()
    if not supplied_token:
        raise HTTPException(status_code=401, detail="Admin key required.")

    if not secrets.compare_digest(supplied_token, ADMIN_API_TOKEN):
        raise HTTPException(status_code=403, detail="Invalid admin key.")


def _ensure_workspace_doc_type(doc_type: str) -> str:
    if doc_type not in WORKSPACE_DOC_TYPES:
        raise HTTPException(status_code=404, detail=f"Unsupported workspace document: {doc_type}")
    return doc_type


def _is_cas_like_query(query: str) -> bool:
    return bool(re.match(r"^[\d-]+$", query.strip()))


def _normalize_valid_lookup_cas(cas: Optional[str]) -> Optional[str]:
    normalized = normalize_cas(str(cas or ""))
    return normalized if normalized and is_valid_cas(normalized) else None


@dataclass(frozen=True)
class _NameAutocompleteEntry:
    locale: str
    name: str
    cas_number: str
    alias: Optional[str] = None


@dataclass(frozen=True)
class _NameResolutionIndex:
    manual_pairs: Dict[str, list[tuple[str, str]]]
    alias_pairs: Dict[str, list[tuple[str, str]]]
    manual_exact: Dict[str, Dict[str, str]]
    manual_compact: Dict[str, Dict[str, str]]
    seed_exact: Dict[str, Dict[str, str]]
    alias_exact: Dict[str, Dict[str, str]]
    combined_exact: Dict[str, Dict[str, str]]
    combined_compact: Dict[str, Dict[str, str]]
    autocomplete_entries: list[_NameAutocompleteEntry]
    names_by_cas: Dict[str, Dict[str, str]]


_NAME_RESOLUTION_INDEX_CACHE: Dict[str, Any] = {
    "store_id": None,
    "version": None,
    "seed_signature": None,
    "index": None,
}
_NAME_RESOLUTION_INDEX_LOCK = threading.RLock()


def _seed_dictionary_signature() -> tuple[int, int, int, int, int, int]:
    return (
        len(ZH_TO_CAS),
        len(EN_TO_CAS),
        len(CAS_TO_ZH),
        len(CAS_TO_EN),
        len(ALIASES_ZH),
        len(ALIASES_EN),
    )


def _dictionary_data_version() -> int:
    return int(getattr(pilot_store, "dictionary_data_version", 0))


def _manual_pairs_from_entries(entries: list[dict[str, Any]], locale: str) -> list[tuple[str, str]]:
    pairs: list[tuple[str, str]] = []
    for entry in entries:
        if locale == "zh":
            name = (entry.get("name_zh") or "").strip()
        else:
            name = (entry.get("name_en") or "").strip().lower()
        if name:
            pairs.append((name, entry["cas_number"]))
    return pairs


def _alias_pairs_from_aliases(aliases: list[dict[str, Any]], locale: str) -> list[tuple[str, str]]:
    pairs: list[tuple[str, str]] = []
    for alias in aliases:
        key = (alias.get("alias_text") or "").strip()
        if not key:
            continue
        pairs.append((key.lower() if locale == "en" else key, alias["cas_number"]))
    return pairs


def _last_valid_match_map(pairs: list[tuple[str, str]]) -> Dict[str, str]:
    matches: Dict[str, str] = {}
    for key, cas in pairs:
        normalized = _normalize_valid_lookup_cas(cas)
        if key and normalized:
            matches[key] = normalized
    return matches


def _first_valid_match_map(pairs: list[tuple[str, str]]) -> Dict[str, str]:
    matches: Dict[str, str] = {}
    for key, cas in pairs:
        normalized = _normalize_valid_lookup_cas(cas)
        if key and normalized and key not in matches:
            matches[key] = normalized
    return matches


def _unique_valid_match_map(pairs: list[tuple[str, str]]) -> Dict[str, str]:
    buckets: Dict[str, set[str]] = {}
    for key, cas in pairs:
        normalized = _normalize_valid_lookup_cas(cas)
        if key and normalized:
            buckets.setdefault(key, set()).add(normalized)
    return {
        key: next(iter(matches))
        for key, matches in buckets.items()
        if len(matches) == 1
    }


def _alias_resolution_rank(alias: dict[str, Any]) -> tuple[float, int]:
    try:
        confidence = float(alias.get("confidence") or 0)
    except (TypeError, ValueError):
        confidence = 0.0
    try:
        hit_count = int(alias.get("hit_count") or 0)
    except (TypeError, ValueError):
        hit_count = 0
    return (-confidence, -hit_count)


def _compact_lookup_from_exact(exact_map: Dict[str, str], locale: str) -> Dict[str, str]:
    return _unique_valid_match_map([
        (normalize_compact_text(key, locale=locale), cas)
        for key, cas in exact_map.items()
    ])


def _build_name_resolution_index() -> _NameResolutionIndex:
    manual_entries = pilot_store.list_manual_entries(
        status=APPROVED_MANUAL_ENTRY_STATUS,
        public_only=True,
    )
    aliases_by_locale = {
        locale: pilot_store.list_aliases(
            status=APPROVED_ALIAS_STATUS,
            locale=locale,
            public_only=True,
        )
        for locale in ("zh", "en")
    }

    manual_pairs = {
        locale: _manual_pairs_from_entries(manual_entries, locale)
        for locale in ("zh", "en")
    }
    alias_pairs = {
        locale: _alias_pairs_from_aliases(aliases_by_locale[locale], locale)
        for locale in ("zh", "en")
    }

    seed_exact = {
        "zh": dict(ZH_TO_CAS),
        "en": dict(EN_TO_CAS),
    }
    manual_exact = {
        locale: _last_valid_match_map(manual_pairs[locale])
        for locale in ("zh", "en")
    }
    manual_compact = {
        locale: _unique_valid_match_map([
            (normalize_compact_text(name, locale=locale), cas)
            for name, cas in manual_pairs[locale]
        ])
        for locale in ("zh", "en")
    }
    alias_exact: Dict[str, Dict[str, str]] = {}
    for locale in ("zh", "en"):
        ranked_aliases = sorted(aliases_by_locale[locale], key=_alias_resolution_rank)
        alias_exact[locale] = _first_valid_match_map([
            (
                normalize_compact_text(alias.get("alias_text"), locale=locale),
                alias.get("cas_number"),
            )
            for alias in ranked_aliases
        ])

    combined_exact: Dict[str, Dict[str, str]] = {}
    for locale in ("zh", "en"):
        combined = dict(seed_exact[locale])
        for key, cas in manual_pairs[locale]:
            combined[key] = cas
        for key, cas in alias_pairs[locale]:
            if key not in combined:
                combined[key] = cas
        combined_exact[locale] = combined

    combined_compact = {
        locale: _compact_lookup_from_exact(combined_exact[locale], locale)
        for locale in ("zh", "en")
    }

    names_by_cas: Dict[str, Dict[str, str]] = {}
    for cas, name in CAS_TO_EN.items():
        normalized = _normalize_valid_lookup_cas(cas)
        if normalized and name:
            names_by_cas.setdefault(normalized, {})["name_en"] = name
    for cas, name in CAS_TO_ZH.items():
        normalized = _normalize_valid_lookup_cas(cas)
        if normalized and name:
            names_by_cas.setdefault(normalized, {})["name_zh"] = name
    for entry in manual_entries:
        normalized = _normalize_valid_lookup_cas(entry.get("cas_number"))
        if not normalized:
            continue
        name_en = (entry.get("name_en") or "").strip()
        name_zh = (entry.get("name_zh") or "").strip()
        if name_en:
            names_by_cas.setdefault(normalized, {})["name_en"] = name_en
        if name_zh:
            names_by_cas.setdefault(normalized, {})["name_zh"] = name_zh

    autocomplete_entries: list[_NameAutocompleteEntry] = []
    for name, cas in ZH_TO_CAS.items():
        autocomplete_entries.append(
            _NameAutocompleteEntry("zh", name, cas, name if name in ALIASES_ZH else None)
        )
    for name, cas in EN_TO_CAS.items():
        autocomplete_entries.append(
            _NameAutocompleteEntry("en", name, cas, name if name in ALIASES_EN else None)
        )
    for name, cas in manual_pairs["zh"]:
        autocomplete_entries.append(_NameAutocompleteEntry("zh", name, cas))
    for name, cas in manual_pairs["en"]:
        autocomplete_entries.append(_NameAutocompleteEntry("en", name, cas))
    for alias_text, cas in alias_pairs["zh"]:
        autocomplete_entries.append(_NameAutocompleteEntry("zh", alias_text, cas, alias_text))
    for alias_text, cas in alias_pairs["en"]:
        autocomplete_entries.append(_NameAutocompleteEntry("en", alias_text, cas, alias_text))

    return _NameResolutionIndex(
        manual_pairs=manual_pairs,
        alias_pairs=alias_pairs,
        manual_exact=manual_exact,
        manual_compact=manual_compact,
        seed_exact=seed_exact,
        alias_exact=alias_exact,
        combined_exact=combined_exact,
        combined_compact=combined_compact,
        autocomplete_entries=autocomplete_entries,
        names_by_cas=names_by_cas,
    )


def _get_name_resolution_index() -> _NameResolutionIndex:
    store_id = id(pilot_store)
    version = _dictionary_data_version()
    seed_signature = _seed_dictionary_signature()
    cached_index = _NAME_RESOLUTION_INDEX_CACHE.get("index")
    if (
        cached_index is not None
        and _NAME_RESOLUTION_INDEX_CACHE.get("store_id") == store_id
        and _NAME_RESOLUTION_INDEX_CACHE.get("version") == version
        and _NAME_RESOLUTION_INDEX_CACHE.get("seed_signature") == seed_signature
    ):
        return cached_index

    with _NAME_RESOLUTION_INDEX_LOCK:
        cached_index = _NAME_RESOLUTION_INDEX_CACHE.get("index")
        if (
            cached_index is not None
            and _NAME_RESOLUTION_INDEX_CACHE.get("store_id") == store_id
            and _NAME_RESOLUTION_INDEX_CACHE.get("version") == version
            and _NAME_RESOLUTION_INDEX_CACHE.get("seed_signature") == seed_signature
        ):
            return cached_index

        index = _build_name_resolution_index()
        _NAME_RESOLUTION_INDEX_CACHE.update(
            {
                "store_id": store_id,
                "version": version,
                "seed_signature": seed_signature,
                "index": index,
            }
        )
        return index


def _manual_name_pairs(locale: str) -> list[tuple[str, str]]:
    return list(_get_name_resolution_index().manual_pairs.get(locale, []))


def _approved_alias_pairs(locale: str) -> list[tuple[str, str]]:
    return list(_get_name_resolution_index().alias_pairs.get(locale, []))


def _combined_lookup_map(locale: str) -> Dict[str, str]:
    return dict(_get_name_resolution_index().combined_exact.get(locale, {}))


def _compact_exact_match(query: str, locale: str) -> Optional[str]:
    compact_query = normalize_compact_text(query, locale=locale)
    if not compact_query:
        return None

    return _get_name_resolution_index().combined_compact.get(locale, {}).get(compact_query)


def _build_reference_links(
    cas_number: Optional[str],
    cid: Optional[int],
    name_en: Optional[str] = None,
) -> List[Dict[str, Any]]:
    links: list[dict[str, Any]] = []

    if cid:
        links.append(
            {
                "label": "PubChem Safety & Hazards",
                "url": f"https://pubchem.ncbi.nlm.nih.gov/compound/{cid}#section=Safety-and-Hazards",
                "link_type": "sds",
                "source": "pubchem",
                "priority": 10,
            }
        )
        links.append(
            {
                "label": "PubChem Compound Overview",
                "url": f"https://pubchem.ncbi.nlm.nih.gov/compound/{cid}",
                "link_type": "reference",
                "source": "pubchem",
                "priority": 40,
            }
        )
    if cas_number:
        links.append(
            {
                "label": "ECHA Substance Search",
                "url": f"https://chem.echa.europa.eu/substance-search?searchText={cas_number}",
                "link_type": "regulatory",
                "source": "echa",
                "priority": 20,
            }
        )
    if cas_number or name_en:
        links.append(
            {
                "label": "NIOSH Pocket Guide",
                "url": "https://www.cdc.gov/niosh/npg/default.html",
                "link_type": "occupational",
                "source": "niosh",
                "priority": 60,
            }
        )

    if cas_number:
        for link in pilot_store.list_reference_links(cas_number):
            url = link["url"]
            if not _is_safe_reference_url(url):
                continue
            links.append(
                {
                    "label": link["label"],
                    "url": url,
                    "link_type": _safe_reference_link_type(link.get("linkType")),
                    "source": str(link.get("source") or "manual").strip() or "manual",
                    "priority": link["priority"],
                }
            )

    deduped_by_url: dict[str, dict[str, Any]] = {}
    for link in links:
        current = deduped_by_url.get(link["url"])
        deduped_by_url[link["url"]] = (
            _preferred_duplicate_reference_link(current, link) if current else link
        )

    return sorted(
        deduped_by_url.values(),
        key=lambda item: (
            _reference_link_type_rank(item),
            item["priority"],
            item["label"],
        ),
    )


def _record_dictionary_miss(query: str, query_kind: str, endpoint: str, *, context: Optional[Dict[str, Any]] = None) -> None:
    if not CAPTURE_DICTIONARY_MISSES:
        return

    try:
        pilot_store.record_miss_query(
            query,
            query_kind,
            endpoint,
            context=_sanitize_dictionary_miss_context(context),
        )
    except Exception as exc:
        logger.warning("Failed to persist miss query '%s': %s", query, exc)


# ─── Client IP resolution for rate limiting ─────────────────
#
# Forwarded headers are only safe when the public service is reachable
# exclusively through a proxy that overwrites user-supplied forwarding
# headers. Default to the direct peer so a forged X-Forwarded-For cannot
# bypass public endpoint rate limits. Deployments that have verified
# trusted proxy behavior can opt in with TRUST_FORWARDED_HEADERS=1.
def _trust_forwarded_headers() -> bool:
    return os.environ.get("TRUST_FORWARDED_HEADERS", "0").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def _first_valid_forwarded_ip(forwarded: str) -> Optional[str]:
    for candidate in forwarded.split(","):
        value = candidate.strip()
        if not value:
            continue
        try:
            ip_address(value)
        except ValueError:
            continue
        return value
    return None


def _client_ip(request: "Request") -> str:
    if _trust_forwarded_headers():
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            first = _first_valid_forwarded_ip(forwarded)
            if first:
                return first
    if request.client:
        return request.client.host
    return "unknown"


# slowapi limiter. In-memory storage is acceptable for a single-worker
# deployment. Scaling to multiple workers/instances should set
# RATE_LIMIT_STORAGE_URI/LIMITS_STORAGE_URI (for example a redis:// URL) or
# push rate limiting out to the edge (Cloudflare, Railway, etc.).
limiter = Limiter(
    key_func=_client_ip,
    default_limits=[],  # no implicit global limit; per-route only
    # headers_enabled=False so slowapi's decorator does not try to
    # pluck a Response from each endpoint signature. Rate-limit
    # signalling happens through the 429 status + exception handler.
    headers_enabled=False,
    storage_uri=RATE_LIMIT_STORAGE_URI or None,
    key_prefix="ghs-label-quick-search",
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan: startup and shutdown events."""
    global shared_http_client
    pilot_store.connect()
    review_purge = pilot_store.purge_stale_review_rows()
    _record_ops_counter(
        "dictionary.review_queue.alias_rows_purged",
        review_purge["deletedAliasCount"],
    )
    _record_ops_counter(
        "dictionary.review_queue.correction_rows_purged",
        review_purge["deletedCorrectionCount"],
    )
    if pdf_renderer is not None and hasattr(pdf_renderer, "startup"):
        await pdf_renderer.startup()
    shared_http_client = httpx.AsyncClient(
        timeout=30.0,
        limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
        headers={
            "Accept": "application/json",
            "User-Agent": (
                f"GHS-label-quick-search/{APP_VERSION} "
                "(https://github.com/rjsky311/GHS-label-quick-search)"
            ),
        },
    )
    yield
    # Shutdown
    await shared_http_client.aclose()
    if pdf_renderer is not None and hasattr(pdf_renderer, "shutdown"):
        await pdf_renderer.shutdown()
    pilot_store.close()

# Create the main app with lifespan
app = FastAPI(title="GHS Label Quick Search API", lifespan=lifespan)

# Register the rate limiter. The exception handler translates
# RateLimitExceeded into a 429 response so clients see a clear signal
# rather than a generic 500.
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(PublicJsonBodyLimitMiddleware)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


# GHS Pictogram mapping
GHS_PICTOGRAMS = {
    "GHS01": {"name": "Explosive", "name_zh": "爆炸物", "icon": "💥", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS01.svg"},
    "GHS02": {"name": "Flammable", "name_zh": "易燃物", "icon": "🔥", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS02.svg"},
    "GHS03": {"name": "Oxidizer", "name_zh": "氧化劑", "icon": "⭕", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS03.svg"},
    "GHS04": {"name": "Compressed Gas", "name_zh": "壓縮氣體", "icon": "🫧", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS04.svg"},
    "GHS05": {"name": "Corrosive", "name_zh": "腐蝕性", "icon": "🧪", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS05.svg"},
    "GHS06": {"name": "Toxic", "name_zh": "劇毒", "icon": "💀", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS06.svg"},
    "GHS07": {"name": "Irritant", "name_zh": "刺激性/有害", "icon": "⚠️", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS07.svg"},
    "GHS08": {"name": "Health Hazard", "name_zh": "健康危害", "icon": "🫁", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS08.svg"},
    "GHS09": {"name": "Environmental Hazard", "name_zh": "環境危害", "icon": "🐟", "image": "https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS09.svg"},
}

# H-code Chinese translations
H_CODE_PATTERN = re.compile(r'\bH\d{3}[A-Za-z]*\b')
GHS_TEXT_ONLY_REVIEW_ERROR = "PubChem GHS 資料含文字危害但未提供 pictogram；使用或列印前請核對 SDS。"

# Pre-computed cleaned-name index for O(1) fuzzy lookups (built once at startup)
_CLEAN_NAME_INDEX: Dict[str, str] = {}
for _en_name, _zh_name in CHEMICAL_NAMES_ZH_EXPANDED.items():
    _clean = re.sub(r'[^a-z0-9]', '', _en_name)
    _CLEAN_NAME_INDEX[_clean] = _zh_name

class PubChemError(Exception):
    """Raised when PubChem cannot provide a trustworthy response."""


class PubChemPayloadError(PubChemError):
    """Raised when PubChem returns structurally unusable JSON."""


class PubChemResponseTooLarge(PubChemError):
    """Raised when a PubChem response exceeds the configured byte limit."""


_PUBCHEM_TRANSIENT_STATUS = {408, 429}


async def pubchem_get_json(
    http_client: httpx.AsyncClient,
    url: str,
    *,
    timeout: float,
    retries: int = 2,
    max_delay: float = 4.0,
):
    """GET JSON from PubChem with retry/backoff.

    Returns
    -------
    (status_code, parsed_json_or_None)
        - (200, dict)         : success
        - (404, None)         : resource truly does not exist (no retry)

    Raises
    ------
    PubChemError
        All retries exhausted on transient errors (timeout / 408 / 429 /
        5xx / network), or PubChem returns any unexpected non-404 status.
        Callers should treat this as "upstream unavailable", NOT "no hazard
        data".
    """
    attempt = 0
    last_error = "unknown"
    while True:
        retry_after: Optional[str] = None
        transient = False
        status: Optional[int] = None
        response_headers = httpx.Headers()
        parsed_json: Any = None
        # Bound the number of concurrent outbound PubChem requests so
        # a single burst of client traffic cannot balloon into a DoS
        # of PubChem (and get our IP rate-limited for everyone).
        async with _pubchem_semaphore:
            try:
                await _wait_for_pubchem_rate_slot()
                async with http_client.stream("GET", url, timeout=timeout) as resp:
                    status = resp.status_code
                    response_headers = resp.headers
                    if status == 200:
                        response_bytes = bytearray()
                        async for chunk in resp.aiter_bytes():
                            observed_bytes = len(response_bytes) + len(chunk)
                            if observed_bytes > PUBCHEM_RESPONSE_MAX_BYTES:
                                _record_upstream_failure(
                                    "response_too_large",
                                    url,
                                    attempt + 1,
                                    status_code=status,
                                    observed_bytes=observed_bytes,
                                    max_bytes=PUBCHEM_RESPONSE_MAX_BYTES,
                                )
                                raise PubChemResponseTooLarge(
                                    f"{url}: response exceeds "
                                    f"{PUBCHEM_RESPONSE_MAX_BYTES} bytes"
                                )
                            response_bytes.extend(chunk)

                        try:
                            parsed_json = json.loads(response_bytes)
                        except ValueError:
                            # 200 with non-JSON body is still an upstream
                            # failure. Keep it retryable so callers do not
                            # mistake malformed output for "no hazards".
                            transient = True
                            last_error = "HTTP 200 invalid JSON"
                            _record_upstream_failure(
                                "invalid_json",
                                url,
                                attempt + 1,
                                status_code=status,
                            )
            except httpx.TimeoutException as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                transient = True
                _record_upstream_failure(
                    "timeout",
                    url,
                    attempt + 1,
                    detail=type(exc).__name__,
                )
                resp = None
            except httpx.TransportError as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                transient = True
                _record_upstream_failure(
                    "transport_error",
                    url,
                    attempt + 1,
                    detail=type(exc).__name__,
                )
        if status is not None:
            if status == 200 and not transient:
                return status, parsed_json
            if transient:
                pass
            elif status in _PUBCHEM_TRANSIENT_STATUS or 500 <= status < 600:
                transient = True
                if status == 429:
                    retry_after = response_headers.get("Retry-After")
                    _record_upstream_failure(
                        "http_429",
                        url,
                        attempt + 1,
                        status_code=status,
                    )
                elif status >= 500:
                    _record_upstream_failure(
                        "http_5xx",
                        url,
                        attempt + 1,
                        status_code=status,
                    )
                else:
                    _record_upstream_failure(
                        "http_408",
                        url,
                        attempt + 1,
                        status_code=status,
                    )
                last_error = f"HTTP {status}"
            elif status == 404:
                return status, None
            else:
                _record_upstream_failure(
                    "unexpected_status",
                    url,
                    attempt + 1,
                    status_code=status,
                )
                raise PubChemError(f"{url}: unexpected HTTP {status}")

        if not transient:
            # Shouldn't reach here, but guard against logic drift.
            raise PubChemError(f"{url}: {last_error}")

        attempt += 1
        if attempt > retries:
            _record_ops_counter("upstream.retry_exhausted")
            raise PubChemError(f"{url} failed after {attempt} attempts: {last_error}")

        # Exponential backoff with jitter; honour Retry-After when sensible.
        delay = min(max_delay, 0.3 * (2 ** (attempt - 1)))
        if retry_after:
            try:
                delay = max(delay, min(max_delay, float(retry_after)))
            except (TypeError, ValueError):
                pass
        delay += random.uniform(0, 0.15)
        await asyncio.sleep(delay)


def resolve_name_to_cas(query: str) -> Optional[str]:
    """Resolve English or Chinese chemical name to CAS number.
    Returns the first matching CAS number, or None.
    Priority: manual exact formal name → seed exact formal name →
              approved exact alias → compact exact match →
              a dictionary name's parenthetical synonym.
    A partial match never resolves: it would silently return another compound.
    """
    q = query.strip()
    if not q:
        return None

    locale = infer_locale(q)
    index = _get_name_resolution_index()
    q_lower = q.lower()
    compact_q = normalize_compact_text(q, locale=locale)

    manual_key = q if locale == "zh" else q_lower
    manual_match = index.manual_exact.get(locale, {}).get(manual_key)
    if manual_match:
        return manual_match

    if compact_q:
        manual_match = index.manual_compact.get(locale, {}).get(compact_q)
        if manual_match:
            return manual_match

    # Try exact Chinese name match (includes aliases like 酒精, 漂白水, etc.)
    if q in index.seed_exact["zh"]:
        normalized = _normalize_valid_lookup_cas(index.seed_exact["zh"][q])
        if normalized:
            return normalized

    # Try exact English name match (case-insensitive, includes aliases like "bleach", "dmso")
    if q_lower in index.seed_exact["en"]:
        normalized = _normalize_valid_lookup_cas(index.seed_exact["en"][q_lower])
        if normalized:
            return normalized

    if compact_q:
        exact_alias = index.alias_exact.get(locale, {}).get(compact_q)
        if exact_alias:
            return exact_alias

    compact_match = _compact_exact_match(q, locale)
    if compact_match:
        return compact_match

    en_lookup = index.combined_exact["en"]
    zh_lookup = index.combined_exact["zh"]

    # A dictionary name may carry a synonym in parentheses, so "methanol" reaches
    # "Methyl alcohol (Methanol)". Only a whole name counts: a word or prefix inside
    # a longer name is a different compound (HCl in "Tris HCl"), so those appear in
    # the autocomplete list and never resolve on their own.
    for lookup, key in ((en_lookup, q_lower), (zh_lookup, q)):
        hits = {
            normalized
            for name, cas in lookup.items()
            if key in _name_and_synonym(name)
            for normalized in [_normalize_valid_lookup_cas(cas)]
            if normalized
        }
        if len(hits) == 1:
            return hits.pop()

    return None


# Parentheses in the dictionary that describe a form or a use. "Mercuric oxide
# (Red)" is not what someone searching "red" wants.
_NON_SYNONYM_PARENTHESES = frozenset(
    {
        "anhydrous",
        "dssc材料",
        "glacial",
        "metal",
        "mixed isomers",
        "oled材料",
        "red",
        "shot/pellets",
        "乾燥劑",
        "冠醚",
        "無水",
        "混合物",
        "混合異構物",
        "紅",
        "緩衝液",
        "配體",
        "金屬",
    }
)


def _name_and_synonym(name: str) -> set[str]:
    """A dictionary name and, when it ends in one, its parenthetical synonym."""
    # The space matters: "Poly(ethylene)" is one name, not ethylene's synonym.
    match = re.fullmatch(r"(.+?)(?:\s+\(|\s*（)([^()（）]+)[)）]", name)
    if not match:
        return {name}
    parts = {name, match.group(1)}
    inner = match.group(2)
    if inner.lower() not in _NON_SYNONYM_PARENTHESES and not inner.startswith("註"):
        parts.add(inner)
    return parts


def _classification_signature(report: Dict[str, Any]) -> tuple:
    """Stable signature for deduplicating GHS classification reports.

    Two reports collapse into one only when ALL of the following match:
      - set of pictogram codes
      - signal word (e.g. Danger / Warning)
      - sorted set of H-statement codes
      - source string (e.g. ECHA C&L Notifications Summary)

    Previously dedup was keyed on pictogram set only, which dropped
    materially different classifications that shared the same icons
    but differed in hazard codes / signal word. That was a real data
    correctness issue for a chemical safety tool.
    """
    pic_codes = frozenset((p.get("code") or "") for p in report.get("pictograms", []))
    h_codes = tuple(sorted((h.get("code") or "") for h in report.get("hazard_statements", [])))
    p_codes = tuple(sorted((p.get("code") or "") for p in report.get("precautionary_statements", [])))
    signal = (report.get("signal_word") or "").strip()
    source = (report.get("source") or "").strip()
    return (pic_codes, signal, h_codes, p_codes, source)


def _report_rank_key(report: Dict[str, Any], source_index: int) -> tuple:
    """Deterministic rank key for choosing the primary classification.

    Lower tuple ranks first (ascending sort), so values that should
    rank earlier are negated.

    Priority, highest first:
      1. Reports with pictograms, so primary labels never omit available icons
      2. Larger ECHA report_count (stronger evidence base)
      3. Reports labelled as ECHA C&L Notifications (regulatory source)
      4. More hazard statements (more complete classification)
      5. Original PubChem source order as the stable tie-breaker
    """
    raw = report.get("report_count")
    try:
        count = int(raw) if raw else 0
    except (TypeError, ValueError):
        count = 0
    has_pictograms = 1 if report.get("pictograms") else 0
    source = (report.get("source") or "").lower()
    echa_bonus = 1 if "echa" in source else 0
    hazard_count = len(report.get("hazard_statements") or [])
    return (-has_pictograms, -count, -echa_bonus, -hazard_count, source_index)


def _empty_ghs_report() -> Dict[str, Any]:
    return {
        "pictograms": [],
        "hazard_statements": [],
        "precautionary_statements": [],
        "signal_word": None,
        "signal_word_zh": None,
        "source": None,
        "report_count": None,
        # Who published the report (PubChem Reference.SourceName) and what the
        # report calls the substance (Reference.Name). Display only: ranking,
        # dedup and the frontend's saved-choice fingerprint keep using source.
        "source_name": None,
        "report_name": None,
    }


def _ghs_report_references(record: Dict[str, Any]) -> Dict[Any, Tuple[Optional[str], Optional[str]]]:
    """SourceName and Name of each reference on a PUG View record.

    Provenance is display only, so a malformed reference list is ignored
    instead of failing the hazard lookup.
    """
    references = record.get("Reference")
    if not isinstance(references, list):
        return {}
    by_number: Dict[Any, Tuple[Optional[str], Optional[str]]] = {}
    for reference in references:
        if not isinstance(reference, dict):
            continue
        number = _ghs_reference_key(reference.get("ReferenceNumber"))
        if number is None:
            continue
        source_name = reference.get("SourceName")
        report_name = reference.get("Name")
        by_number[number] = (
            source_name.strip() or None if isinstance(source_name, str) else None,
            report_name.strip() or None if isinstance(report_name, str) else None,
        )
    return by_number


def _ghs_reference_key(value: Any) -> Any:
    """A usable ReferenceNumber, or None for a missing or malformed one."""
    if isinstance(value, bool) or not isinstance(value, (int, str)):
        return None
    return value


def _ghs_report_for_reference(
    references: Dict[Any, Tuple[Optional[str], Optional[str]]],
    reference_number: Any,
) -> Dict[str, Any]:
    report = _empty_ghs_report()
    names = references.get(reference_number) if reference_number is not None else None
    if names:
        report["source_name"], report["report_name"] = names
    return report


def _ghs_report_has_content(report: Dict[str, Any]) -> bool:
    return bool(
        report.get("pictograms")
        or report.get("hazard_statements")
        or report.get("precautionary_statements")
        or report.get("signal_word")
    )


def _ghs_payload_mapping(value: Any, path: str) -> Dict[str, Any]:
    if not isinstance(value, dict):
        raise PubChemPayloadError(
            f"PubChem GHS payload has invalid {path} container"
        )
    return value


def _ghs_payload_optional_list(
    container: Dict[str, Any],
    key: str,
    path: str,
) -> List[Any]:
    if key not in container:
        return []
    value = container[key]
    if not isinstance(value, list):
        raise PubChemPayloadError(
            f"PubChem GHS payload has invalid {path} container"
        )
    return value


def _ghs_payload_optional_string(
    container: Dict[str, Any],
    key: str,
    path: str,
) -> str:
    if key not in container:
        return ""
    value = container[key]
    if not isinstance(value, str):
        raise PubChemPayloadError(
            f"PubChem GHS payload has invalid {path} value"
        )
    return value


def _ghs_information_markups(
    info: Dict[str, Any],
    info_name: str,
) -> List[Dict[str, Any]]:
    value = _ghs_payload_mapping(info.get("Value"), f"{info_name}.Value")
    raw_markups = _ghs_payload_optional_list(
        value,
        "StringWithMarkup",
        f"{info_name}.Value.StringWithMarkup",
    )
    return [
        _ghs_payload_mapping(markup, f"{info_name}.Value.StringWithMarkup[]")
        for markup in raw_markups
    ]


def extract_all_ghs_classifications(ghs_data: dict) -> List[Dict[str, Any]]:
    """
    Extract ALL GHS classification reports from PubChem data.
    Returns a list of classification reports, each containing pictograms, hazards, signal word, and source.
    The first report is typically the primary/most common classification.
    """
    reports = []

    if not isinstance(ghs_data, dict):
        raise PubChemPayloadError("PubChem GHS payload root must be an object")
    if not ghs_data:
        # Internal sentinel for a definitive PubChem 404 / no GHS section.
        return []

    record = _ghs_payload_mapping(ghs_data.get("Record"), "Record")
    foreign_reports = foreign_report_numbers(record)
    references = _ghs_report_references(record)
    
    try:
        sections = _ghs_payload_optional_list(record, "Section", "Record.Section")
        for section_index, raw_section in enumerate(sections):
            section = _ghs_payload_mapping(
                raw_section,
                f"Record.Section[{section_index}]",
            )
            section_heading = _ghs_payload_optional_string(
                section,
                "TOCHeading",
                f"Record.Section[{section_index}].TOCHeading",
            )
            if section_heading == "Safety and Hazards":
                subsections = _ghs_payload_optional_list(
                    section,
                    "Section",
                    "Safety and Hazards.Section",
                )
                for subsection_index, raw_subsection in enumerate(subsections):
                    subsection = _ghs_payload_mapping(
                        raw_subsection,
                        f"Safety and Hazards.Section[{subsection_index}]",
                    )
                    subsection_heading = _ghs_payload_optional_string(
                        subsection,
                        "TOCHeading",
                        f"Safety and Hazards.Section[{subsection_index}].TOCHeading",
                    )
                    if subsection_heading == "Hazards Identification":
                        ghs_sections = _ghs_payload_optional_list(
                            subsection,
                            "Section",
                            "Hazards Identification.Section",
                        )
                        for ghs_index, raw_ghs_section in enumerate(ghs_sections):
                            subsubsection = _ghs_payload_mapping(
                                raw_ghs_section,
                                f"Hazards Identification.Section[{ghs_index}]",
                            )
                            ghs_heading = _ghs_payload_optional_string(
                                subsubsection,
                                "TOCHeading",
                                f"Hazards Identification.Section[{ghs_index}].TOCHeading",
                            )
                            if ghs_heading == "GHS Classification":
                                # Parse each report entry
                                current_report = None
                                current_reference = None

                                information = _ghs_payload_optional_list(
                                    subsubsection,
                                    "Information",
                                    "GHS Classification.Information",
                                )
                                for info_index, raw_info in enumerate(information):
                                    info = _ghs_payload_mapping(
                                        raw_info,
                                        f"GHS Classification.Information[{info_index}]",
                                    )
                                    if foreign_reports and info.get("ReferenceNumber") in foreign_reports:
                                        continue
                                    info_name = _ghs_payload_optional_string(
                                        info,
                                        "Name",
                                        f"GHS Classification.Information[{info_index}].Name",
                                    )
                                    # One PubChem reference is one report. Some
                                    # reports have no Pictogram(s) entry; their
                                    # statements and ECHA summary must not run
                                    # into the report before them.
                                    reference_number = _ghs_reference_key(info.get("ReferenceNumber"))
                                    if (
                                        current_report is not None
                                        and reference_number is not None
                                        and reference_number != current_reference
                                    ):
                                        if _ghs_report_has_content(current_report):
                                            reports.append(current_report)
                                        current_report = None
                                    if current_report is None or info_name == "Pictogram(s)":
                                        current_reference = reference_number

                                    if info_name == "Pictogram(s)":
                                        # Start a new report when we encounter Pictogram(s)
                                        if current_report is not None and _ghs_report_has_content(current_report):
                                            reports.append(current_report)
                                        
                                        current_report = _ghs_report_for_reference(references, current_reference)
                                        
                                        # Extract pictogram codes
                                        seen_codes = set()
                                        markups = _ghs_information_markups(info, info_name)
                                        for markup_index, markup in enumerate(markups):
                                            extras = _ghs_payload_optional_list(
                                                markup,
                                                "Markup",
                                                f"{info_name}.Value.StringWithMarkup[{markup_index}].Markup",
                                            )
                                            for extra_index, raw_extra in enumerate(extras):
                                                extra = _ghs_payload_mapping(
                                                    raw_extra,
                                                    f"{info_name}.Markup[{extra_index}]",
                                                )
                                                markup_type = _ghs_payload_optional_string(
                                                    extra,
                                                    "Type",
                                                    f"{info_name}.Markup[{extra_index}].Type",
                                                )
                                                if markup_type == "Icon":
                                                    url = _ghs_payload_optional_string(
                                                        extra,
                                                        "URL",
                                                        f"{info_name}.Markup[{extra_index}].URL",
                                                    )
                                                    match = re.search(r'(GHS\d{2})', url)
                                                    if match:
                                                        pic_code = match.group(1)
                                                        if pic_code in GHS_PICTOGRAMS and pic_code not in seen_codes:
                                                            seen_codes.add(pic_code)
                                                            current_report["pictograms"].append({
                                                                "code": pic_code,
                                                                **GHS_PICTOGRAMS[pic_code]
                                                            })
                                    
                                    elif info_name == "Signal":
                                        if current_report is None:
                                            current_report = _ghs_report_for_reference(references, current_reference)
                                        signal_translations = {"Danger": "危險", "Warning": "警告"}
                                        for markup_index, markup in enumerate(
                                            _ghs_information_markups(info, info_name)
                                        ):
                                            signal = _ghs_payload_optional_string(
                                                markup,
                                                "String",
                                                f"{info_name}.Value.StringWithMarkup[{markup_index}].String",
                                            )
                                            if signal:
                                                current_report["signal_word"] = signal
                                                current_report["signal_word_zh"] = signal_translations.get(signal, signal)
                                                break
                                    
                                    elif info_name == "GHS Hazard Statements":
                                        if current_report is None:
                                            current_report = _ghs_report_for_reference(references, current_reference)
                                        seen_codes = set()
                                        for markup_index, markup in enumerate(
                                            _ghs_information_markups(info, info_name)
                                        ):
                                            text = _ghs_payload_optional_string(
                                                markup,
                                                "String",
                                                f"{info_name}.Value.StringWithMarkup[{markup_index}].String",
                                            )
                                            for h_match in H_CODE_PATTERN.finditer(text):
                                                h_code = h_match.group(0)
                                                if h_code not in seen_codes:
                                                    seen_codes.add(h_code)
                                                    zh_text = H_CODE_TRANSLATIONS.get(h_code, "")
                                                    current_report["hazard_statements"].append({
                                                        "code": h_code,
                                                        "text_en": text,
                                                        "text_zh": zh_text if zh_text else H_CODE_MISSING_TEXT_ZH
                                                    })
                                    
                                    elif info_name == "Precautionary Statement Codes":
                                        if current_report is None:
                                            current_report = _ghs_report_for_reference(references, current_reference)
                                        # PubChem returns P-codes as a comma-separated
                                        # list in a single StringWithMarkup.String,
                                        # e.g. "P210, P233, P240, P303+P361+P353, and P501".
                                        # Combined codes like P301+P310 are kept intact.
                                        seen_p = set()
                                        for markup_index, markup in enumerate(
                                            _ghs_information_markups(info, info_name)
                                        ):
                                            text = _ghs_payload_optional_string(
                                                markup,
                                                "String",
                                                f"{info_name}.Value.StringWithMarkup[{markup_index}].String",
                                            )
                                            # Extract every P-code token (single or combined)
                                            for p_match in re.finditer(r'(P\d{3}(?:\+P\d{3})*)', text):
                                                p_code = p_match.group(1)
                                                if p_code not in seen_p:
                                                    seen_p.add(p_code)
                                                    en_text = P_CODE_TEXTS_EN.get(p_code, "")
                                                    zh_text = P_CODE_TRANSLATIONS.get(p_code, "")
                                                    current_report["precautionary_statements"].append({
                                                        "code": p_code,
                                                        "text_en": en_text if en_text else p_code,
                                                        "text_zh": zh_text if zh_text else p_code,
                                                    })

                                    elif info_name == "ECHA C&L Notifications Summary":
                                        if current_report is None:
                                            current_report = _ghs_report_for_reference(references, current_reference)
                                        for markup_index, markup in enumerate(
                                            _ghs_information_markups(info, info_name)
                                        ):
                                            text = _ghs_payload_optional_string(
                                                markup,
                                                "String",
                                                f"{info_name}.Value.StringWithMarkup[{markup_index}].String",
                                            )
                                            if text:
                                                current_report["source"] = text
                                                # Extract report count if available
                                                count_match = re.search(r'(\d+)\s*report', text.lower())
                                                if count_match:
                                                    current_report["report_count"] = count_match.group(1)
                                                break
                                
                                # Don't forget the last report
                                if current_report is not None and _ghs_report_has_content(current_report):
                                    reports.append(current_report)
    
    except (AttributeError, TypeError) as e:
        logger.error(f"Error extracting GHS classifications: {e}")
        raise PubChemPayloadError("PubChem GHS payload has invalid structure") from e
    
    # Keep text-only PubChem GHS reports. Missing pictograms must not collapse
    # available signal/H-code text into "no GHS data".
    reports = [r for r in reports if _ghs_report_has_content(r)]
    
    return reports


def get_chinese_name_from_cas(cas_number: str) -> Optional[str]:
    """Get Chinese name directly from CAS number (most accurate method)"""
    if not cas_number:
        return None
    cas_normalized = normalize_cas(cas_number.strip()) or cas_number.strip()

    indexed = _get_name_resolution_index().names_by_cas.get(cas_normalized, {})
    if indexed.get("name_zh"):
        return indexed["name_zh"]
    
    # Direct CAS lookup - highest priority
    if cas_normalized in CAS_TO_ZH:
        return CAS_TO_ZH[cas_normalized]
    
    return None

def get_english_name_from_cas(cas_number: str) -> Optional[str]:
    """Get English name from CAS number via local dictionary"""
    if not cas_number:
        return None
    cas_normalized = normalize_cas(cas_number.strip()) or cas_number.strip()

    indexed = _get_name_resolution_index().names_by_cas.get(cas_normalized, {})
    if indexed.get("name_en"):
        return indexed["name_en"]
    
    # Direct lookup from CAS_TO_EN dictionary
    if cas_normalized in CAS_TO_EN:
        return CAS_TO_EN[cas_normalized]
    
    return None

def get_chinese_name_from_dict(name_en: str) -> Optional[str]:
    """Get Chinese name from English name dictionary (optimized with pre-built index)."""
    if not name_en:
        return None
    name_lower = name_en.lower().strip()

    index = _get_name_resolution_index()
    manual_cas = index.manual_exact["en"].get(name_lower)
    if not manual_cas:
        manual_cas = index.manual_compact["en"].get(
            normalize_compact_text(name_en, locale="en")
        )
    if manual_cas:
        manual_name_zh = index.names_by_cas.get(manual_cas, {}).get("name_zh")
        if manual_name_zh:
            return manual_name_zh

    # O(1) exact match in expanded dictionary
    if name_lower in CHEMICAL_NAMES_ZH_EXPANDED:
        return CHEMICAL_NAMES_ZH_EXPANDED[name_lower]

    # O(1) cleaned-name match via pre-built index
    name_clean = re.sub(r'[^a-z0-9]', '', name_lower)
    if name_clean in _CLEAN_NAME_INDEX:
        return _CLEAN_NAME_INDEX[name_clean]

    return None

async def _try_cid_by_name(cas_number: str, http_client: httpx.AsyncClient) -> Optional[int]:
    """CID lookup Method 1: Search by CAS number as compound name.

    Transient failures propagate as PubChemError so get_cid_from_cas()
    can distinguish "all methods failed due to upstream outage" from
    "PubChem returned 404 on every method (truly unknown CAS)".
    """
    url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{cas_number}/cids/JSON"
    status, data = await pubchem_get_json(http_client, url, timeout=15.0)
    if status == 200 and data:
        cids = data.get("IdentifierList", {}).get("CID", [])
        if cids:
            return cids[0]
    return None

async def _try_cid_by_xref(cas_number: str, http_client: httpx.AsyncClient) -> Optional[int]:
    """CID lookup Method 2: Search via xref/rn endpoint."""
    url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/xref/rn/{cas_number}/cids/JSON"
    status, data = await pubchem_get_json(http_client, url, timeout=15.0)
    if status == 200 and data:
        cids = data.get("IdentifierList", {}).get("CID", [])
        if cids:
            return cids[0]
    return None

def _rank_substance_cids(records: list) -> list:
    """Rank the CIDs of a CAS's PubChem substance records, most records first.

    The first record is not a reliable answer. For 7697-37-2 it is nitrite
    (CID 946, one record) while 213 records say nitric acid (CID 944), and
    nitrite has no GHS data, so taking the first record drops the hazards of
    the acid. Ties keep the CID of the earliest record.

    Returns a list of (cid, votes).
    """
    votes: Counter = Counter()
    for record in records:
        field = record.get("CID")
        if field:
            votes.update(field if isinstance(field, list) else [field])
    return votes.most_common()


def _earliest_substance_cid(records: list) -> Optional[int]:
    """The CID of the first substance record that names one."""
    for record in records:
        field = record.get("CID")
        if field:
            return field[0] if isinstance(field, list) else field
    return None


async def _try_cid_by_substance(cas_number: str, http_client: httpx.AsyncClient) -> Optional[int]:
    """CID lookup Method 3: Search via substance xref."""
    url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/substance/xref/rn/{cas_number}/cids/JSON"
    status, data = await pubchem_get_json(http_client, url, timeout=15.0)
    if status == 200 and data:
        records = data.get("InformationList", {}).get("Information", [])
        ranked = _rank_substance_cids(records)
        if ranked:
            cid_candidates[cas_number] = (ranked, _earliest_substance_cid(records))
            return ranked[0][0]
    return None


async def _get_identity(cid: int, http_client: httpx.AsyncClient) -> Optional[tuple]:
    """(molecular formula, defined stereocenters) of a compound record, or None."""
    url = (
        f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}"
        "/property/MolecularFormula,DefinedAtomStereoCount/JSON"
    )
    status, data = await pubchem_get_json(http_client, url, timeout=15.0)
    if status == 200 and data:
        properties = data.get("PropertyTable", {}).get("Properties", [])
        if properties:
            return properties[0].get("MolecularFormula"), properties[0].get("DefinedAtomStereoCount", 0)
    return None


def _same_formula_core(first: Optional[str], second: Optional[str]) -> bool:
    """True if two formulas differ only by hydrogens and whole waters.

    Records of one substance can differ that way (a hydrate, a protonation
    state, or a depositor leaving out hydrogens). A different stoichiometry or
    oxidation of the core does not pass: Pd(dba)2 is not Pd2(dba)3, and Na2S is
    not Na2SO4.
    """
    if not first or not second:
        return False
    counts = []
    for formula in (first, second):
        count: Counter = Counter()
        for element, amount in re.findall(r"([A-Z][a-z]?)(\d*)", formula):
            count[element] += int(amount or 1)
        counts.append(count)
    more, less = counts if counts[0]["O"] >= counts[1]["O"] else reversed(counts)
    if any(more[element] != less[element] for element in (set(more) | set(less)) - {"H", "O"}):
        return False
    extra_oxygen = more["O"] - less["O"]
    return extra_oxygen == 0 or more["H"] - less["H"] >= 2 * extra_oxygen


def _same_identity(first: Optional[tuple], second: Optional[tuple]) -> bool:
    """True if two records can be one substance: same formula core and stereocenters.

    A record with no stereocenters does not vouch for biotin, which has three.
    Double-bond geometry is left out because depositors differ in drawing it:
    the records of Pd2(dba)3 and hydramethylnon differ only there, and the CAS
    of mixed 1,2-dibromoethene has a top record drawn as E.

    This is a filter, not proof. An isomer with the same counts passes.
    """
    if not first or not second:
        return False
    return first[1] == second[1] and _same_formula_core(first[0], second[0])


async def _find_alternate_with_ghs(
    cas_number: str,
    cid: int,
    http_client: httpx.AsyncClient,
) -> Optional[tuple]:
    """Look past a top-ranked record that has no GHS data.

    PubChem can hold the classification on a sibling record of the same CAS:
    sodium cyanoborohydride is 47 votes for a record without GHS data and 46
    for the one with it. Candidates, in order: the record PubChem's name
    lookup picks, if a substance record links it to this CAS, then runners-up
    with real support, then the earliest record whatever its votes: nickel
    formate dihydrate keeps its EU carcinogen classification on a record with
    4 of 18 votes. A candidate must also match the top record (see
    _same_identity). A CAS with no such candidate stays on the top record,
    which the site reports as "no GHS data, check the SDS". That is safer than
    showing the hazards of a compound that may be a different substance.

    Transient failures propagate, and leave the candidates in place for the
    retry. A found alternate leaves them too, so a concurrent search for the
    same CAS, still holding the top record, reaches the same answer.
    Returns (cid, ghs_data, cache_hit, retrieved_at, reports) or None.
    """
    candidates = cid_candidates.get(cas_number)
    if not candidates or candidates[0][0][0] != cid:
        return None
    ranked, earliest = candidates

    named = await _try_cid_by_name(cas_number, http_client)
    alternates = []
    if named != cid and any(candidate == named for candidate, _ in ranked):
        alternates.append(named)
    top_votes = ranked[0][1]
    alternates += [
        candidate
        for candidate, votes in ranked[1:]
        if candidate != named
        and votes >= CID_ALTERNATE_MIN_VOTES
        and votes >= top_votes * CID_ALTERNATE_MIN_SHARE
    ]
    alternates = alternates[:CID_ALTERNATE_MAX_TRIES]
    if earliest != cid and earliest not in alternates:
        alternates.append(earliest)

    top_identity = None
    for alternate in alternates:
        ghs_data, cache_hit, retrieved_at = await get_ghs_classification(alternate, http_client)
        reports = extract_all_ghs_classifications(ghs_data)
        if not reports:
            continue
        top_identity = top_identity or await _get_identity(cid, http_client)
        if _same_identity(top_identity, await _get_identity(alternate, http_client)):
            cid_cache[cas_number] = alternate
            return alternate, ghs_data, cache_hit, retrieved_at, reports

    # A clean miss: the top record stays cached, so do not ask again per search.
    cid_candidates.pop(cas_number, None)
    return None

async def get_cid_from_cas(cas_number: str, http_client: httpx.AsyncClient) -> Optional[int]:
    """Get PubChem CID from CAS number — tries trusted methods sequentially.

    Policy for a safety-critical tool:

      1. Use the first method that returns an int: substance records, then
         compound xref, then name, then the alternate CAS format.
      2. A transient failure on any method raises `PubChemError` at once and
         caches nothing, and the caller surfaces `upstream_error=True`. A
         later method might still answer, but differently: 7697-37-2 becomes
         nitrate through the compound xref, and that answer would stay cached
         for a day. Nor can a failed method support "not found".
      3. Only when every method returned a clean "no match" do we
         return `None` to mean "truly not in PubChem".
    """
    # A reviewed row wins over everything PubChem's records say, and may be None.
    if cas_number in REVIEWED_CAS_RESOLUTIONS:
        return REVIEWED_CAS_RESOLUTIONS[cas_number]["cid"]

    # Check cache first
    if cas_number in cid_cache:
        return cid_cache[cas_number]

    # CAS/RN-specific endpoints are more trustworthy than treating the
    # CAS number as a generic compound name. PubChem name lookup can
    # return related ions/salts first for ambiguous substances (for
    # example 7647-01-0 can surface chloride/CID 312 before the acid
    # record), which then changes the entire GHS label.
    for lookup in (_try_cid_by_substance, _try_cid_by_xref, _try_cid_by_name):
        cid = await lookup(cas_number, http_client)
        if cid:
            cid_cache[cas_number] = cid
            return cid

    # Method 4 (fallback): alternate CAS format (strip leading zeros).
    cas_alt = re.sub(r'^0+', '', cas_number.split('-')[0]) + '-' + '-'.join(cas_number.split('-')[1:])
    if cas_alt != cas_number:
        cid = await _try_cid_by_name(cas_alt, http_client)
        if cid:
            cid_cache[cas_number] = cid
            return cid

    logger.info(f"PubChem has no CID for CAS number: {cas_number}")
    return None

async def get_compound_name(
    cid: int,
    http_client: httpx.AsyncClient,
    known_zh: Optional[str] = None,
    cas_number: Optional[str] = None,
) -> tuple:
    """Get compound name in English and Chinese with multiple fallbacks.

    Name resolution is explicitly best-effort: a transient PubChem
    failure here is not fatal (we can still fall back to the local
    dictionary and to the RecordTitle inside the GHS payload). So we
    catch PubChemError per endpoint instead of propagating.
    If known_zh is provided, skip expensive Chinese name lookups."""
    name_en = None
    name_zh = known_zh
    all_synonyms = []

    # Method 1: Get from property endpoint
    try:
        url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/property/IUPACName,Title/JSON"
        status, data = await pubchem_get_json(http_client, url, timeout=15.0)
        if status == 200 and data:
            props = data.get("PropertyTable", {}).get("Properties", [{}])[0]
            name_en = props.get("Title") or props.get("IUPACName")
    except PubChemError as e:
        logger.debug(f"Property endpoint transient failure for CID {cid}: {e}")

    # Method 2: Get from synonyms endpoint
    try:
        syn_url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/synonyms/JSON"
        status, syn_data = await pubchem_get_json(http_client, syn_url, timeout=15.0)
        if status == 200 and syn_data:
            all_synonyms = syn_data.get("InformationList", {}).get("Information", [{}])[0].get("Synonym", [])

            # If no name_en yet, use first synonym
            if not name_en and all_synonyms:
                name_en = all_synonyms[0]

            # Look for Chinese characters in synonyms
            for syn in all_synonyms:
                if any('\u4e00' <= char <= '\u9fff' for char in syn):
                    name_zh = syn
                    break
    except PubChemError as e:
        logger.debug(f"Synonyms endpoint transient failure for CID {cid}: {e}")

    # Method 3: Try description endpoint for name
    if not name_en:
        try:
            desc_url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/description/JSON"
            status, desc_data = await pubchem_get_json(http_client, desc_url, timeout=15.0)
            if status == 200 and desc_data:
                info_list = desc_data.get("InformationList", {}).get("Information", [])
                if info_list:
                    name_en = info_list[0].get("Title")
        except PubChemError as e:
            logger.debug(f"Description endpoint transient failure for CID {cid}: {e}")

    # If no Chinese name yet, try local dictionary lookups
    if not name_zh and name_en:
        name_zh = get_chinese_name_from_dict(name_en)
    if not name_zh:
        for syn in all_synonyms[:15]:
            zh = get_chinese_name_from_dict(syn)
            if zh:
                name_zh = zh
                break

    if cas_number and all_synonyms:
        excluded = {
            normalize_compact_text(known_zh, locale="zh"),
            normalize_compact_text(name_en, locale="en"),
            normalize_compact_text(name_zh, locale="zh"),
        }
        candidate_synonyms = []
        for synonym in all_synonyms[:25]:
            locale = infer_locale(synonym)
            compact = normalize_compact_text(synonym, locale=locale)
            if not compact or compact in excluded:
                continue
            candidate_synonyms.append(synonym)
        try:
            pilot_store.capture_alias_candidates(cas_number, candidate_synonyms)
        except ReviewQueueLimitError:
            # Synonym capture is auxiliary review intake. A full review queue
            # must not turn a successful public chemical lookup into an error.
            _record_ops_counter("dictionary.alias.rejected")

    return name_en, name_zh

def extract_record_title(ghs_data: dict) -> str:
    """Extract RecordTitle from GHS data as fallback name"""
    try:
        return ghs_data.get("Record", {}).get("RecordTitle", "")
    except:
        return ""

def extract_iupac_name(ghs_data: dict) -> str:
    """Extract IUPAC name from GHS data as another fallback"""
    try:
        sections = ghs_data.get("Record", {}).get("Section", [])
        for section in sections:
            if section.get("TOCHeading") == "Names and Identifiers":
                for subsection in section.get("Section", []):
                    if subsection.get("TOCHeading") == "Computed Descriptors":
                        for subsubsection in subsection.get("Section", []):
                            if subsubsection.get("TOCHeading") == "IUPAC Name":
                                info = subsubsection.get("Information", [{}])[0]
                                return info.get("Value", {}).get("StringWithMarkup", [{}])[0].get("String", "")
    except:
        pass
    return ""

async def get_ghs_classification(cid: int, http_client: httpx.AsyncClient) -> tuple:
    """Get GHS classification from PubChem (with 24hr cache).

    Unlike the name endpoints, transient failures here are critical:
    returning `{}` would cause the rest of search_chemical() to emit
    a found=True result with empty hazard data, which is dangerous
    for a safety tool. So we let PubChemError propagate to the caller
    and only return `({}, ...)` when PubChem definitively says there's
    no GHS section for this CID (e.g. 404).

    Returns
    -------
    (ghs_data, cache_hit, retrieved_at)
        - ghs_data     : dict (empty if no GHS section exists)
        - cache_hit    : bool (True if served from ghs_cache)
        - retrieved_at : ISO-8601 UTC timestamp string recording when
                         we fetched or last refreshed this entry

    The cache value is now `(data, retrieved_at)` so provenance can be
    surfaced to the user ("data fetched at X / served from cache").
    """
    cached = ghs_cache.get(cid)
    if cached is not None:
        try:
            data, retrieved_at = cached
        except (TypeError, ValueError) as exc:
            ghs_cache.pop(cid, None)
            raise PubChemPayloadError(
                "Cached PubChem GHS value has invalid structure"
            ) from exc
        if not data:
            ghs_cache.pop(cid, None)
            raise PubChemPayloadError(
                "Cached PubChem GHS payload is empty"
            )
        if not isinstance(retrieved_at, str):
            ghs_cache.pop(cid, None)
            raise PubChemPayloadError(
                "Cached PubChem GHS value has invalid retrieval timestamp"
            )
        try:
            extract_all_ghs_classifications(data)
        except PubChemPayloadError:
            ghs_cache.pop(cid, None)
            raise
        _observe_ghs_cache_hit(cid, retrieved_at)
        return data, True, retrieved_at

    _record_ops_counter("cache.ghs.miss")

    url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/{cid}/JSON"
    status, data = await pubchem_get_json(http_client, url, timeout=30.0)
    now = datetime.now(timezone.utc).isoformat()
    if status == 200:
        if not data:
            raise PubChemPayloadError("PubChem GHS HTTP 200 payload is empty")
        # Parse before caching so a valid prefix cannot hide a malformed tail.
        # The search layer parses again to build its response, including for
        # cache hits, inside its PubChemError boundary.
        extract_all_ghs_classifications(data)
        try:
            ghs_cache[cid] = (data, now)
        except ValueError:
            # Cache capacity is a retention policy, not an upstream failure.
            _record_ops_counter("cache.ghs.oversize_skip")
        return data, False, now
    if status == 404:
        # Don't cache a fresh miss (keeps retry-able), but still report the
        # current timestamp so the caller can annotate the result.
        return {}, False, now
    raise PubChemError(f"{url}: unexpected HTTP {status}")

async def search_chemical(cas_number: str, http_client: httpx.AsyncClient) -> ChemicalResult:
    """Search for a chemical by CAS number"""
    normalized_cas = normalize_cas(cas_number)

    if not normalized_cas:
        return ChemicalResult(
            cas_number=cas_number,
            found=False,
            error="無效的 CAS 號碼格式（正確格式如：64-17-5）"
        )

    # Validate CAS number format and checksum before any local dictionary or
    # PubChem lookup. A format-only CAS can still be a typo.
    if not is_valid_cas(normalized_cas):
        return ChemicalResult(
            cas_number=cas_number,
            found=False,
            error=f"CAS 號碼格式或檢查碼不正確：{normalized_cas}（正確格式如：64-17-5）"
        )

    # ===== NEW: Try to get Chinese and English name from CAS dictionary FIRST (most accurate) =====
    name_zh_from_cas = get_chinese_name_from_cas(normalized_cas)
    name_en_from_cas = get_english_name_from_cas(normalized_cas)
    if name_zh_from_cas:
        logger.info(f"Found Chinese name from CAS dictionary for {normalized_cas}: {name_zh_from_cas}")
    if name_en_from_cas:
        logger.info(f"Found English name from CAS dictionary for {normalized_cas}: {name_en_from_cas}")

    # Get CID - try multiple methods. A transient upstream failure must
    # NOT collapse into "not found" — surface it as upstream_error so
    # the frontend can tell the user to retry rather than assume the
    # chemical has no hazard data.
    try:
        cid = await get_cid_from_cas(normalized_cas, http_client)
    except PubChemError as e:
        logger.warning(f"PubChem unavailable during CID lookup for {normalized_cas}: {e}")
        return ChemicalResult(
            cas_number=cas_number,
            name_en=name_en_from_cas,
            name_zh=name_zh_from_cas,
            found=False,
            upstream_error=True,
            error="PubChem 暫時無法回應，請稍後再試 (CID lookup failed)"
        )
    if not cid:
        # Even if PubChem doesn't have CID, we might have local data
        if name_zh_from_cas or name_en_from_cas:
            return ChemicalResult(
                cas_number=cas_number,
                cid=None,
                name_en=name_en_from_cas,  # Provide English name from local dictionary
                name_zh=name_zh_from_cas,
                ghs_pictograms=[],
                hazard_statements=[],
                precautionary_statements=[],
                signal_word=None,
                signal_word_zh=None,
                found=True,
                reference_links=_build_reference_links(normalized_cas, None, name_en_from_cas),
                error="PubChem 無 GHS 資料，僅提供本地字典名稱"
            )
        # Provide more helpful error message
        return ChemicalResult(
            cas_number=cas_number,
            found=False,
            error=f"在 PubChem 資料庫中找不到 CAS {normalized_cas}，請確認號碼是否正確"
        )
    
    # Get compound name and GHS data. When the local dictionary already
    # has both display names, avoid PubChem name/synonym calls entirely:
    # the safety-critical data is the GHS payload, and waiting on best-
    # effort synonym endpoints can make cached production lookups feel
    # broken.
    # Critical: a transient failure of the GHS endpoint must not be
    # silently rendered as "no hazards". `get_ghs_classification()`
    # raises PubChemError for transient cases; catch it here and
    # return an upstream_error result so the UI can distinguish
    # "retry later" from "this chemical has no GHS data".
    try:
        if name_en_from_cas and name_zh_from_cas:
            name_en = name_en_from_cas
            name_zh = name_zh_from_cas
            ghs_data, cache_hit, retrieved_at = await get_ghs_classification(
                cid,
                http_client,
            )
        else:
            name_task = get_compound_name(
                cid,
                http_client,
                known_zh=name_zh_from_cas,
                cas_number=normalized_cas,
            )
            ghs_task = get_ghs_classification(cid, http_client)
            name_result, ghs_result = await asyncio.gather(name_task, ghs_task)
            name_en, name_zh = name_result
            ghs_data, cache_hit, retrieved_at = ghs_result

        # Keep structural payload failures inside the same fail-closed boundary
        # as fetch failures, including malformed data already present in cache.
        all_classifications = extract_all_ghs_classifications(ghs_data)

        if not all_classifications:
            alternate = await _find_alternate_with_ghs(normalized_cas, cid, http_client)
            if alternate:
                cid, ghs_data, cache_hit, retrieved_at, all_classifications = alternate
                if not (name_en_from_cas and name_zh_from_cas):
                    name_en, name_zh = await get_compound_name(
                        cid,
                        http_client,
                        known_zh=name_zh_from_cas,
                        cas_number=normalized_cas,
                    )
    except PubChemError as e:
        logger.warning(f"PubChem unavailable during GHS lookup for CID {cid}: {e}")
        return ChemicalResult(
            cas_number=cas_number,
            cid=cid,
            name_en=name_en_from_cas,
            name_zh=name_zh_from_cas,
            found=False,
            upstream_error=True,
            error="PubChem 暫時無法回應，請稍後再試 (GHS classification fetch failed)"
        )
    
    # Separate primary (first) classification from others
    primary_pictograms = []
    primary_hazards = []
    primary_precautions = []
    primary_signal = None
    primary_signal_zh = None
    primary_source: Optional[str] = None
    primary_report_count: Optional[str] = None
    primary_source_name: Optional[str] = None
    primary_report_name: Optional[str] = None
    other_classifications = []

    if all_classifications:
        # Rank all reports deterministically; the top-ranked is primary.
        indexed = list(enumerate(all_classifications))
        indexed.sort(key=lambda ix: _report_rank_key(ix[1], ix[0]))

        _, primary = indexed[0]
        primary_pictograms = primary.get("pictograms", [])
        primary_hazards = primary.get("hazard_statements", [])
        primary_precautions = primary.get("precautionary_statements", [])
        primary_signal = primary.get("signal_word")
        primary_signal_zh = primary.get("signal_word_zh")
        primary_source = primary.get("source")
        primary_report_count = primary.get("report_count")
        primary_source_name = primary.get("source_name")
        primary_report_name = primary.get("report_name")

        # Dedup using the full signature (pictograms + signal + h-codes + source).
        seen_signatures = {_classification_signature(primary)}
        for _, report in indexed[1:]:
            if not _ghs_report_has_content(report):
                continue
            sig = _classification_signature(report)
            if sig in seen_signatures:
                continue
            seen_signatures.add(sig)
            other_classifications.append(GHSReport(
                pictograms=report.get("pictograms", []),
                hazard_statements=report.get("hazard_statements", []),
                precautionary_statements=report.get("precautionary_statements", []),
                signal_word=report.get("signal_word"),
                signal_word_zh=report.get("signal_word_zh"),
                source=report.get("source"),
                report_count=report.get("report_count"),
                source_name=report.get("source_name"),
                report_name=report.get("report_name"),
            ))

    text_only_review_required = bool(
        all_classifications
        and not primary_pictograms
        and (primary_hazards or primary_precautions or primary_signal)
    )
    
    # Use RecordTitle as fallback for name_en if not found
    if not name_en:
        name_en = extract_record_title(ghs_data)
    
    # Try IUPAC name as another fallback
    if not name_en:
        name_en = extract_iupac_name(ghs_data)
    
    # If still no name, use CAS number as name
    if not name_en:
        name_en = f"CID-{cid}"
        logger.warning(f"No name found for CAS {cas_number}, using CID as fallback")
    
    # ===== OPTIMIZED Chinese name lookup order =====
    # Priority 1: CAS dictionary (most accurate - from user's Excel)
    if name_zh_from_cas:
        name_zh = name_zh_from_cas
    # Priority 2: PubChem Chinese synonyms (already fetched)
    elif name_zh:
        pass  # Keep PubChem result
    # Priority 3: English name dictionary lookup
    else:
        name_zh = get_chinese_name_from_dict(name_en)
    
    return ChemicalResult(
        cas_number=cas_number,
        cid=cid,
        name_en=name_en,
        name_zh=name_zh,
        ghs_pictograms=primary_pictograms,
        hazard_statements=primary_hazards,
        precautionary_statements=primary_precautions,
        signal_word=primary_signal,
        signal_word_zh=primary_signal_zh,
        other_classifications=other_classifications,
        has_multiple_classifications=len(other_classifications) > 0,
        found=True,
        primary_source=primary_source,
        primary_report_count=primary_report_count,
        primary_source_name=primary_source_name,
        primary_report_name=primary_report_name,
        retrieved_at=retrieved_at,
        cache_hit=cache_hit,
        reference_links=_build_reference_links(normalized_cas, cid, name_en),
        error=GHS_TEXT_ONLY_REVIEW_ERROR if text_only_review_required else None,
    )


async def bounded_search_chemical(
    cas_number: str,
    http_client: httpx.AsyncClient,
) -> ChemicalResult:
    """Run one chemical lookup inside the public API timeout budget.

    A public hosting gateway can return a 502 if a request stays open too long.
    A safety lookup should degrade into an explicit upstream_error row instead
    of leaving the browser, batch search, or production QA waiting until the
    proxy gives up.
    """
    try:
        return await asyncio.wait_for(
            search_chemical(cas_number, http_client),
            timeout=SEARCH_CHEMICAL_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError:
        normalized_cas = normalize_cas(cas_number)
        _record_ops_counter("upstream.search_timeout")
        logger.warning(
            "Search lookup timed out for %s after %.1fs",
            normalized_cas or cas_number,
            SEARCH_CHEMICAL_TIMEOUT_SECONDS,
        )
        return ChemicalResult(
            cas_number=cas_number,
            name_en=get_english_name_from_cas(normalized_cas),
            name_zh=get_chinese_name_from_cas(normalized_cas),
            found=False,
            upstream_error=True,
            error=(
                "PubChem lookup timed out before the public gateway limit; "
                "please retry later."
            ),
        )

# API Routes
@api_router.get("/")
async def root():
    return {"message": "GHS Label Quick Search API"}


@api_router.post("/telemetry")
@limiter.limit("60/minute")
async def collect_telemetry(request: Request, payload: TelemetryEventPayload):
    try:
        event = record_telemetry_event(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"ok": True, "eventId": event["id"]}

@api_router.get("/health")
async def health_check():
    """Health check endpoint for monitoring and load balancers."""
    pdf_available = bool(
        pdf_renderer and getattr(pdf_renderer, "available", False)
    )
    return {
        "status": "healthy",
        "readiness": "ready" if pdf_available else "degraded",
        "capabilities": {"pdf": {"available": pdf_available}},
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "version": APP_VERSION,
        "gitSha": BUILD_GIT_SHA,
        "gitShortSha": BUILD_GIT_SHA[:12] if BUILD_GIT_SHA else "",
    }


@api_router.get("/health/pdf-canary")
@limiter.limit("2/minute")
async def health_pdf_canary(request: Request):
    """Render a bounded, data-only PDF to prove the live renderer works."""
    renderer = pdf_renderer
    if renderer is None or getattr(renderer, "available", True) is False:
        raise _pdf_service_unavailable(
            "pdf_renderer_unavailable",
            "PDF renderer is unavailable",
        )

    payload = PrintPdfRequest.model_validate(
        {
            "html": (
                "<!doctype html><html><head>"
                "<style>@page { size: 210mm 297mm; margin: 10mm; }</style>"
                "</head><body><main>GHS PDF health canary</main></body></html>"
            ),
            "page": {
                "width_mm": 210,
                "height_mm": 297,
                "orientation": "portrait",
                "margin_mm": 10,
            },
            "meta": {
                "label_purpose": "complete",
                "page_count_expected": 1,
            },
        }
    )
    try:
        pdf_bytes = await renderer.render(payload)
    except PdfRenderUnavailableError as exc:
        raise _pdf_service_unavailable(exc.code, str(exc)) from exc
    except PdfRenderBusyError as exc:
        raise _pdf_service_unavailable(exc.code, str(exc)) from exc
    except PdfRenderError as exc:
        raise _pdf_service_unavailable(exc.code, str(exc)) from exc

    pdf_header = pdf_bytes.startswith(b"%PDF-")
    if not pdf_header:
        raise _pdf_service_unavailable(
            "pdf_render_invalid",
            "PDF renderer returned an invalid document",
        )
    return {
        "ok": True,
        "bytes": len(pdf_bytes),
        "pdfHeader": pdf_header,
    }


api_router.include_router(
    create_pilot_admin_router(
        limiter=limiter,
        require_admin=_require_admin,
        ensure_workspace_doc_type=_ensure_workspace_doc_type,
        pilot_store=pilot_store,
        app_version=APP_VERSION,
        ops_stale_threshold_hours=OPS_STALE_THRESHOLD_HOURS,
        ops_counters=ops_counters,
        cid_cache=cid_cache,
        ghs_cache=ghs_cache,
        ops_recent_events=ops_recent_events,
        is_dictionary_miss_capture_enabled=lambda: CAPTURE_DICTIONARY_MISSES,
        record_ops_counter=_record_ops_counter,
    )
)

@api_router.post("/search", response_model=List[ChemicalResult])
@limiter.limit("10/minute")
async def search_chemicals(request: Request, query: CASQuery):
    """Search for chemicals by CAS numbers"""
    http_client = shared_http_client
    # Keep the public batch route inside the gateway budget. The outbound
    # PubChem semaphore still limits upstream concurrency, while each item has
    # its own explicit timeout and degrades to an upstream_error row.
    tasks = [bounded_search_chemical(cas, http_client) for cas in query.cas_numbers]
    results = await asyncio.gather(*tasks)
    for raw_query, result in zip(query.cas_numbers, results):
        if result.found or result.upstream_error:
            continue
        _record_dictionary_miss(
            raw_query,
            "cas",
            "search_batch",
            context={"normalizedCas": normalize_cas(raw_query)},
        )
    return results

@api_router.get("/search-by-name/{query}")
@limiter.limit("60/minute")
async def search_by_name(
    request: Request,
    query: str = ApiPath(..., max_length=MAX_PUBLIC_SEARCH_QUERY_LENGTH),
):
    """Search for chemicals by English or Chinese name (including aliases/common names).
    Returns list of matching {cas_number, name_en, name_zh, alias} (max 20).
    Used for autocomplete / name lookup before full GHS search.
    The `alias` field is set when matched via a common name (e.g., "酒精" → 乙醇).
    """
    q = query.strip()
    if not q or len(q) < 2:
        return {"results": [], "query": q}

    q_lower = q.lower()
    index = _get_name_resolution_index()
    matches = []
    seen_rows = set()

    def append_match(cas: str, *, alias: Optional[str] = None) -> None:
        normalized = _normalize_valid_lookup_cas(cas)
        if not normalized:
            return
        key = (normalized, alias or "")
        if key in seen_rows:
            return
        seen_rows.add(key)
        names = index.names_by_cas.get(normalized, {})
        name_en = names.get("name_en") or CAS_TO_EN.get(normalized) or ""
        name_zh = names.get("name_zh") or CAS_TO_ZH.get(normalized) or ""
        matches.append({
            "cas_number": normalized,
            "name_en": name_en,
            "name_zh": name_zh,
            "alias": alias,
            "reference_links": _build_reference_links(
                normalized,
                None,
                name_en,
            ),
        })

    for entry in index.autocomplete_entries:
        if entry.locale == "zh":
            if q in entry.name:
                append_match(entry.cas_number, alias=entry.alias)
        elif q_lower in entry.name:
            append_match(entry.cas_number, alias=entry.alias)

    # Sort: exact match first, then alias matches, then by name length
    matches.sort(key=lambda m: (
        0 if m["name_en"].lower() == q_lower or m["name_zh"] == q else
        0 if m.get("alias") and (m["alias"] == q or m["alias"].lower() == q_lower) else 1,
        len(m["name_en"])
    ))

    results = matches[:20]
    if len(results) == 0:
        _record_dictionary_miss(q, "autocomplete", "search_by_name")

    return {"results": results, "query": q}


async def _search_single_query(query: str) -> ChemicalResult:
    query = (query or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query is required.")

    # Check if it looks like a CAS number (digits and hyphens only)
    if re.match(r'^[\d-]+$', query):
        result = await bounded_search_chemical(query, shared_http_client)
        if not result.found and not result.upstream_error:
            _record_dictionary_miss(
                query,
                "cas",
                "search_single",
                context={"normalizedCas": normalize_cas(query)},
            )
        return result

    # Try to resolve name to CAS
    resolved_cas = resolve_name_to_cas(query)
    if resolved_cas:
        return await bounded_search_chemical(resolved_cas, shared_http_client)

    # Not found by name
    _record_dictionary_miss(query, "name", "search_single")
    return ChemicalResult(
        cas_number=query,
        found=False,
        error=f"No chemical found for name: {query}"
    )


@api_router.get("/search-single", response_model=ChemicalResult)
@limiter.limit("30/minute")
async def search_single_chemical_query(
    request: Request,
    q: str = Query(..., max_length=MAX_PUBLIC_SEARCH_QUERY_LENGTH),
):
    return await _search_single_query(q)


@api_router.get("/search/{cas_number}", response_model=ChemicalResult)
@limiter.limit("30/minute")
async def search_single_chemical(
    request: Request,
    cas_number: str = ApiPath(..., max_length=MAX_PUBLIC_SEARCH_QUERY_LENGTH),
):
    """Search by CAS number or chemical name.
    Auto-detects whether input is a CAS number or name."""
    return await _search_single_query(cas_number)


@api_router.get("/agent/label-summary", response_model=AgentLabelSummaryV0)
@limiter.limit("30/minute")
async def agent_label_summary(
    request: Request,
    q: str = Query(..., max_length=MAX_PUBLIC_SEARCH_QUERY_LENGTH),
):
    """Return a read-only structured lookup summary for agents and scripts."""
    result = await _search_single_query(q)
    return build_agent_label_summary_v0(result, lookup_base_url=PUBLIC_APP_URL)


def _pdf_service_unavailable(code: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={
            "code": code,
            "message": message,
        },
    )


@api_router.post("/print/pdf")
@limiter.limit("10/minute")
async def print_pdf(request: Request, payload: PrintPdfRequest):
    """Render a self-contained label print document to PDF."""
    renderer = pdf_renderer
    if renderer is None:
        raise _pdf_service_unavailable(
            "pdf_renderer_unavailable",
            "PDF renderer is unavailable",
        )
    started_at = time.monotonic()
    try:
        pdf_bytes = await renderer.render(payload)
    except PdfRenderUnavailableError as exc:
        raise _pdf_service_unavailable(exc.code, str(exc)) from exc
    except PdfRenderBusyError as exc:
        raise _pdf_service_unavailable(exc.code, str(exc)) from exc
    except PdfRenderError as exc:
        raise _pdf_service_unavailable(exc.code, str(exc)) from exc
    elapsed_ms = int((time.monotonic() - started_at) * 1000)
    logger.info(
        "Rendered label PDF",
        extra={
            "html_bytes": len(payload.html.encode("utf-8")),
            "pdf_bytes": len(pdf_bytes),
            "elapsed_ms": elapsed_ms,
            "label_purpose": payload.meta.label_purpose,
            "page_count_expected": payload.meta.page_count_expected,
        },
    )
    filename = f"ghs-labels-{datetime.now(timezone.utc).date().isoformat()}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@api_router.post("/export/xlsx")
@limiter.limit("10/minute")
async def export_xlsx(request: Request, payload: ExportRequest):
    """Export results to an XLSX workbook with lab-manager triage sheets."""
    wb = Workbook()
    ws = wb.active
    thin_border = Border(
        left=Side(style="thin"),
        right=Side(style="thin"),
        top=Side(style="thin"),
        bottom=Side(style="thin"),
    )

    # All worksheet cells are routed through spreadsheet_safe() inside the
    # shared export helper before writing to the workbook.
    add_export_results_sheet(
        wb,
        "GHS Results",
        payload.results,
        thin_border,
        worksheet=ws,
    )
    for sheet_name, rows in build_export_triage_sheets(payload.results).items():
        add_export_results_sheet(wb, sheet_name, rows, thin_border)

    _add_export_pilot_summary_sheet(
        wb,
        payload.results,
        thin_border,
        export_scope=payload.export_scope,
        export_scope_label=payload.export_scope_label,
        export_count=payload.export_count,
        source_total_count=payload.source_total_count,
        visible_count=payload.visible_count,
    )

    output = BytesIO()
    wb.save(output)
    output.seek(0)

    safe_scope = re.sub(
        r"[^a-zA-Z0-9_-]+",
        "-",
        payload.export_scope or "visible",
    ).strip("-")
    safe_scope = safe_scope or "visible"
    filename = f"ghs_batch_{safe_scope}_{len(payload.results)}.xlsx"
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@api_router.post("/export/csv")
@limiter.limit("10/minute")
async def export_csv(request: Request, payload: ExportRequest):
    """Export results to CSV with the same readable data columns as XLSX."""
    from io import StringIO

    string_output = StringIO()
    writer = csv.writer(string_output)
    writer.writerow(EXPORT_DATA_HEADERS)

    for result in payload.results:
        writer.writerow(
            [spreadsheet_safe(value) for value in build_export_data_row(result)]
        )

    csv_content = string_output.getvalue()
    output = BytesIO()
    output.write(bytes([0xEF, 0xBB, 0xBF]))
    output.write(csv_content.encode("utf-8"))
    output.seek(0)

    safe_scope = re.sub(
        r"[^a-zA-Z0-9_-]+",
        "-",
        payload.export_scope or "visible",
    ).strip("-")
    safe_scope = safe_scope or "visible"
    filename = f"ghs_batch_{safe_scope}_{len(payload.results)}.csv"
    return StreamingResponse(
        output,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )

@api_router.get("/ghs-pictograms")
async def get_ghs_pictograms():
    """Get all GHS pictogram information"""
    return GHS_PICTOGRAMS

# Include the router in the main app
app.include_router(api_router)

# CORS configuration.
#
# Defaults are intentionally strict:
#   - `allow_credentials=False` because the API does not use cookies,
#     `Authorization` headers, or any other credentialed browser flow.
#     Keeping it False means that even if an origin is mis-allowed, the
#     browser will refuse to attach credentials — narrowing blast radius.
#   - `allow_origins` falls back to the production frontend only.
#     Wildcard (`*`) is explicitly rejected here because it is unsafe
#     with credentials (and confusing if credentials are later enabled).
#
# Local development should set `CORS_ORIGINS=http://localhost:5173`
# (or a comma-separated list) in `.env` / Docker compose.
_raw_cors = os.environ.get("CORS_ORIGINS", "https://ghs.yuchelab.com")
_cors_origins = [o.strip() for o in _raw_cors.split(",") if o.strip()]
if "*" in _cors_origins:
    logger.warning(
        "CORS_ORIGINS=* is unsafe for a public API; falling back to the "
        "production frontend. Set explicit origins for multi-origin deploys."
    )
    _cors_origins = ["https://ghs.yuchelab.com"]

app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,
    allow_origins=_cors_origins,
    allow_methods=["GET", "POST", "PUT", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "X-GHS-Admin-Key"],
)


# ─── Security response headers ──────────────────────────────
#
# Add a small set of defence-in-depth headers to every API response.
# These are cheap, widely supported, and make common attacks harder:
#
#   - `X-Content-Type-Options: nosniff`
#     Browsers must not sniff and "guess" a different content-type
#     than what we send. Prevents a JSON payload being rendered as
#     HTML/JS if a Content-Type header is ever malformed.
#
#   - `Referrer-Policy: strict-origin-when-cross-origin`
#     When the frontend navigates away or issues cross-origin
#     requests, don't leak the full URL (including query strings,
#     which could contain a chemical name the user typed).
#
#   - `Permissions-Policy: camera=(), microphone=(), geolocation=()...`
#     Explicitly disable browser APIs this app never uses. Reduces
#     attack surface if an XSS were ever to land.
#
#   - `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`
#     The API returns JSON (and a binary xlsx/csv stream); it never
#     renders HTML. `default-src 'none'` means a browser that
#     somehow interpreted a response as HTML would execute no
#     scripts, load no images, etc. `frame-ancestors 'none'`
#     prevents API responses from being framed at all.
#
#   - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
#     The public API is HTTPS-only. Emit HSTS from the application response so
#     it survives the hosting TLS proxy boundary and can be verified end-to-end.
#
# The frontend is a static site and carries its own CSP via a meta
# tag in index.html (added alongside this change).
@app.middleware("http")
async def security_headers_middleware(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    )
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'",
    )
    response.headers.setdefault(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
    )
    return response
