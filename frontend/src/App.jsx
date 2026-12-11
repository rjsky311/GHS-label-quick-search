import {
  Suspense,
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import "@/App.css";
import axios from "axios";
import { Toaster, toast } from "sonner";
import { useTranslation } from "react-i18next";

// Hooks
import useSearchHistory from "@/hooks/useSearchHistory";
import useFavorites from "@/hooks/useFavorites";
import useCustomGHS from "@/hooks/useCustomGHS";
import useLabelSelection from "@/hooks/useLabelSelection";
import useResultSort from "@/hooks/useResultSort";
import usePreparedRecents from "@/hooks/usePreparedRecents";
import usePreparedPresets from "@/hooks/usePreparedPresets";
import useObservability from "@/hooks/useObservability";
import usePilotDashboard from "@/hooks/usePilotDashboard";
import useAdminAuthority from "@/hooks/useAdminAuthority";
import usePrintWorkspace from "@/hooks/usePrintWorkspace";

// Constants & Utils
import {
  API,
  BATCH_SEARCH_CHUNK_SIZE,
  BATCH_SEARCH_LIMIT,
} from "@/constants/ghs";
import { resolveEffectiveChemicalForPrint } from "@/utils/printContentModel";
import { rehydrateHistoricalPrintItems } from "@/utils/printStorage";
import { dropPrintHistorySelections } from "@/utils/printHistorySelection";
import { hasGhsData } from "@/utils/ghsAvailability";
import { getDataQualityIssues } from "@/utils/dataQuality";
import {
  buildBatchSearchTelemetryMeta,
  parseBatchSearchInput,
} from "@/utils/batchSearchInput";
import {
  buildPreparedSolutionItem,
  buildPresetRecord,
  buildRecentRecord,
  isPreparedSolutionItem,
} from "@/utils/preparedSolution";
import { getSolventLookupQuery } from "@/utils/preparedSolventHazards";
import {
  PILOT_ADMIN_ENABLED,
} from "@/constants/admin";
import { recordDictionaryMissQuery } from "@/utils/workspaceDocuments";
import { lazyWithRetry } from "@/utils/lazyWithRetry";
import {
  THEME_MODES,
  getNextThemeMode,
  getThemeModeClassName,
  loadThemeMode,
  persistThemeMode,
} from "@/utils/themeMode";

// Components
import AdminAccessDialog from "@/components/AdminAccessDialog";
import Header from "@/components/Header";
import SearchSection from "@/components/SearchSection";
import EmptyState from "@/components/EmptyState";
import ProductTrustPanel from "@/components/ProductTrustPanel";
import UpstreamErrorBanner from "@/components/UpstreamErrorBanner";
import AuthoritativeSourceNote from "@/components/AuthoritativeSourceNote";
import Footer from "@/components/Footer";
import SkeletonTable from "@/components/SkeletonTable";

const ResultsTable = lazyWithRetry(() => import("@/components/ResultsTable"), {
  chunkName: "ResultsTable",
});
const FavoritesSidebar = lazyWithRetry(() => import("@/components/FavoritesSidebar"), {
  chunkName: "FavoritesSidebar",
});
const HistorySidebar = lazyWithRetry(() => import("@/components/HistorySidebar"), {
  chunkName: "HistorySidebar",
});
const PilotDashboardSidebar = lazyWithRetry(
  () => import("@/components/PilotDashboardSidebar"),
  { chunkName: "PilotDashboardSidebar" },
);
const PreparedSidebar = lazyWithRetry(() => import("@/components/PreparedSidebar"), {
  chunkName: "PreparedSidebar",
});
const DetailModal = lazyWithRetry(() => import("@/components/DetailModal"), {
  chunkName: "DetailModal",
});
const DataCorrectionDialog = lazyWithRetry(
  () => import("@/components/DataCorrectionDialog"),
  { chunkName: "DataCorrectionDialog" },
);
const ComparisonModal = lazyWithRetry(() => import("@/components/ComparisonModal"), {
  chunkName: "ComparisonModal",
});
const LabelPrintModal = lazyWithRetry(() => import("@/components/LabelPrintModal"), {
  chunkName: "LabelPrintModal",
});
const PrepareSolutionModal = lazyWithRetry(
  () => import("@/components/PrepareSolutionModal"),
  { chunkName: "PrepareSolutionModal" },
);
const ExportPreviewModal = lazyWithRetry(() => import("@/components/ExportPreviewModal"), {
  chunkName: "ExportPreviewModal",
});

function DeferredOverlayFallback() {
  const { t } = useTranslation();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/10"
      role="status"
      aria-live="polite"
      data-testid="deferred-overlay-loading"
    >
      <div className="rounded-lg border border-[hsl(var(--notebook-border)/0.72)] bg-[hsl(var(--notebook-surface-raised))] px-4 py-3 text-sm font-semibold text-[hsl(var(--notebook-ink))] shadow-lg">
        {t("common.loading", { defaultValue: "Loading..." })}
      </div>
    </div>
  );
}

const SIDEBAR_IDS = Object.freeze({
  FAVORITES: "favorites",
  HISTORY: "history",
  PREPARED: "prepared",
  PILOT: "pilot",
});

function App() {
  const { t, i18n } = useTranslation();

  // ── State ──
  const [singleCas, setSingleCas] = useState("");
  const [batchCas, setBatchCas] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("single");
  const [activeSidebar, setActiveSidebar] = useState(null);
  const [showPilotAdminDialog, setShowPilotAdminDialog] = useState(false);
  const [error, setError] = useState("");
  const [pilotAdminError, setPilotAdminError] = useState("");
  const [themeMode, setThemeMode] = useState(() => loadThemeMode());
  const [selectedResult, setSelectedResult] = useState(null);
  const [showLabelModal, setShowLabelModal] = useState(false);
  // v1.9 M3 Tier 1: parent chemical of the current prepare-solution flow.
  // Non-null ⇒ PrepareSolutionModal is visible. Separate from
  // selectedResult so closing DetailModal doesn't tear down the prepare
  // flow, and vice versa.
  const [prepareSolutionParent, setPrepareSolutionParent] = useState(null);
  // True while a non-water solvent is looked up before a prepared label opens.
  const [preparedSolventLookupPending, setPreparedSolventLookupPending] =
    useState(false);
  const preparedSolventLookupRef = useRef(0);
  // v1.9 M3 Tier 1: session flag for the prepared-solution print flow.
  // Flipped on at submit (we're entering LabelPrintModal with a prepared
  // item), flipped off when LabelPrintModal closes along with cleanup.
  // Using a session flag instead of inspecting `selectedForLabel` at
  // close time so we still clean up even if the user manually removed
  // the prepared item inside LabelPrintModal — without this, its
  // labelQuantities[parentCas] entry would leak into a later normal
  // print flow for the same parent chemical.
  const [preparedFlowActive, setPreparedFlowActive] = useState(false);
  const [preparedPresetNameDraft, setPreparedPresetNameDraft] = useState("");
  const [showComparisonModal, setShowComparisonModal] = useState(false);
  const [showExportPreview, setShowExportPreview] = useState(false);
  const [exportPreviewFormat, setExportPreviewFormat] = useState("xlsx");
  const [expandedOtherClassifications, setExpandedOtherClassifications] = useState({});
  const [batchProgress, setBatchProgress] = useState(null);
  const [resultFilter, setResultFilter] = useState("all");
  const [advancedFilter, setAdvancedFilter] = useState({
    minPictograms: 0,
    hCodeSearch: "",
    reviewIssueType: "",
  });
  const [preparedReprintingId, setPreparedReprintingId] = useState(null);
  // CAS of the favorite being looked up before its detail view opens.
  const [favoriteDetailLoadingCas, setFavoriteDetailLoadingCas] = useState("");
  const [dataCorrectionContext, setDataCorrectionContext] = useState(null);
  const [printBlockedInfo, setPrintBlockedInfo] = useState(null);

  const showFavorites = activeSidebar === SIDEBAR_IDS.FAVORITES;
  const showHistory = activeSidebar === SIDEBAR_IDS.HISTORY;
  const showPrepared = activeSidebar === SIDEBAR_IDS.PREPARED;
  const showPilotDashboard = activeSidebar === SIDEBAR_IDS.PILOT;

  useEffect(() => {
    document.title = t("header.title");
  }, [t, i18n.language]);

  // ── Refs ──
  const searchInputRef = useRef(null);
  const hydratedLookupQueryRef = useRef(false);
  // Synchronous mirror of the scalar owner for deferred-work checks.
  const activeSidebarRef = useRef(null);
  const singleSearchRequestRef = useRef(0);
  const singleSearchAbortRef = useRef(null);
  const batchSearchRequestRef = useRef(0);
  const batchSearchAbortRef = useRef(null);
  // Printing a favorite and opening its detail view share one lookup.
  const favoritePrintRequestRef = useRef(0);
  const favoritePrintAbortRef = useRef(null);
  const favoritePrintCasRef = useRef("");
  const recentPrintRequestRef = useRef(0);
  const recentPrintAbortRef = useRef(null);
  const [recentPrintLoadingId, setRecentPrintLoadingId] = useState(null);
  const preparedReprintRequestRef = useRef(0);
  const preparedReprintAbortRef = useRef(null);
  const batchProgressClearTimeoutRef = useRef(null);

  const isCanceledRequest = useCallback(
    (error) =>
      error?.name === "CanceledError" ||
      error?.code === "ERR_CANCELED" ||
      axios.isCancel?.(error),
    [],
  );

  // Prepared solutions: look a non-water solvent up through the normal
  // single-search path so its hazards can join the label. Resolves to null
  // for water, blank input, or any failure; the label then prints
  // "Solvent hazards not included" for a non-water solvent. Cancellation
  // is rethrown so the caller can stop.
  const lookupPreparedSolvent = useCallback(
    async (solvent, { signal } = {}) => {
      const query = getSolventLookupQuery(solvent);
      if (!query) return null;
      try {
        const response = await axios.get(`${API}/search-single`, {
          params: { q: query },
          ...(signal ? { signal } : {}),
        });
        return response?.data || null;
      } catch (error) {
        if (isCanceledRequest(error)) throw error;
        return null;
      }
    },
    [isCanceledRequest],
  );

  const invalidateFavoritePrintLookup = useCallback(() => {
    favoritePrintAbortRef.current?.abort?.();
    favoritePrintAbortRef.current = null;
    favoritePrintRequestRef.current += 1;
    favoritePrintCasRef.current = "";
    setFavoriteDetailLoadingCas("");
    recentPrintAbortRef.current?.abort?.();
    recentPrintAbortRef.current = null;
    recentPrintRequestRef.current += 1;
    setRecentPrintLoadingId(null);
  }, []);

  const invalidatePreparedReprintLookup = useCallback(() => {
    preparedReprintAbortRef.current?.abort?.();
    preparedReprintAbortRef.current = null;
    preparedReprintRequestRef.current += 1;
    setPreparedReprintingId(null);
  }, []);

  const replaceSidebar = useCallback(
    (sidebarId) => {
      invalidateFavoritePrintLookup();
      invalidatePreparedReprintLookup();
      activeSidebarRef.current = sidebarId;
      setActiveSidebar(sidebarId);
    },
    [invalidateFavoritePrintLookup, invalidatePreparedReprintLookup],
  );

  const closeSidebar = useCallback(() => {
    replaceSidebar(null);
  }, [replaceSidebar]);

  const toggleSidebar = useCallback(
    (sidebarId) => {
      invalidateFavoritePrintLookup();
      invalidatePreparedReprintLookup();
      const nextSidebar =
        activeSidebarRef.current === sidebarId ? null : sidebarId;
      activeSidebarRef.current = nextSidebar;
      setActiveSidebar(nextSidebar);
    },
    [invalidateFavoritePrintLookup, invalidatePreparedReprintLookup]
  );

  // ── Custom Hooks ──
  const { history, saveToHistory, clearHistory } = useSearchHistory();
  const { favorites, toggleFavorite, isFavorited, clearFavorites } = useFavorites();
  const {
    eventCount: observabilityEventCount,
    logEvent: logObservabilityEvent,
    exportReport: exportObservabilityReport,
  } = useObservability();
  const {
    adminKey: pilotAdminKey,
    unlocked: pilotAdminUnlocked,
    epoch: pilotAuthorityEpoch,
    lockReason: pilotAuthorityLockReason,
    unlock: unlockPilotAdmin,
    lock: lockPilotAdmin,
  } = useAdminAuthority({ enabled: PILOT_ADMIN_ENABLED });
  const {
    report: pilotReport,
    aliases: pilotAliases,
    manualEntries: pilotManualEntries,
    referenceLinks: pilotReferenceLinks,
    correctionRequests: pilotCorrectionRequests,
    loading: pilotLoading,
    saving: pilotSaving,
    error: pilotError,
    authError: pilotAuthError,
    refresh: refreshPilotDashboard,
    saveManualEntry: savePilotManualEntry,
    saveAlias: savePilotAlias,
    saveReferenceLink: savePilotReferenceLink,
    resolveMissQuery: resolvePilotMissQuery,
    purgeStaleMissQueries: purgePilotStaleMissQueries,
    updateCorrectionRequestStatus: updatePilotCorrectionRequestStatus,
  } = usePilotDashboard({
    enabled: showPilotDashboard && pilotAdminUnlocked,
    adminKey: pilotAdminKey,
    authorityEpoch: pilotAuthorityEpoch,
  });
  const {
    customGHSSettings,
    getEffectiveClassification,
    setCustomClassification,
    clearCustomClassification,
    hasCustomClassification,
  } = useCustomGHS();
  const {
    selectedForLabel,
    setSelectedForLabel,
    toggleSelectForLabel,
    isSelectedForLabel,
    selectAllForLabel,
    clearLabelSelection,
  } = useLabelSelection();
  const {
    labelConfig,
    setLabelConfig,
    customLabelFields,
    setCustomLabelFields,
    labelQuantities,
    setLabelQuantities,
    templates: printTemplates,
    saveTemplate,
    deleteTemplate,
    loadTemplate,
    labProfile,
    isReprintLabProfile,
    setLabProfile,
    clearLabProfile,
    recentPrints,
    addRecentPrint,
    clearRecentPrints,
    loadRecentPrint,
    endReprint,
  } = usePrintWorkspace(pilotAdminKey);
  // Tier 2 PR-2A: recent prepared-solution workflow inputs. localStorage-
  // only, parent-scoped on read inside PrepareSolutionModal. Carries
  // NO GHS data — hazards still come from the current parent result
  // at reuse time.
  const {
    recents: preparedRecents,
    addRecent: addPreparedRecent,
    clearRecents: clearPreparedRecents,
  } =
    usePreparedRecents(pilotAdminKey);
  // Tier 2 PR-2B: saved prepared-solution presets. Like recents, but
  // more restrictive: only parent identity + concentration + solvent.
  // Operational fields (preparedBy / preparedDate / expiryDate) are
  // intentionally not stored — see buildPresetRecord for the reason.
  const { presets: preparedPresets, addPreset: addPreparedPreset } =
    usePreparedPresets(pilotAdminKey);

  // Tier 2 PR-2B: "Save as preset" handler. Accepts a formValues
  // payload (same shape PrepareSolutionModal already hands to onSubmit)
  // and a parent chemical, builds a recipe-only preset record, and
  // writes it into the preset store. Does NOT open the label modal,
  // does NOT touch selection, does NOT reset quantities — saving a
  // preset is a non-submit action.
  const handleSavePreparedPreset = useCallback(
    (formValues) => {
      if (!prepareSolutionParent) return;
      const record = buildPresetRecord(prepareSolutionParent, formValues);
      if (!record) return;
      const explicitPresetName =
        typeof formValues?.presetName === "string"
          ? formValues.presetName.trim()
          : "";
      const normalizedRecord =
        explicitPresetName && record.name !== explicitPresetName
          ? { ...record, name: explicitPresetName }
          : record;
      const outcome = addPreparedPreset(normalizedRecord);
      if (!outcome?.saved) return;

      toast.success(
        outcome.deduped
          ? t("prepared.savePresetUpdatedNamed", {
              name: normalizedRecord.name || "",
            })
          : t("prepared.savePresetSuccessNamed", {
              name: normalizedRecord.name || "",
            })
      );
    },
    [prepareSolutionParent, addPreparedPreset, t]
  );

  // ── Keyboard Shortcut: "/" or Ctrl+K to focus search ──
  useEffect(() => {
    const handleKeyDown = (e) => {
      const modalIsOpen = Boolean(
        document.querySelector(
          '[role="dialog"][aria-modal="true"], .modal-viewport-overlay',
        ),
      );
      if (modalIsOpen) return;

      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement?.tagName
        ) &&
        !document.activeElement?.isContentEditable
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ── Computed ──
  const batchSearchInput = useMemo(
    () => parseBatchSearchInput(batchCas),
    [batchCas]
  );
  const batchCount = batchSearchInput.acceptedCount;

  const filteredResults = useMemo(() => {
    // One result has nothing to narrow down, and the toolbar that clears these
    // filters only shows for more than one. Filtering would just empty the table.
    if (results.length <= 1) return results;

    let filtered = results;

    // Signal word filter
    if (resultFilter !== "all") {
      filtered = filtered.filter((r) => {
        if (!r.found) return false;
        const effective = getEffectiveClassification(r);
        const sw = effective?.signal_word;
        if (resultFilter === "danger") return sw === "Danger";
        if (resultFilter === "warning") return sw === "Warning";
        if (resultFilter === "none") return !sw;
        return true;
      });
    }

    // Advanced: min pictograms
    if (advancedFilter.minPictograms > 0) {
      filtered = filtered.filter((r) => {
        if (!r.found) return false;
        const effective = getEffectiveClassification(r);
        return (effective?.pictograms?.length || 0) >= advancedFilter.minPictograms;
      });
    }

    // Advanced: H-code search
    if (advancedFilter.hCodeSearch.trim()) {
      const hQuery = advancedFilter.hCodeSearch.trim().toUpperCase();
      filtered = filtered.filter((r) => {
        if (!r.found) return false;
        const effective = getEffectiveClassification(r);
        return effective?.hazard_statements?.some((s) =>
          s.code?.toUpperCase().includes(hQuery)
        );
      });
    }

    if (advancedFilter.reviewIssueType) {
      filtered = filtered.filter((r) => {
        const effective = r.found ? getEffectiveClassification(r) : null;
        return getDataQualityIssues(r, effective).some(
          (issue) => issue.type === advancedFilter.reviewIssueType,
        );
      });
    }

    return filtered;
  }, [results, resultFilter, advancedFilter, getEffectiveClassification]);

  // Sort hook — applied after filtering
  const { sortedResults, sortConfig, requestSort } = useResultSort(filteredResults, getEffectiveClassification);
  const exportResults = useMemo(
    () =>
      sortedResults.map((result) =>
        resolveEffectiveChemicalForPrint(result, customGHSSettings)
      ),
    [sortedResults, customGHSSettings]
  );
  const allExportResults = useMemo(
    () =>
      results.map((result) =>
        resolveEffectiveChemicalForPrint(result, customGHSSettings)
      ),
    [results, customGHSSettings]
  );

  // ── Handlers ──
  const toggleOtherClassifications = (casNumber) => {
    setExpandedOtherClassifications((prev) => ({
      ...prev,
      [casNumber]: !prev[casNumber],
    }));
  };

  const replaceResultsView = useCallback(
    (nextResults) => {
      clearLabelSelection();
      setExpandedOtherClassifications({});
      setResults(Array.isArray(nextResults) ? nextResults : []);
    },
    [clearLabelSelection]
  );

  const handleGoHome = useCallback(() => {
    closeSidebar();
    setError("");
    setLoading(false);
    setBatchProgress(null);
    setSingleCas("");
    setBatchCas("");
    setActiveTab("single");
    setResultFilter("all");
    setAdvancedFilter({
      minPictograms: 0,
      hCodeSearch: "",
      reviewIssueType: "",
    });
    replaceResultsView([]);
    setSelectedResult(null);
    setShowPilotAdminDialog(false);
    setShowExportPreview(false);
    setShowComparisonModal(false);
    setShowLabelModal(false);
    setDataCorrectionContext(null);
    setPrepareSolutionParent(null);
    setPreparedPresetNameDraft("");
    setPreparedFlowActive(false);
    setPrintBlockedInfo(null);
    setLabelQuantities({});
    endReprint();

    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", window.location.pathname || "/");
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }, [closeSidebar, endReprint, replaceResultsView, setLabelQuantities]);

  const logUnresolvedSearch = useCallback(
    (query, queryType, result, meta = {}) => {
      if (!result || result.found) return;

      const normalizedCas = String(result.cas_number || query || "").trim();
      logObservabilityEvent("search_unresolved", {
        query,
        queryType,
        cas: normalizedCas,
        status: result.upstream_error ? "upstream_error" : "not_found",
        meta,
      });

      void recordDictionaryMissQuery({
        query,
        queryKind: queryType,
        endpoint: "frontend-search",
        context: {
          locale: i18n.language,
          normalizedCas,
          resultCount: 0,
          searchMode: queryType,
          source: "frontend",
        },
      }).catch(() => {
        // Optional pilot telemetry must never affect search UX.
      });
    },
    [i18n.language, logObservabilityEvent]
  );

  const logBatchInputNormalization = (status) => {
    const hasDiagnostics =
      batchSearchInput.duplicateCount > 0 ||
      batchSearchInput.invalidCount > 0 ||
      batchSearchInput.rehyphenatedCount > 0 ||
      batchSearchInput.overLimit;
    if (!hasDiagnostics) return;

    logObservabilityEvent("batch_input_normalized", {
      queryType: "batch",
      status,
      meta: buildBatchSearchTelemetryMeta(batchSearchInput),
    });
  };

  const searchSingle = useCallback(async (directCas) => {
    const query =
      typeof directCas === "string" ? directCas.trim() : singleCas.trim();
    invalidateFavoritePrintLookup();
    if (!query) {
      setError(t("search.errorEmpty"));
      return;
    }
    setError("");
    setLoading(true);
    singleSearchAbortRef.current?.abort?.();
    const controller = new AbortController();
    singleSearchAbortRef.current = controller;
    const requestId = singleSearchRequestRef.current + 1;
    singleSearchRequestRef.current = requestId;
    try {
      const response = await axios.get(`${API}/search-single`, {
        params: { q: query },
        signal: controller.signal,
      });
      if (singleSearchRequestRef.current !== requestId) return;
      const result = response.data;
      replaceResultsView([result]);
      saveToHistory([result]);
      logUnresolvedSearch(query, "single", result, { activeTab: "single" });
    } catch (e) {
      if (isCanceledRequest(e)) return;
      if (singleSearchRequestRef.current !== requestId) return;
      console.error(e);
      setError(t("search.errorSingle"));
    } finally {
      if (singleSearchRequestRef.current === requestId) {
        setLoading(false);
        singleSearchAbortRef.current = null;
      }
    }
  }, [
    singleCas,
    t,
    replaceResultsView,
    saveToHistory,
    logUnresolvedSearch,
    isCanceledRequest,
    invalidateFavoritePrintLookup,
  ]);

  const searchBatch = async () => {
    invalidateFavoritePrintLookup();
    if (!batchCas.trim()) {
      setError(t("search.errorEmpty"));
      return;
    }
    setError("");
    setLoading(true);

    const casNumbers = batchSearchInput.queries;

    if (casNumbers.length === 0) {
      logBatchInputNormalization("no_valid_cas");
      setError(
        batchSearchInput.invalidCount > 0
          ? t("search.batchNoValidCas")
          : t("search.errorNoValid")
      );
      setLoading(false);
      return;
    }

    // Defence-in-depth: the UI already disables the submit button when
    // batchCount > limit, but refuse here too so a stray programmatic
    // call or rapid click cannot bypass the guard and hit the backend
    // (which would 422 on the same check).
    if (batchSearchInput.overLimit) {
      logBatchInputNormalization("over_limit");
      setError(
        t("search.batchOverLimitDetail", {
          count: casNumbers.length,
          limit: BATCH_SEARCH_LIMIT,
          excess: batchSearchInput.excess,
        })
      );
      setLoading(false);
      return;
    }

    logBatchInputNormalization("sent");
    if (batchProgressClearTimeoutRef.current) {
      clearTimeout(batchProgressClearTimeoutRef.current);
      batchProgressClearTimeoutRef.current = null;
    }
    setBatchProgress({ current: 0, total: casNumbers.length });
    batchSearchAbortRef.current?.abort?.();
    const controller = new AbortController();
    batchSearchAbortRef.current = controller;
    const requestId = batchSearchRequestRef.current + 1;
    batchSearchRequestRef.current = requestId;
    const completedEntries = [];
    const commitCompletedResults = () => {
      const batchResults = completedEntries.map((entry) => entry.result);
      replaceResultsView(batchResults);
      saveToHistory(batchResults);
      completedEntries.forEach(({ result, query, batchIndex }) => {
        logUnresolvedSearch(query, "batch", result, {
          activeTab: "batch",
          batchSize: casNumbers.length,
          batchIndex,
        });
      });
    };

    try {
      for (
        let start = 0;
        start < casNumbers.length;
        start += BATCH_SEARCH_CHUNK_SIZE
      ) {
        if (batchSearchRequestRef.current !== requestId) return;
        const chunkCasNumbers = casNumbers.slice(
          start,
          start + BATCH_SEARCH_CHUNK_SIZE,
        );
        const response = await axios.post(
          `${API}/search`,
          {
            cas_numbers: chunkCasNumbers,
          },
          {
            signal: controller.signal,
          },
        );
        if (batchSearchRequestRef.current !== requestId) return;
        const chunkResults = Array.isArray(response.data) ? response.data : [];
        chunkResults.forEach((result, index) => {
          const batchIndex = start + index;
          completedEntries.push({
            result,
            query: chunkCasNumbers[index] || result?.cas_number || "",
            batchIndex,
          });
        });
        setBatchProgress({
          current: Math.min(start + chunkCasNumbers.length, casNumbers.length),
          total: casNumbers.length,
        });
      }

      commitCompletedResults();
    } catch (e) {
      if (isCanceledRequest(e)) return;
      if (batchSearchRequestRef.current !== requestId) return;
      console.error(e);
      if (completedEntries.length > 0) {
        commitCompletedResults();
        setError(t("search.errorBatchPartial"));
      } else {
        setError(t("search.errorBatch"));
      }
    } finally {
      if (batchSearchRequestRef.current === requestId) {
        setLoading(false);
        batchSearchAbortRef.current = null;
        batchProgressClearTimeoutRef.current = setTimeout(() => {
          if (batchSearchRequestRef.current === requestId) {
            setBatchProgress(null);
          }
          batchProgressClearTimeoutRef.current = null;
        }, 800);
      }
    }
  };

  const handleQuickSearch = useCallback((cas) => {
    setSingleCas(cas);
    setActiveTab("single");
    searchSingle(cas);
  }, [searchSingle]);

  useEffect(() => {
    if (hydratedLookupQueryRef.current || typeof window === "undefined") {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const casFromUrl = (params.get("cas") || params.get("q") || "").trim();
    if (!casFromUrl) return;

    hydratedLookupQueryRef.current = true;
    setSingleCas(casFromUrl);
    setActiveTab("single");
    searchSingle(casFromUrl);
  }, [searchSingle]);

  const handleSelectHistoryItem = useCallback(
    (cas) => {
      setSingleCas(cas);
      setActiveTab("single");
      closeSidebar();
    },
    [closeSidebar],
  );

  useEffect(() => {
    if (
      !pilotAuthError ||
      activeSidebarRef.current !== SIDEBAR_IDS.PILOT
    ) {
      return;
    }

    lockPilotAdmin("auth-error");
    closeSidebar();
    setPilotAdminError(pilotAuthError);
    setShowPilotAdminDialog(true);
  }, [closeSidebar, lockPilotAdmin, pilotAuthError]);

  useEffect(() => {
    if (
      pilotAdminUnlocked ||
      !["idle-timeout", "absolute-timeout"].includes(
        pilotAuthorityLockReason,
      ) ||
      activeSidebarRef.current !== SIDEBAR_IDS.PILOT
    ) {
      return;
    }
    closeSidebar();
    setPilotAdminError(
      t("pilot.adminSessionExpired", {
        defaultValue:
          "Admin access expired. Enter the key again to continue.",
      }),
    );
    setShowPilotAdminDialog(true);
  }, [
    closeSidebar,
    pilotAdminUnlocked,
    pilotAuthorityLockReason,
    t,
  ]);

  const handleViewDetailFromResults = useCallback((item) => {
    invalidateFavoritePrintLookup();
    setSelectedResult(item);
  }, [invalidateFavoritePrintLookup]);

  // A stored favorite is a partial copy of an old lookup (no P-codes, no
  // source), so it is only a pointer: look it up again before showing or
  // printing it. Resolves to null when there is nothing to act on, because
  // the lookup failed (already reported) or a newer action replaced it.
  const refreshFavorite = useCallback(async (item, { failedMessage, onStart }) => {
    const casNumber = typeof item?.cas_number === "string" ? item.cas_number.trim() : "";
    invalidateFavoritePrintLookup();
    if (!casNumber) {
      toast.error(failedMessage);
      return null;
    }

    const controller = new AbortController();
    const requestId = favoritePrintRequestRef.current + 1;
    favoritePrintRequestRef.current = requestId;
    favoritePrintCasRef.current = casNumber;
    favoritePrintAbortRef.current = controller;
    onStart?.(item.cas_number);

    setError("");
    try {
      const response = await axios.get(`${API}/search-single`, {
        params: { q: casNumber },
        signal: controller.signal,
      });
      if (
        favoritePrintRequestRef.current !== requestId ||
        favoritePrintCasRef.current !== casNumber
      ) {
        return null;
      }
      // PubChem did not answer. That is a failed lookup, not "no hazard data".
      if (!response.data || response.data.upstream_error) {
        toast.error(failedMessage);
        return null;
      }
      return response.data;
    } catch (error) {
      if (isCanceledRequest(error)) return null;
      if (
        favoritePrintRequestRef.current !== requestId ||
        favoritePrintCasRef.current !== casNumber
      ) {
        return null;
      }
      toast.error(failedMessage);
      return null;
    } finally {
      if (favoritePrintRequestRef.current === requestId) {
        favoritePrintAbortRef.current = null;
        setFavoriteDetailLoadingCas("");
      }
    }
  }, [invalidateFavoritePrintLookup, isCanceledRequest]);

  const handleViewDetailFromFavorites = useCallback(async (item) => {
    const refreshedItem = await refreshFavorite(item, {
      failedMessage: t("favorites.detailLookupFailed"),
      onStart: setFavoriteDetailLoadingCas,
    });
    if (!refreshedItem) return;
    if (!refreshedItem.found) {
      toast.error(t("favorites.detailNotFound"));
      return;
    }
    setSelectedResult(refreshedItem);
    closeSidebar();
  }, [closeSidebar, refreshFavorite, t]);

  const handlePrintLabelFromFavorites = useCallback(async (item) => {
    const refreshedItem = await refreshFavorite(item, {
      failedMessage: t("label.favoritePrintLookupFailed", {
        defaultValue:
          "Could not refresh this favorite before printing. Search it again, then print from the fresh result.",
      }),
    });
    if (!refreshedItem) return;
    const refreshedEffective = getEffectiveClassification(refreshedItem);
    if (!refreshedItem.found || !hasGhsData(refreshedEffective)) {
      toast.error(t("label.noPrintableHazardData"));
      return;
    }
    setSelectedForLabel([refreshedItem]);
    closeSidebar();
    setShowLabelModal(true);
  }, [
    closeSidebar,
    getEffectiveClassification,
    refreshFavorite,
    setSelectedForLabel,
    t,
  ]);

  const handlePrintLabelFromDetail = useCallback((item) => {
    invalidateFavoritePrintLookup();
    const effective = getEffectiveClassification(item);
    if (!hasGhsData(effective)) {
      toast.error(t("label.noPrintableHazardData"));
      return;
    }
    setSelectedForLabel([item]);
    setSelectedResult(null);
    setShowLabelModal(true);
  }, [
    getEffectiveClassification,
    invalidateFavoritePrintLookup,
    setSelectedForLabel,
    t,
  ]);

  const handleTogglePilotDashboard = useCallback(() => {
    if (!PILOT_ADMIN_ENABLED) return;
    if (!pilotAdminUnlocked) {
      closeSidebar();
      setPilotAdminError("");
      setShowPilotAdminDialog(true);
      return;
    }
    toggleSidebar(SIDEBAR_IDS.PILOT);
  }, [closeSidebar, pilotAdminUnlocked, toggleSidebar]);

  const handleSubmitPilotAdminKey = useCallback(
    (value) => {
      const normalized = typeof value === "string" ? value.trim() : "";
      if (!normalized) {
        setPilotAdminError(
          t("pilot.adminKeyRequired", {
            defaultValue: "Enter an admin key to unlock admin tools.",
          })
        );
        return;
      }

      unlockPilotAdmin(normalized);
      setPilotAdminError("");
      setShowPilotAdminDialog(false);
      replaceSidebar(SIDEBAR_IDS.PILOT);
    },
    [replaceSidebar, t, unlockPilotAdmin]
  );

  const handleLockPilotAdmin = useCallback(() => {
    lockPilotAdmin("manual");
    closeSidebar();
    setPilotAdminError("");
    setShowPilotAdminDialog(false);
  }, [closeSidebar, lockPilotAdmin]);

  const handleOpenLabelModal = useCallback(() => {
    invalidateFavoritePrintLookup();
    const getPrintableResults = (items) =>
      items.filter((r) => r.found && hasGhsData(getEffectiveClassification(r)));
    const printableSelection = getPrintableResults(selectedForLabel);
    if (selectedForLabel.length > 0 && printableSelection.length > 0) {
      if (printableSelection.length !== selectedForLabel.length) {
        setSelectedForLabel(printableSelection);
      }
      setShowLabelModal(true);
      return;
    }

    const printableVisibleResults = getPrintableResults(sortedResults);
    if (printableVisibleResults.length === 0) {
      toast.error(t("label.noPrintableHazardData"));
      return;
    }

    setSelectedForLabel(printableVisibleResults);
    setShowLabelModal(true);
  }, [
    getEffectiveClassification,
    invalidateFavoritePrintLookup,
    selectedForLabel,
    setSelectedForLabel,
    sortedResults,
    t,
  ]);

  // Pilot refinement: table-context bulk actions now follow the
  // filtered/sorted view the user is actually looking at, not the raw
  // hidden result set behind it.
  const handlePrintAllWithGhs = useCallback(() => {
    const printable = sortedResults.filter(
      (r) => r.found && hasGhsData(getEffectiveClassification(r))
    );
    invalidateFavoritePrintLookup();
    setSelectedForLabel(printable);
    setShowLabelModal(true);
  }, [
    sortedResults,
    getEffectiveClassification,
    invalidateFavoritePrintLookup,
    setSelectedForLabel,
  ]);

  // Pilot refinement: count the same visible subset that the shortcut
  // will act on, so the button reflects the current table scope.
  const printableWithGhsCount = useMemo(
    () =>
      sortedResults.filter(
        (r) => r.found && hasGhsData(getEffectiveClassification(r))
      ).length,
    [sortedResults, getEffectiveClassification]
  );

  const handleOpenExportPreview = useCallback((format) => {
    setExportPreviewFormat(format);
    setShowExportPreview(true);
  }, []);

  const handleConfirmExport = useCallback(
    async (format, scopedResults = exportResults, scopeMeta = {}) => {
      const { exportToCSV, exportToExcel } = await import("@/utils/exportData");
      if (format === "csv") {
        await exportToCSV(scopedResults, scopeMeta);
        return;
      }
      await exportToExcel(scopedResults, scopeMeta);
    },
    [exportResults]
  );

  const pilotAttentionCount = useMemo(() => {
    const dictionary = pilotReport?.dictionary || {};
    return (
      (dictionary.pendingAliasCount || 0) +
      (dictionary.openMissQueryCount || 0) +
      (dictionary.openCorrectionRequestCount || 0)
    );
  }, [pilotReport]);

  const handlePrintLabels = useCallback(async (configOverride, itemOverride) => {
    const effectiveLabelConfig = configOverride || labelConfig;
    const sourceSelection = itemOverride || selectedForLabel;
    const printableSelection = sourceSelection.map((chemical) =>
      resolveEffectiveChemicalForPrint(chemical, customGHSSettings)
    );
    setPrintBlockedInfo(null);

    const { printLabels } = await import("@/utils/printLabels");

    printLabels(
      printableSelection,
      effectiveLabelConfig,
      {},
      customLabelFields,
      labelQuantities,
      labProfile,
      {
        onPrintHandoff: () => {
          addRecentPrint({
            items: printableSelection,
            labelConfig: effectiveLabelConfig,
            customLabelFields,
            labelQuantities,
            labProfile,
          });
        },
        onPrintBlocked: (blockedInfo) => {
          setPrintBlockedInfo(blockedInfo);
        },
      },
      { locale: i18n.language }
    );
  }, [
    selectedForLabel,
    labelConfig,
    customGHSSettings,
    customLabelFields,
    labelQuantities,
    labProfile,
    addRecentPrint,
    i18n.language,
  ]);

  const handleExportLabelsPdf = useCallback(async (configOverride, itemOverride) => {
    const effectiveLabelConfig = configOverride || labelConfig;
    const sourceSelection = itemOverride || selectedForLabel;
    const printableSelection = sourceSelection.map((chemical) =>
      resolveEffectiveChemicalForPrint(chemical, customGHSSettings)
    );
    setPrintBlockedInfo(null);

    const { exportLabelsPdf } = await import("@/utils/printPdfExport");

    const result = await exportLabelsPdf(
      printableSelection,
      effectiveLabelConfig,
      {},
      customLabelFields,
      labelQuantities,
      labProfile,
      {
        onPdfExportComplete: () => {
          addRecentPrint({
            items: printableSelection,
            labelConfig: effectiveLabelConfig,
            customLabelFields,
            labelQuantities,
            labProfile,
          });
          toast.success(t("label.pdfExportComplete"));
        },
        onPdfExportError: (blockedInfo) => {
          toast.error(blockedInfo?.message || t("label.pdfExportFailed"));
        },
        onPrintBlocked: (blockedInfo) => {
          setPrintBlockedInfo(blockedInfo);
        },
      },
      { locale: i18n.language }
    );

    return result;
  }, [
    selectedForLabel,
    labelConfig,
    customGHSSettings,
    customLabelFields,
    labelQuantities,
    labProfile,
    addRecentPrint,
    i18n.language,
    t,
  ]);

  const handleLoadRecentPrint = useCallback(
    async (record) => {
      const historicalItems = Array.isArray(record?.items) ? record.items : [];
      const casNumbers = [
        ...new Set(
          historicalItems
            .map(
              (item) =>
                item?.preparedSolution?.parentCas || item?.cas_number || "",
            )
            .filter(Boolean),
        ),
      ];
      // Prepared items whose solvent hazards were merged: look the solvent
      // up again so the reprint carries current solvent data.
      const solventCasNumbers = [
        ...new Set(
          historicalItems
            .map((item) =>
              item?.isPreparedSolution ? item?.preparedSolution?.solventCas || "" : "",
            )
            .filter((cas) => cas && !casNumbers.includes(cas)),
        ),
      ];
      invalidateFavoritePrintLookup();
      if (casNumbers.length === 0) {
        toast.error(
          t("label.recentPrintRefreshFailed", {
            defaultValue:
              "Could not refresh this historical print job. Search the chemicals again before printing.",
          }),
        );
        return;
      }

      const controller = new AbortController();
      const requestId = recentPrintRequestRef.current + 1;
      recentPrintRequestRef.current = requestId;
      recentPrintAbortRef.current = controller;
      setRecentPrintLoadingId(record.id);
      setPrintBlockedInfo(null);
      try {
        // In the same chunks as a batch search: a job can hold a full batch.
        const lookupCasNumbers = [...casNumbers, ...solventCasNumbers];
        const currentResults = [];
        for (
          let start = 0;
          start < lookupCasNumbers.length;
          start += BATCH_SEARCH_CHUNK_SIZE
        ) {
          const response = await axios.post(
            `${API}/search`,
            {
              cas_numbers: lookupCasNumbers.slice(
                start,
                start + BATCH_SEARCH_CHUNK_SIZE,
              ),
            },
            { signal: controller.signal },
          );
          if (recentPrintRequestRef.current !== requestId) return;
          if (Array.isArray(response.data)) currentResults.push(...response.data);
        }

        const refreshed = rehydrateHistoricalPrintItems(record, currentResults);
        if (
          refreshed.issues.length > 0 &&
          currentResults.some((result) => result?.upstream_error)
        ) {
          toast.error(t("label.recentPrintLookupFailed"));
          return;
        }
        if (refreshed.issues.length > 0 || refreshed.items.length === 0) {
          toast.error(
            t("label.recentPrintRefreshFailed", {
              defaultValue:
                "This historical print job no longer matches current lookup data. Search and review the chemicals again before printing.",
            }),
          );
          return;
        }

        loadRecentPrint(record);
        setSelectedForLabel(refreshed.items);
        // A prepared solution is as short-lived here as when it was prepared:
        // closing the panel clears it, and its quantity, from the selection.
        setPreparedFlowActive(refreshed.items.some(isPreparedSolutionItem));
        setShowLabelModal(true);
      } catch (error) {
        if (isCanceledRequest(error)) return;
        if (recentPrintRequestRef.current !== requestId) return;
        toast.error(t("label.recentPrintLookupFailed"));
      } finally {
        if (recentPrintRequestRef.current === requestId) {
          recentPrintAbortRef.current = null;
          setRecentPrintLoadingId(null);
        }
      }
    },
    [
      invalidateFavoritePrintLookup,
      isCanceledRequest,
      loadRecentPrint,
      setSelectedForLabel,
      t,
    ],
  );

  // ── v1.9 M3 Tier 1: prepare-solution flow ───────────────
  //
  // Three entry / exit points, all wired directly — no delegation
  // through handleOpenLabelModal (which contains the auto-select-
  // all-found fallback that would clobber our single prepared item).

  // Entry: from DetailModal's "Prepare solution" button.
  const handleOpenPrepareSolution = useCallback((chem) => {
    invalidateFavoritePrintLookup();
    setPreparedPresetNameDraft("");
    setPrepareSolutionParent(chem);
  }, [invalidateFavoritePrintLookup]);

  const handleOpenDataCorrection = useCallback((context) => {
    setDataCorrectionContext(context);
  }, []);

  const handleCorrectionSubmitted = useCallback(() => {
    if (showPilotDashboard && pilotAdminUnlocked) {
      refreshPilotDashboard();
    }
  }, [pilotAdminUnlocked, refreshPilotDashboard, showPilotDashboard]);

  // Cancel / close the PrepareSolutionModal without submitting.
  // Must not touch any selection state: user intent was "never mind".
  const handleClosePrepareSolution = useCallback(() => {
    // Drop any solvent lookup still in flight so it cannot open a label.
    preparedSolventLookupRef.current += 1;
    setPreparedSolventLookupPending(false);
    setPreparedPresetNameDraft("");
    setPrepareSolutionParent(null);
  }, []);

  const handleReprintPreparedRecent = useCallback(
    async (record, recordId) => {
      if (
        !record?.parentCas ||
        activeSidebarRef.current !== SIDEBAR_IDS.PREPARED
      ) {
        return;
      }
      invalidateFavoritePrintLookup();
      invalidatePreparedReprintLookup();
      const controller = new AbortController();
      const requestId = preparedReprintRequestRef.current + 1;
      preparedReprintRequestRef.current = requestId;
      preparedReprintAbortRef.current = controller;
      const activeId = recordId || record.createdAt || `recent-${record.parentCas}`;
      setPreparedReprintingId(activeId);
      const requestStillOwnsPrepared = () =>
        preparedReprintRequestRef.current === requestId &&
        activeSidebarRef.current === SIDEBAR_IDS.PREPARED;
      try {
        const response = await axios.get(`${API}/search-single`, {
          params: { q: record.parentCas },
          signal: controller.signal,
        });
        if (!requestStillOwnsPrepared()) return;
        const parent = response.data;
        if (!parent?.found) {
          toast.error(t("prepared.reprintParentUnavailable"));
          return;
        }
        const solventResult = await lookupPreparedSolvent(record.solvent, {
          signal: controller.signal,
        });
        if (!requestStillOwnsPrepared()) return;
        const preparedItem = buildPreparedSolutionItem(parent, record, {
          solventResult,
        });
        if (!preparedItem) {
          toast.error(t("prepared.reprintBuildFailed"));
          return;
        }
        setSelectedForLabel([preparedItem]);
        setLabelQuantities({});
        setPreparedFlowActive(true);
        closeSidebar();
        setShowLabelModal(true);
      } catch (e) {
        if (isCanceledRequest(e) || !requestStillOwnsPrepared()) return;
        console.error(e);
        toast.error(t("prepared.reprintFailed"));
      } finally {
        if (requestStillOwnsPrepared()) {
          preparedReprintAbortRef.current = null;
          setPreparedReprintingId(null);
        }
      }
    },
    [
      closeSidebar,
      invalidateFavoritePrintLookup,
      invalidatePreparedReprintLookup,
      isCanceledRequest,
      lookupPreparedSolvent,
      setSelectedForLabel,
      setLabelQuantities,
      t,
    ]
  );

  // Submit: build the derived item, hard-replace selection + quantities,
  // close BOTH the prepare-solution modal and the underlying DetailModal,
  // then open LabelPrintModal. All state mutations happen in the same
  // tick so React batches them — no delegation to legacy handlers.
  const completePrepareSolutionSubmit = useCallback(
    (parent, formValues, solventResult) => {
      const preparedItem = buildPreparedSolutionItem(parent, formValues, {
        solventResult,
      });
      if (!preparedItem) return; // validation already blocked this in the modal, but guard anyway

      // Replace selection with exactly this one prepared item.
      invalidateFavoritePrintLookup();
      setSelectedForLabel([preparedItem]);
      // Reset quantities so the prepared item starts at 1, not inheriting
      // any stale count from a parent chemical that happens to share its CAS.
      setLabelQuantities({});
      // Mark the prepared-solution print session as active. This signal
      // is what `handleCloseLabelModal` uses to wipe selection + quantities
      // on close — independent of whether the user has manually removed
      // the prepared item from the selected list inside LabelPrintModal.
      setPreparedFlowActive(true);
      // Tier 2 PR-2A: append to recent-prepared localStorage store.
      // Workflow-only — no hazard data flows in here (see
      // buildRecentRecord + usePreparedRecents).
      const recentRecord = buildRecentRecord(preparedItem);
      if (recentRecord) addPreparedRecent(recentRecord);
      // Close both modals of the prepare-solution flow.
      setPreparedPresetNameDraft("");
      setPrepareSolutionParent(null);
      setSelectedResult(null);
      // Hand off to the existing print modal.
      setShowLabelModal(true);
    },
    [
      setSelectedForLabel,
      setLabelQuantities,
      setShowLabelModal,
      addPreparedRecent,
      setPreparedPresetNameDraft,
      invalidateFavoritePrintLookup,
    ]
  );

  // Water (or blank) builds synchronously, as before. Any other solvent is
  // looked up first; submit stays disabled meanwhile, and closing the form
  // drops the pending lookup.
  const handleSubmitPrepareSolution = useCallback(
    (formValues) => {
      if (!prepareSolutionParent) return;
      const parent = prepareSolutionParent;
      if (!getSolventLookupQuery(formValues?.solvent)) {
        completePrepareSolutionSubmit(parent, formValues, null);
        return;
      }
      const requestId = preparedSolventLookupRef.current + 1;
      preparedSolventLookupRef.current = requestId;
      setPreparedSolventLookupPending(true);
      lookupPreparedSolvent(formValues.solvent)
        .catch(() => null)
        .then((solventResult) => {
          if (preparedSolventLookupRef.current !== requestId) return;
          setPreparedSolventLookupPending(false);
          completePrepareSolutionSubmit(parent, formValues, solventResult);
        });
    },
    [prepareSolutionParent, completePrepareSolutionSubmit, lookupPreparedSolvent]
  );

  // LabelPrintModal close: if this close is ending a prepared-solution
  // print session, wipe selection + quantities so the prepared flow
  // doesn't leave a ghost CAS-match selected state back in ResultsTable
  // and — critically — doesn't leak `labelQuantities[parentCas]` into
  // a subsequent normal print flow for the same parent chemical.
  //
  // We gate on the session flag, NOT on "is there still a prepared item
  // in `selectedForLabel`?" — a user who removes the prepared item
  // inside LabelPrintModal and THEN closes would otherwise bypass
  // cleanup and leak a stale quantity.
  //
  // Decision locked in plan v2: "prepared flow is one-shot ephemeral".
  // We do NOT attempt to restore a previous selection snapshot.
  const handleCloseLabelModal = useCallback(() => {
    // Drop a print-history lookup still in flight, so it cannot reopen the
    // panel or change the selection behind it.
    invalidateFavoritePrintLookup();
    setShowLabelModal(false);
    setPrintBlockedInfo(null);
    endReprint();
    if (preparedFlowActive) {
      setSelectedForLabel([]);
      setLabelQuantities({});
      setPreparedFlowActive(false);
      return;
    }
    // A reprint ends with the panel. The chemicals stay selected and go back
    // to the choices saved for them, like the lab details and label fields.
    setSelectedForLabel(dropPrintHistorySelections);
  }, [
    endReprint,
    invalidateFavoritePrintLookup,
    preparedFlowActive,
    setSelectedForLabel,
    setLabelQuantities,
  ]);

  const handleClearFavorites = useCallback(() => {
    invalidateFavoritePrintLookup();
    clearFavorites();
  }, [clearFavorites, invalidateFavoritePrintLookup]);

  const handleToggleFavoriteFromFavorites = useCallback((item) => {
    invalidateFavoritePrintLookup();
    toggleFavorite(item);
  }, [invalidateFavoritePrintLookup, toggleFavorite]);

  const handleToggleFavorites = useCallback(() => {
    toggleSidebar(SIDEBAR_IDS.FAVORITES);
  }, [toggleSidebar]);

  const handleToggleHistory = useCallback(() => {
    toggleSidebar(SIDEBAR_IDS.HISTORY);
  }, [toggleSidebar]);

  const handleTogglePrepared = useCallback(() => {
    toggleSidebar(SIDEBAR_IDS.PREPARED);
  }, [toggleSidebar]);

  const handleToggleThemeMode = useCallback(() => {
    setThemeMode((currentMode) => getNextThemeMode(currentMode));
  }, []);

  useEffect(() => {
    persistThemeMode(themeMode);
  }, [themeMode]);

  // ── Render ──
  const appThemeClassName = getThemeModeClassName(themeMode);
  const toastTheme = themeMode === THEME_MODES.DARK_BENCH ? "dark" : "light";

  return (
    <div
      className={`${appThemeClassName} notebook-app min-h-screen`}
      data-testid="app-shell"
    >
      <div
        className="notebook-grain"
        aria-hidden="true"
        data-testid="notebook-grain"
      />
      <div className="notebook-shell-content">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[100] focus:rounded-md focus:bg-[hsl(var(--notebook-action))] focus:px-4 focus:py-2 focus:text-[hsl(var(--notebook-surface))]">
          {t("a11y.skipToContent")}
        </a>
        <Toaster position="top-right" theme={toastTheme} richColors />

        <Header
          favorites={favorites}
          history={history}
          preparedCount={preparedRecents.length}
          opsEventCount={observabilityEventCount}
          pilotAttentionCount={pilotAttentionCount}
          showPilotDashboardButton={PILOT_ADMIN_ENABLED}
          pilotAdminUnlocked={pilotAdminUnlocked}
          showFavorites={showFavorites}
          showHistory={showHistory}
          showPilotDashboard={showPilotDashboard}
          themeMode={themeMode}
          onTogglePilotDashboard={handleTogglePilotDashboard}
          onToggleFavorites={handleToggleFavorites}
          onToggleHistory={handleToggleHistory}
          onTogglePrepared={handleTogglePrepared}
          onToggleThemeMode={handleToggleThemeMode}
          onGoHome={handleGoHome}
        />

        {showPilotAdminDialog && (
          <AdminAccessDialog
            error={pilotAdminError}
            initialValue=""
            onClose={() => setShowPilotAdminDialog(false)}
            onSubmit={handleSubmitPilotAdminKey}
          />
        )}

        <Suspense fallback={<DeferredOverlayFallback />}>
          {showPilotDashboard && pilotAdminUnlocked && (
            <PilotDashboardSidebar
              report={pilotReport}
              aliases={pilotAliases}
              manualEntries={pilotManualEntries}
              referenceLinks={pilotReferenceLinks}
              correctionRequests={pilotCorrectionRequests}
              loading={pilotLoading}
              saving={pilotSaving}
              error={pilotError}
              onClose={closeSidebar}
              onLock={handleLockPilotAdmin}
              onRefresh={refreshPilotDashboard}
              onExportObservabilityReport={() =>
                exportObservabilityReport({ adminKey: pilotAdminKey })
              }
              onSaveManualEntry={savePilotManualEntry}
              onSaveAlias={savePilotAlias}
              onSaveReferenceLink={savePilotReferenceLink}
              onResolveMissQuery={resolvePilotMissQuery}
              onPurgeStaleMissQueries={purgePilotStaleMissQueries}
              onUpdateCorrectionRequestStatus={updatePilotCorrectionRequestStatus}
            />
          )}

          {showFavorites && (
            <FavoritesSidebar
              favorites={favorites}
              onClose={closeSidebar}
              onClearFavorites={handleClearFavorites}
              onToggleFavorite={handleToggleFavoriteFromFavorites}
              onViewDetail={handleViewDetailFromFavorites}
              detailLoadingCas={favoriteDetailLoadingCas}
              onPrintLabel={handlePrintLabelFromFavorites}
            />
          )}

          {showHistory && (
            <HistorySidebar
              history={history}
              onClose={closeSidebar}
              onClearHistory={clearHistory}
              onSelectHistoryItem={handleSelectHistoryItem}
            />
          )}

          {showPrepared && (
            <PreparedSidebar
              recents={preparedRecents}
              onClose={closeSidebar}
              onClearRecents={clearPreparedRecents}
              onReprint={handleReprintPreparedRecent}
              reprintingId={preparedReprintingId}
            />
          )}

          {showExportPreview && (
            <ExportPreviewModal
              results={exportResults}
              allResults={allExportResults}
              initialFormat={exportPreviewFormat}
              onClose={() => setShowExportPreview(false)}
              onConfirm={handleConfirmExport}
            />
          )}
        </Suspense>

        <main id="main-content" className="max-w-7xl mx-auto px-4 py-6">
          <SearchSection
            activeTab={activeTab}
            singleCas={singleCas}
            batchCas={batchCas}
            loading={loading}
            error={error}
            batchCount={batchCount}
            batchSummary={batchSearchInput}
            searchInputRef={searchInputRef}
            onSetActiveTab={setActiveTab}
            onSetSingleCas={setSingleCas}
            onSetBatchCas={setBatchCas}
            onSearchSingle={searchSingle}
            onSearchBatch={searchBatch}
            history={history}
            favorites={favorites}
            batchProgress={batchProgress}
          />

        {loading && <SkeletonTable />}

        {results.length > 0 && !loading && (
          <>
            <div className="notebook-kicker mt-8">
              02 — {t("results.title")} / Output
            </div>
            {/* v1.8 M1: warn when any row had a transient PubChem failure */}
            <UpstreamErrorBanner
              count={results.filter((r) => r.upstream_error).length}
            />
            <Suspense fallback={<SkeletonTable rows={3} />}>
              <ResultsTable
                results={sortedResults}
                allResults={results}
                totalCount={results.length}
                batchSummary={activeTab === "batch" ? batchSearchInput : null}
                resultFilter={resultFilter}
                onSetResultFilter={setResultFilter}
                advancedFilter={advancedFilter}
                onSetAdvancedFilter={setAdvancedFilter}
                sortConfig={sortConfig}
                onRequestSort={requestSort}
                selectedForLabel={selectedForLabel}
                expandedOtherClassifications={expandedOtherClassifications}
                onOpenLabelModal={handleOpenLabelModal}
                onPrintAllWithGhs={handlePrintAllWithGhs}
                printAllWithGhsCount={printableWithGhsCount}
                onExportToExcel={() => handleOpenExportPreview("xlsx")}
                onExportToCSV={() => handleOpenExportPreview("csv")}
                onSelectAllForLabel={() =>
                  selectAllForLabel(
                    sortedResults.filter(
                      (r) =>
                        r.found && hasGhsData(getEffectiveClassification(r)),
                    ),
                  )
                }
                onClearLabelSelection={clearLabelSelection}
                onToggleSelectForLabel={toggleSelectForLabel}
                isSelectedForLabel={isSelectedForLabel}
                onToggleFavorite={toggleFavorite}
                isFavorited={isFavorited}
                getEffectiveClassification={getEffectiveClassification}
                onToggleOtherClassifications={toggleOtherClassifications}
                onSetCustomClassification={setCustomClassification}
                onClearCustomClassification={clearCustomClassification}
                onViewDetail={handleViewDetailFromResults}
                onOpenComparison={() => setShowComparisonModal(true)}
                onOpenDataCorrection={handleOpenDataCorrection}
              />
            </Suspense>
            {/* v1.8 M1: trust-boundary disclaimer */}
            <AuthoritativeSourceNote variant="results" />
            <ProductTrustPanel
              variant="results"
              onOpenDataCorrection={handleOpenDataCorrection}
            />
          </>
        )}

        {results.length === 0 && !loading && (
          <EmptyState
            onQuickSearch={handleQuickSearch}
            themeMode={themeMode}
            trustPanel={
              <ProductTrustPanel
                variant="empty"
                embedded
                onOpenDataCorrection={handleOpenDataCorrection}
              />
            }
          />
        )}
        </main>

      <Suspense fallback={<DeferredOverlayFallback />}>
        {selectedResult && (
          <DetailModal
            result={selectedResult}
            onClose={() => setSelectedResult(null)}
            onToggleFavorite={toggleFavorite}
            isFavorited={isFavorited}
            getEffectiveClassification={getEffectiveClassification}
            customGHSSettings={customGHSSettings}
            onSetCustomClassification={setCustomClassification}
            hasCustomClassification={hasCustomClassification}
            onClearCustomClassification={clearCustomClassification}
            onPrintLabel={handlePrintLabelFromDetail}
            onPrepareSolution={handleOpenPrepareSolution}
            onOpenDataCorrection={handleOpenDataCorrection}
            // When PrepareSolutionModal is stacked on top, mark the
            // DetailModal as inert / aria-hidden so screen readers see
            // only one active modal at a time and pointer/keyboard
            // interaction is suppressed on this layer.
            suppressed={Boolean(prepareSolutionParent || dataCorrectionContext)}
          />
        )}

        {dataCorrectionContext && (
          <DataCorrectionDialog
            context={dataCorrectionContext}
            onClose={() => setDataCorrectionContext(null)}
            onSubmitted={handleCorrectionSubmitted}
          />
        )}

        {prepareSolutionParent && (
          <PrepareSolutionModal
            parent={prepareSolutionParent}
            onSubmit={handleSubmitPrepareSolution}
            onClose={handleClosePrepareSolution}
            recents={preparedRecents}
            presets={preparedPresets}
            onSavePreset={handleSavePreparedPreset}
            presetNameValue={preparedPresetNameDraft}
            onPresetNameChange={setPreparedPresetNameDraft}
            submitPending={preparedSolventLookupPending}
          />
        )}

        {showComparisonModal && (
          <ComparisonModal
            chemicals={selectedForLabel
              .filter((r) => r.found && r.ghs_pictograms?.length > 0)
              .slice(0, 5)}
            getEffectiveClassification={getEffectiveClassification}
            onClose={() => setShowComparisonModal(false)}
          />
        )}

        {showLabelModal && (
          <LabelPrintModal
            selectedForLabel={selectedForLabel}
            labelConfig={labelConfig}
            customGHSSettings={customGHSSettings}
            onLabelConfigChange={setLabelConfig}
            customLabelFields={customLabelFields}
            onCustomLabelFieldsChange={setCustomLabelFields}
            labProfile={labProfile}
            isReprintLabProfile={isReprintLabProfile}
            onLabProfileChange={setLabProfile}
            onClearLabProfile={clearLabProfile}
            labelQuantities={labelQuantities}
            onLabelQuantitiesChange={setLabelQuantities}
            onPrintLabels={handlePrintLabels}
            onExportLabelsPdf={handleExportLabelsPdf}
            onToggleSelectForLabel={toggleSelectForLabel}
            printTemplates={printTemplates}
            onSaveTemplate={saveTemplate}
            onLoadTemplate={loadTemplate}
            onDeleteTemplate={deleteTemplate}
            recentPrints={recentPrints}
            recentPrintLoadingId={recentPrintLoadingId}
            onLoadRecentPrint={handleLoadRecentPrint}
            onClearRecentPrints={clearRecentPrints}
            printBlockedInfo={printBlockedInfo}
            onClearPrintBlockedInfo={() => setPrintBlockedInfo(null)}
            onClose={handleCloseLabelModal}
          />
        )}
      </Suspense>

        <Footer />
      </div>
    </div>
  );
}

export default App;
