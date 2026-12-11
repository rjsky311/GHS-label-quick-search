import i18n from "@/i18n";
import {
  getLocalizedPictogramName,
  getLocalizedSignalWord,
  getLocalizedStatementText,
  resolveTrustedChineseName,
} from "@/utils/ghsText";
import {
  hasGhsData,
  hasRenderableGhsPictograms,
} from "@/utils/ghsAvailability";
import { getReferenceLinks } from "@/utils/sdsLinks";
import { getClassificationSourceDetail } from "@/utils/classificationEvidence";
import {
  DATA_QUALITY_ISSUE_TYPES,
  getDataQualityIssueDisplayLabel,
  getDataQualityIssues,
  sortDataQualityIssuesForReview,
} from "@/utils/dataQuality";

export const EXPORT_SCOPE_KEYS = Object.freeze({
  ALL: "all",
  VISIBLE: "visible",
  READY: "ready",
  NEEDS_REVIEW: "needs-review",
  UNRESOLVED: "unresolved",
});

function hasDirectPictogramVisual(result) {
  return hasRenderableGhsPictograms(result);
}

function getExportReviewReasonLabel(type, t) {
  return getDataQualityIssueDisplayLabel(type, t);
}

function getExportPrimaryReviewActionLabel(type, t) {
  const labels = {
    [DATA_QUALITY_ISSUE_TYPES.UPSTREAM_ERROR]: t("export.reviewActionRetryUpstream"),
    [DATA_QUALITY_ISSUE_TYPES.UNRESOLVED_SEARCH]: t(
      "export.reviewActionReportLookupGap",
    ),
    [DATA_QUALITY_ISSUE_TYPES.NO_GHS_DATA]: t("export.reviewActionReportNoGhs"),
    [DATA_QUALITY_ISSUE_TYPES.GHS_TEXT_NO_PICTOGRAMS]: t(
      "export.reviewActionReviewPictograms",
    ),
    [DATA_QUALITY_ISSUE_TYPES.SOURCE_CONFLICT]: t(
      "export.reviewActionReviewSourceConflict",
    ),
    [DATA_QUALITY_ISSUE_TYPES.MULTIPLE_CLASSIFICATIONS]: t(
      "export.reviewActionConfirmMultipleGhs",
    ),
    [DATA_QUALITY_ISSUE_TYPES.MISSING_CHINESE_NAME]: t(
      "export.reviewActionReportChineseName",
    ),
  };
  return labels[type] || t("export.reviewActionReviewData");
}

function hasMultipleClassifications(result) {
  return Boolean(
    result?.has_multiple_classifications || result?.other_classifications?.length > 0
  );
}

function hasManualClassificationSelection(result) {
  return result?.selected_classification_index != null || result?.customNote;
}

function resolveMultipleGhsStatus(result, t) {
  if (!hasMultipleClassifications(result)) return t("export.multipleGhsNone");
  if (hasManualClassificationSelection(result)) return t("export.multipleGhsManual");
  return t("export.multipleGhsSystemSuggested");
}

export function isExportNeedsReviewRow(result) {
  if (isExportUnresolvedRow(result)) return false;
  return getDataQualityIssues(result, result).length > 0;
}

export function isExportReadyRow(result) {
  return result?.found !== false && hasGhsData(result) && !isExportNeedsReviewRow(result);
}

export function isExportUnresolvedRow(result) {
  return result?.found === false && !result?.upstream_error;
}

export function getExportScopeOptions({ allResults = [], visibleResults = [] } = {}) {
  const visible = Array.isArray(visibleResults) ? visibleResults : [];
  const all = Array.isArray(allResults) && allResults.length > 0 ? allResults : visible;

  return [
    {
      key: EXPORT_SCOPE_KEYS.ALL,
      labelKey: "exportPreview.scopeAll",
      bodyKey: "exportPreview.scopeAllBody",
      results: all,
    },
    {
      key: EXPORT_SCOPE_KEYS.VISIBLE,
      labelKey: "exportPreview.scopeVisible",
      bodyKey: "exportPreview.scopeVisibleBody",
      results: visible,
    },
    {
      key: EXPORT_SCOPE_KEYS.READY,
      labelKey: "exportPreview.scopeReady",
      bodyKey: "exportPreview.scopeReadyBody",
      results: all.filter(isExportReadyRow),
    },
    {
      key: EXPORT_SCOPE_KEYS.NEEDS_REVIEW,
      labelKey: "exportPreview.scopeNeedsReview",
      bodyKey: "exportPreview.scopeNeedsReviewBody",
      results: all.filter(isExportNeedsReviewRow),
    },
    {
      key: EXPORT_SCOPE_KEYS.UNRESOLVED,
      labelKey: "exportPreview.scopeUnresolved",
      bodyKey: "exportPreview.scopeUnresolvedBody",
      results: all.filter(isExportUnresolvedRow),
    },
  ];
}

export function summarizeExportResults(results = []) {
  const rows = Array.isArray(results) ? results : [];
  return rows.reduce(
    (summary, result) => ({
      total: summary.total + 1,
      found: summary.found + (result?.found ? 1 : 0),
      ready: summary.ready + (isExportReadyRow(result) ? 1 : 0),
      needsReview:
        summary.needsReview + (isExportNeedsReviewRow(result) ? 1 : 0),
      unresolved: summary.unresolved + (isExportUnresolvedRow(result) ? 1 : 0),
      upstreamError: summary.upstreamError + (result?.upstream_error ? 1 : 0),
    }),
    {
      total: 0,
      found: 0,
      ready: 0,
      needsReview: 0,
      unresolved: 0,
      upstreamError: 0,
    },
  );
}

export function resolveExportDataState(result, t) {
  if (result?.upstream_error) return t("export.dataStateUpstreamError");
  if (result?.found === false) return t("export.dataStateNotFound");
  if (hasGhsData(result) && !hasDirectPictogramVisual(result)) {
    return t("export.dataStateTextOnly");
  }
  if (!hasGhsData(result)) return t("export.dataStateNoGhs");
  return t("export.dataStateRenderable");
}

function buildExportTrustCells(result, t) {
  const references = getReferenceLinks(result);
  const reviewIssues = sortDataQualityIssuesForReview(
    getDataQualityIssues(result, result),
  );
  const sourceConflict = Boolean(
    result?.source_conflict || result?.source_conflicts?.length > 0
  );
  const missingChineseName = Boolean(
    reviewIssues.find(
      (issue) => issue.type === DATA_QUALITY_ISSUE_TYPES.MISSING_CHINESE_NAME
    )
  );
  return [
    resolveExportDataState(result, t),
    result?.found !== false &&
    hasGhsData(result) &&
    hasDirectPictogramVisual(result)
      ? t("export.yes")
      : t("export.no"),
    reviewIssues.length ? t("export.yes") : t("export.no"),
    reviewIssues.length
      ? reviewIssues
          .map((issue) => getExportReviewReasonLabel(issue.type, t))
          .join("; ")
      : t("export.noReviewReasons"),
    String(reviewIssues.length),
    reviewIssues.length
      ? getExportPrimaryReviewActionLabel(reviewIssues[0].type, t)
      : t("export.noReviewAction"),
    getClassificationSourceDetail({
      source: result?.primary_source,
      source_name: result?.primary_source_name,
      report_name: result?.primary_report_name,
    }) || t("export.notRecorded"),
    result?.primary_report_count || "-",
    result?.retrieved_at || t("export.notRecorded"),
    result?.cache_hit ? t("export.cacheHit") : t("export.cacheNotRecorded"),
    references.length
      ? t("export.referenceCount", { count: references.length })
      : t("export.noReferences"),
    sourceConflict ? t("export.yes") : t("export.no"),
    missingChineseName ? t("export.yes") : t("export.no"),
    resolveMultipleGhsStatus(result, t),
    result?.customNote
      ? t("export.customClassification", { note: result.customNote })
      : t("export.defaultClassification"),
  ];
}

export function normalizeResultsForExport(results = []) {
  return results.map((result) => ({
    ...result,
    name_zh: resolveTrustedChineseName(result) || "",
  }));
}

export function buildCsvRows(results, t) {
  const displayLocale = i18n.language;
  const rows = [
    [
      t("export.cas"),
      t("export.nameEn"),
      t("export.nameZh"),
      t("export.ghs"),
      t("export.signalWord"),
      t("export.hazardStatements"),
      t("export.precautionaryStatements"),
      t("export.dataState"),
      t("export.printable"),
      t("export.reviewRequired"),
      t("export.reviewReasons"),
      t("export.reviewSignalCount"),
      t("export.primaryReviewAction"),
      t("export.primarySource"),
      t("export.reportCount"),
      t("export.retrievedAt"),
      t("export.cacheState"),
      t("export.referenceLinks"),
      t("export.sourceConflict"),
      t("export.missingChineseName"),
      t("export.multipleGhsStatus"),
      t("export.classificationSelection"),
    ],
  ];
  for (const r of results) {
    const ghsText =
      r.ghs_pictograms && r.ghs_pictograms.length
        ? r.ghs_pictograms
            .map((p) => `${p.code} (${getLocalizedPictogramName(p, displayLocale)})`)
            .join(", ")
        : t("export.none");
    const signal = getLocalizedSignalWord(r, displayLocale) || "-";
    const hazardText =
      r.hazard_statements && r.hazard_statements.length
        ? r.hazard_statements
            .map((s) => `${s.code}: ${getLocalizedStatementText(s, displayLocale)}`)
            .join("; ")
        : t("export.noHazard");
    const precautionText =
      r.precautionary_statements && r.precautionary_statements.length
        ? r.precautionary_statements
            .map((p) => `${p.code}: ${getLocalizedStatementText(p, displayLocale)}`)
            .join("; ")
        : t("export.noPrecautionary");
    rows.push([
      r.cas_number || "",
      r.name_en || "",
      r.name_zh || "",
      ghsText,
      signal,
      hazardText,
      precautionText,
      ...buildExportTrustCells(r, t),
    ]);
  }
  return rows;
}

export function buildExportPreview(results, options = {}) {
  const t = options.t || i18n.t.bind(i18n);
  const maxRows = Math.max(0, options.maxRows ?? 5);
  const normalizedResults = normalizeResultsForExport(results);
  const [headers, ...dataRows] = buildCsvRows(normalizedResults, t);

  return {
    headers,
    rows: dataRows.slice(0, maxRows).map((cells, index) => ({
      id: `${results[index]?.cas_number || "row"}-${index}`,
      cells,
    })),
    totalRows: dataRows.length,
    previewRows: Math.min(maxRows, dataRows.length),
    hiddenRows: Math.max(0, dataRows.length - maxRows),
    summary: summarizeExportResults(normalizedResults),
  };
}
