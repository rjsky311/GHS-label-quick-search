import {
  buildDataCorrectionContext,
  buildDataCorrectionUrl,
} from "@/constants/supportLinks";
import {
  DATA_QUALITY_DISPLAY_LABELS,
  DATA_QUALITY_ISSUE_TYPES,
  DATA_QUALITY_REVIEW_ISSUE_ORDER,
} from "@/constants/dataQualityIssueLabels";
import {
  hasGhsData,
  hasRenderableGhsPictograms,
} from "@/utils/ghsAvailability";
import { resolveEnglishName, resolveTrustedChineseName } from "@/utils/ghsText";

export {
  DATA_QUALITY_DISPLAY_LABELS,
  DATA_QUALITY_ISSUE_TYPES,
  DATA_QUALITY_REVIEW_ISSUE_ORDER,
};

const REVIEW_ISSUE_ORDER_INDEX = new Map(
  DATA_QUALITY_REVIEW_ISSUE_ORDER.map((type, index) => [type, index]),
);

export function getDataQualityIssueDisplayLabel(issueType, t) {
  const normalizedType = String(issueType || "other-data-quality").trim();
  const labelConfig =
    DATA_QUALITY_DISPLAY_LABELS[normalizedType] ||
    DATA_QUALITY_DISPLAY_LABELS["other-data-quality"];

  if (typeof t !== "function") {
    return labelConfig.defaultValue;
  }

  return t(labelConfig.key, { defaultValue: labelConfig.defaultValue });
}

export function sortDataQualityIssuesForReview(issues = []) {
  const normalizedIssues = Array.isArray(issues) ? issues : [];
  return [...normalizedIssues].sort((a, b) => {
    const orderA = REVIEW_ISSUE_ORDER_INDEX.has(a?.type)
      ? REVIEW_ISSUE_ORDER_INDEX.get(a.type)
      : Number.MAX_SAFE_INTEGER;
    const orderB = REVIEW_ISSUE_ORDER_INDEX.has(b?.type)
      ? REVIEW_ISSUE_ORDER_INDEX.get(b.type)
      : Number.MAX_SAFE_INTEGER;
    return orderA - orderB;
  });
}

const getCorrectionUrl = (result, issueType) =>
  buildDataCorrectionUrl({
    casNumber: result?.cas_number,
    nameEn: resolveEnglishName(result),
    nameZh: resolveTrustedChineseName(result),
    issueType,
  });

const getCorrectionContext = (result, issueType) =>
  buildDataCorrectionContext({
    casNumber: result?.cas_number,
    nameEn: resolveEnglishName(result),
    nameZh: resolveTrustedChineseName(result),
    issueType,
    queryText: result?.query || result?.cas_number,
  });

export function getDataQualityIssues(result = {}, effectiveClassification = null) {
  if (!result?.found) {
    if (result?.upstream_error) {
      return [
        {
          type: DATA_QUALITY_ISSUE_TYPES.UPSTREAM_ERROR,
          severity: "blocking",
        },
      ];
    }

    return [
      {
        type: DATA_QUALITY_ISSUE_TYPES.UNRESOLVED_SEARCH,
        severity: "curation",
        correctionUrl: getCorrectionUrl(
          result,
          DATA_QUALITY_ISSUE_TYPES.UNRESOLVED_SEARCH,
        ),
        correctionContext: getCorrectionContext(
          result,
          DATA_QUALITY_ISSUE_TYPES.UNRESOLVED_SEARCH,
        ),
      },
    ];
  }

  const effective = effectiveClassification || {
    pictograms: result.ghs_pictograms || [],
    hazard_statements: result.hazard_statements || [],
    precautionary_statements: result.precautionary_statements || [],
    signal_word: result.signal_word,
  };
  const issues = [];

  if (result.upstream_error) {
    issues.push({
      type: DATA_QUALITY_ISSUE_TYPES.UPSTREAM_ERROR,
      severity: "blocking",
    });
  }

  if (!hasGhsData(effective)) {
    issues.push({
      type: DATA_QUALITY_ISSUE_TYPES.NO_GHS_DATA,
      severity: "review",
      correctionUrl: getCorrectionUrl(result, DATA_QUALITY_ISSUE_TYPES.NO_GHS_DATA),
      correctionContext: getCorrectionContext(
        result,
        DATA_QUALITY_ISSUE_TYPES.NO_GHS_DATA,
      ),
    });
  } else if (!hasRenderableGhsPictograms(effective)) {
    issues.push({
      type: DATA_QUALITY_ISSUE_TYPES.GHS_TEXT_NO_PICTOGRAMS,
      severity: "review",
      correctionUrl: getCorrectionUrl(
        result,
        DATA_QUALITY_ISSUE_TYPES.GHS_TEXT_NO_PICTOGRAMS,
      ),
      correctionContext: getCorrectionContext(
        result,
        DATA_QUALITY_ISSUE_TYPES.GHS_TEXT_NO_PICTOGRAMS,
      ),
    });
  }

  if (result.source_conflict || result.source_conflicts?.length > 0) {
    issues.push({
      type: DATA_QUALITY_ISSUE_TYPES.SOURCE_CONFLICT,
      severity: "review",
      correctionUrl: getCorrectionUrl(result, DATA_QUALITY_ISSUE_TYPES.SOURCE_CONFLICT),
      correctionContext: getCorrectionContext(
        result,
        DATA_QUALITY_ISSUE_TYPES.SOURCE_CONFLICT,
      ),
    });
  }

  if (effectiveClassification?.staleSelection) {
    issues.push({
      type: DATA_QUALITY_ISSUE_TYPES.STALE_CLASSIFICATION_CHOICE,
      severity: "review",
    });
  }

  const hasMultipleClassifications =
    result.has_multiple_classifications || result.other_classifications?.length > 0;
  const hasManualClassificationSelection =
    effectiveClassification?.isCustom ||
    result.selected_classification_index != null ||
    Boolean(result.customNote);
  if (hasMultipleClassifications && !hasManualClassificationSelection) {
    issues.push({
      type: DATA_QUALITY_ISSUE_TYPES.MULTIPLE_CLASSIFICATIONS,
      severity: "review",
    });
  }

  if (resolveEnglishName(result) && !resolveTrustedChineseName(result)) {
    issues.push({
      type: DATA_QUALITY_ISSUE_TYPES.MISSING_CHINESE_NAME,
      severity: "curation",
      correctionUrl: getCorrectionUrl(
        result,
        DATA_QUALITY_ISSUE_TYPES.MISSING_CHINESE_NAME,
      ),
      correctionContext: getCorrectionContext(
        result,
        DATA_QUALITY_ISSUE_TYPES.MISSING_CHINESE_NAME,
      ),
    });
  }

  return issues;
}

export function findDataQualityIssue(result, effectiveClassification, type) {
  return getDataQualityIssues(result, effectiveClassification).find(
    (issue) => issue.type === type,
  );
}
