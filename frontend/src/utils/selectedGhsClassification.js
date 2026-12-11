import { hasGhsData } from "@/utils/ghsAvailability";

export function listGhsClassifications(chemical = {}) {
  return [
    {
      pictograms: chemical.ghs_pictograms || [],
      hazard_statements: chemical.hazard_statements || [],
      precautionary_statements: chemical.precautionary_statements || [],
      signal_word: chemical.signal_word,
      signal_word_zh: chemical.signal_word_zh,
      source: chemical.primary_source,
      report_count: chemical.primary_report_count,
      source_name: chemical.primary_source_name,
      report_name: chemical.primary_report_name,
      ...(chemical.primary_solvent_base_fingerprint
        ? { solvent_base_fingerprint: chemical.primary_solvent_base_fingerprint }
        : {}),
    },
    ...(Array.isArray(chemical.other_classifications)
      ? chemical.other_classifications
      : []),
  ];
}

const normalizeFingerprintText = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const normalizeFingerprintCodes = (items = []) =>
  [
    ...new Set(
      (Array.isArray(items) ? items : [])
        .map((item) => String(item?.code || item || "").trim().toUpperCase())
        .filter(Boolean),
    ),
  ].sort();

const FINGERPRINT_PREFIX = "ghs-classification.v1:";

export function getGhsClassificationFingerprint(classification = {}) {
  // A classification that a prepared solution merged with its solvent's
  // hazards keeps the identity of the parent classification it came from,
  // so a saved classification choice for the parent CAS still matches it.
  if (
    typeof classification.solvent_base_fingerprint === "string" &&
    classification.solvent_base_fingerprint
  ) {
    return classification.solvent_base_fingerprint;
  }
  return `${FINGERPRINT_PREFIX}${JSON.stringify({
    source: normalizeFingerprintText(classification.source),
    pictograms: normalizeFingerprintCodes(classification.pictograms),
    signalWord: normalizeFingerprintText(classification.signal_word),
    hazardCodes: normalizeFingerprintCodes(classification.hazard_statements),
    precautionCodes: normalizeFingerprintCodes(
      classification.precautionary_statements,
    ),
  })}`;
}

/**
 * What a stored fingerprint says about the label: every code it holds, and
 * its source text. An ECHA report's source is PubChem's notification summary,
 * whose counts and wording change with every ECHA update while the
 * classification itself does not, so any ECHA summary counts as "echa".
 */
const getFingerprintIdentity = (fingerprint) => {
  if (!fingerprint.startsWith(FINGERPRINT_PREFIX)) return "";
  try {
    const { source, ...labelContent } = JSON.parse(
      fingerprint.slice(FINGERPRINT_PREFIX.length),
    );
    return JSON.stringify({
      source: /\becha\b/.test(source) ? "echa" : source,
      ...labelContent,
    });
  } catch {
    return "";
  }
};

/**
 * Find the classification a saved fingerprint stands for. An exact match
 * wins; otherwise the same codes and the same kind of source. The stored format
 * stays as it is, so choices and print history saved by earlier releases
 * still match, and an earlier release can still read new ones.
 */
const findClassificationIndex = (classifications, savedFingerprint) => {
  const fingerprints = classifications.map(getGhsClassificationFingerprint);
  const exactIndex = fingerprints.indexOf(savedFingerprint);
  if (exactIndex >= 0) return exactIndex;

  const savedIdentity = getFingerprintIdentity(savedFingerprint);
  if (!savedIdentity) return -1;
  return fingerprints.findIndex(
    (fingerprint) => getFingerprintIdentity(fingerprint) === savedIdentity,
  );
};

/**
 * The classification to show and print. `staleSelection` is true when the
 * user saved a choice that cannot be matched to a current classification;
 * callers must ask again instead of treating what is shown as confirmed.
 * What is shown then is the default, or, with `isCustom`, whatever now sits
 * at the saved position: the result row used to save nothing else.
 * `staleNote` is the note saved with that choice.
 */
export function resolveSelectedGhsClassification(
  chemical,
  customGHSSettings = {},
) {
  if (!chemical) return null;

  const classifications = listGhsClassifications(chemical);
  // A reprint carries the classification of the job it was loaded from. It
  // counts for that print only, so it wins here and is never saved.
  const setting =
    chemical.print_history_selection ||
    customGHSSettings?.[chemical.cas_number];
  const requestedFingerprint =
    typeof setting?.classificationFingerprint === "string"
      ? setting.classificationFingerprint.trim()
      : "";
  const fingerprintIndex = requestedFingerprint
    ? findClassificationIndex(classifications, requestedFingerprint)
    : -1;
  const requestedIndex = Number(setting?.selectedIndex);
  const hasRequestedIndex =
    !requestedFingerprint &&
    setting?.selectedIndex != null &&
    Number.isInteger(requestedIndex) &&
    requestedIndex >= 0 &&
    requestedIndex < classifications.length;
  const hasFingerprintMatch = fingerprintIndex >= 0;
  const selectedIndex = hasFingerprintMatch
    ? fingerprintIndex
    : hasRequestedIndex
      ? requestedIndex
      : 0;
  const selected = classifications[selectedIndex] || classifications[0] || {};
  // Not judged: a favorite, which is an older, partial copy of a lookup
  // (`added_at`), and a chemical with no GHS data, which cannot be printed.
  const staleSelection =
    Boolean(requestedFingerprint || setting?.selectedIndex != null) &&
    !hasFingerprintMatch &&
    !chemical.added_at &&
    hasGhsData(selected);

  return {
    pictograms: selected.pictograms || [],
    hazard_statements: selected.hazard_statements || [],
    precautionary_statements: selected.precautionary_statements || [],
    signal_word: selected.signal_word,
    signal_word_zh: selected.signal_word_zh,
    source: selected.source,
    report_count: selected.report_count,
    source_name: selected.source_name,
    report_name: selected.report_name,
    isCustom: Boolean(hasFingerprintMatch || hasRequestedIndex),
    customIndex: selectedIndex,
    isConfirmed:
      Boolean(hasFingerprintMatch || hasRequestedIndex) &&
      setting.confirmed !== false,
    classificationFingerprint: getGhsClassificationFingerprint(selected),
    note:
      hasFingerprintMatch || hasRequestedIndex ? setting.note : undefined,
    staleSelection,
    staleNote: staleSelection ? setting.note : undefined,
  };
}

export function applySelectedGhsClassification(
  chemical,
  customGHSSettings = {},
) {
  const selected = resolveSelectedGhsClassification(chemical, customGHSSettings);
  if (!selected?.isCustom) return chemical;

  return {
    ...chemical,
    ghs_pictograms: selected.pictograms,
    hazard_statements: selected.hazard_statements,
    precautionary_statements: selected.precautionary_statements,
    signal_word: selected.signal_word,
    signal_word_zh: selected.signal_word_zh,
    // The chosen report's own provenance. Falling back to the default
    // report's would credit ECHA's count to, say, a NITE classification.
    primary_source: selected.source ?? null,
    primary_report_count: selected.report_count ?? null,
    primary_source_name: selected.source_name ?? null,
    primary_report_name: selected.report_name ?? null,
    selected_classification_index: selected.customIndex,
    selected_classification_fingerprint: selected.classificationFingerprint,
    // A choice that has to be confirmed again (`staleSelection`) is applied
    // but does not count as confirmed.
    selected_classification_confirmed:
      selected.isConfirmed && !selected.staleSelection,
    ...(chemical.primary_solvent_base_fingerprint
      ? { primary_solvent_base_fingerprint: selected.classificationFingerprint }
      : {}),
    customNote: selected.note,
  };
}
