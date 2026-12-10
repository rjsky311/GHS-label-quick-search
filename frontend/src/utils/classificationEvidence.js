const SOURCE_CATEGORY = Object.freeze({
  ECHA: "echa",
  PUBCHEM: "pubchem",
  MANUAL: "manual",
  OTHER: "other",
  UNKNOWN: "unknown",
});

export function parseReportCount(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;

  const match = String(value).replace(/,/g, "").match(/\d+/);
  if (!match) return null;

  const parsed = Number.parseInt(match[0], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function classifySource(source) {
  const normalized = String(source || "").trim().toLowerCase();
  if (!normalized) return SOURCE_CATEGORY.UNKNOWN;
  if (normalized.includes("echa")) return SOURCE_CATEGORY.ECHA;
  if (normalized.includes("pubchem")) return SOURCE_CATEGORY.PUBCHEM;
  if (normalized.includes("manual")) return SOURCE_CATEGORY.MANUAL;
  return SOURCE_CATEGORY.OTHER;
}

const cleanText = (value) => (typeof value === "string" ? value.trim() : "");

// Publishers PubChem names in a GHS report's Reference.SourceName. The ECHA
// report's own `source` is its C&L notification summary, which names ECHA.
const SOURCE_PUBLISHERS = Object.freeze([
  { key: "echa", labelKey: "results.sourceEcha", marker: "echa" },
  { key: "nite", labelKey: "results.sourceNite", marker: "nite" },
  { key: "eu-clp", labelKey: "results.sourceEuClp", marker: "1272/2008" },
  { key: "hcis", labelKey: "results.sourceHcis", marker: "hcis" },
  { key: "hsdb", labelKey: "results.sourceHsdb", marker: "hsdb" },
  { key: "pubchem", labelKey: "results.sourcePubChem", marker: "pubchem" },
]);

/**
 * Who published a classification: a known publisher's label key, or the
 * publisher's own name as PubChem gives it. Empty when nothing is recorded.
 */
export function getClassificationPublisher(classification = {}) {
  const sourceText = cleanText(classification?.source);
  const sourceName = cleanText(classification?.source_name);
  const haystack = `${sourceText} ${sourceName}`.toLowerCase();
  const known = SOURCE_PUBLISHERS.find((publisher) =>
    haystack.includes(publisher.marker),
  );
  if (known) {
    return { key: known.key, labelKey: known.labelKey, name: sourceName };
  }
  if (sourceName || sourceText) {
    return { key: "other", labelKey: null, name: sourceName || sourceText };
  }
  return { key: "unknown", labelKey: null, name: "" };
}

export function getClassificationPublisherLabel(classification, t) {
  const publisher = getClassificationPublisher(classification);
  return publisher.labelKey ? t(publisher.labelKey) : publisher.name;
}

/** What the report calls the substance, e.g. "Dichloromethane - FY2019 (Revised classification)". */
export function getClassificationReportName(classification = {}) {
  return cleanText(classification?.report_name);
}

/** Full provenance for detail views: the source text (or publisher), then the report name. */
export function getClassificationSourceDetail(classification = {}) {
  const sourceText =
    cleanText(classification?.source) || cleanText(classification?.source_name);
  const reportName = getClassificationReportName(classification);
  return [sourceText, reportName].filter(Boolean).join(" — ");
}

export function buildClassificationEvidenceSummary(classification = {}) {
  const pictogramCount = (classification.pictograms || []).filter(
    (pictogram) => pictogram?.code,
  ).length;
  const hazardCount = (classification.hazard_statements || []).filter(
    (statement) => statement?.code,
  ).length;
  const precautionCount = (
    classification.precautionary_statements || []
  ).filter((statement) => statement?.code).length;
  const reportCount = parseReportCount(classification.report_count);
  const sourceCategory = classifySource(
    classification.source || classification.source_name,
  );
  const publisher = getClassificationPublisher(classification);

  return {
    source: classification.source || "",
    sourceCategory,
    publisherKey: publisher.key,
    publisherLabelKey: publisher.labelKey,
    publisherName: publisher.name,
    reportName: getClassificationReportName(classification),
    isEchaSource: sourceCategory === SOURCE_CATEGORY.ECHA,
    reportCount,
    pictogramCount,
    hazardCount,
    precautionCount,
    coverageCount: pictogramCount + hazardCount + precautionCount,
  };
}

export { SOURCE_CATEGORY };
