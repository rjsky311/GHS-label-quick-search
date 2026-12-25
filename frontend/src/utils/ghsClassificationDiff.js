// Describes how one GHS classification differs from another, so a user
// choosing between several published classifications can see what actually
// changes (H-codes, pictograms, signal word) instead of only a signal word.

const normalizeCode = (item) =>
  String(item?.code || item || "")
    .trim()
    .toUpperCase();

const uniqueCodes = (items = []) => [
  ...new Set(
    (Array.isArray(items) ? items : []).map(normalizeCode).filter(Boolean),
  ),
];

const compareCodes = (a, b) =>
  a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

const missingFrom = (codes, otherCodes) => {
  const other = new Set(otherCodes);
  return codes.filter((code) => !other.has(code)).sort(compareCodes);
};

const normalizeSignalWord = (value) =>
  String(value || "")
    .trim()
    .toLowerCase();

export function diffGhsClassification(reference = {}, candidate = {}) {
  const referenceHazards = uniqueCodes(reference?.hazard_statements);
  const candidateHazards = uniqueCodes(candidate?.hazard_statements);
  const referencePictograms = uniqueCodes(reference?.pictograms);
  const candidatePictograms = uniqueCodes(candidate?.pictograms);

  const addedHazardCodes = missingFrom(candidateHazards, referenceHazards);
  const removedHazardCodes = missingFrom(referenceHazards, candidateHazards);

  return {
    addedHazardCodes,
    removedHazardCodes,
    sameHazardCodes:
      addedHazardCodes.length === 0 && removedHazardCodes.length === 0,
    addedPictograms: missingFrom(candidatePictograms, referencePictograms),
    removedPictograms: missingFrom(referencePictograms, candidatePictograms),
    signalWordChanged:
      normalizeSignalWord(reference?.signal_word) !==
      normalizeSignalWord(candidate?.signal_word),
  };
}

// Hover text for a list of H-codes, using the statement text that came with
// the classification itself (Chinese when asked for and available).
export function describeHazardCodes(codes = [], classifications = [], locale) {
  const preferChinese = String(locale || "").toLowerCase().startsWith("zh");
  const textByCode = new Map();
  classifications.forEach((classification) => {
    (classification?.hazard_statements || []).forEach((statement) => {
      const code = normalizeCode(statement);
      if (!code || textByCode.has(code)) return;
      const text = preferChinese
        ? statement?.text_zh || statement?.text_en
        : statement?.text_en || statement?.text_zh;
      if (text) textByCode.set(code, String(text).trim());
    });
  });
  return codes
    .map((code) => {
      const text = textByCode.get(code);
      if (!text || text === code) return code;
      // PubChem English text already starts with its code.
      return text.toUpperCase().startsWith(code) ? text : `${code} ${text}`;
    })
    .join("\n");
}
