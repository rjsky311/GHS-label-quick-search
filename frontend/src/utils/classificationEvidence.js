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

// Publishers PubChem names in a GHS report's Reference.SourceName. Whole
// words only: "United States EPA" is not NITE. A report without a publisher
// falls back to its source text, where the ECHA summary names ECHA.
const SOURCE_PUBLISHERS = Object.freeze([
  { key: "echa", labelKey: "results.sourceEcha", pattern: /\becha\b/i },
  { key: "nite", labelKey: "results.sourceNite", pattern: /\bnite\b/i },
  { key: "eu-clp", labelKey: "results.sourceEuClp", pattern: /\b1272\/2008\b/ },
  { key: "hcis", labelKey: "results.sourceHcis", pattern: /\bhcis\b/i },
  { key: "hsdb", labelKey: "results.sourceHsdb", pattern: /\bhsdb\b/i },
  { key: "pubchem", labelKey: "results.sourcePubChem", pattern: /\bpubchem\b/i },
]);

/**
 * Who published a classification: a known publisher's label key, or the
 * publisher's own name as PubChem gives it. Empty when nothing is recorded.
 */
export function getClassificationPublisher(classification = {}) {
  const sourceText = cleanText(classification?.source);
  const sourceName = cleanText(classification?.source_name);
  const basis = sourceName || sourceText;
  if (!basis) return { key: "unknown", labelKey: null, name: "" };
  const known = SOURCE_PUBLISHERS.find((publisher) =>
    publisher.pattern.test(basis),
  );
  if (known) {
    return { key: known.key, labelKey: known.labelKey, name: sourceName };
  }
  return { key: "other", labelKey: null, name: basis };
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
