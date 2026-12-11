import { resolveSelectedGhsClassification } from "@/utils/selectedGhsClassification";

const withoutPrintHistorySelection = (chemical) => {
  const rest = { ...chemical };
  delete rest.print_history_selection;
  return rest;
};

/** End a reprint: the items go back to the choices saved for them. */
export function dropPrintHistorySelections(chemicals) {
  return chemicals.some((chemical) => chemical.print_history_selection)
    ? chemicals.map(withoutPrintHistorySelection)
    : chemicals;
}

/** A reprint's classification beside what the results would print now. */
function compareWithCurrentChoice(chemical, customGHSSettings) {
  const reprinted = resolveSelectedGhsClassification(
    chemical,
    customGHSSettings,
  );
  const current = resolveSelectedGhsClassification(
    withoutPrintHistorySelection(chemical),
    customGHSSettings,
  );
  const saved = customGHSSettings?.[chemical.cas_number];
  const isSame =
    reprinted.classificationFingerprint === current.classificationFingerprint;

  return {
    reprinted,
    current,
    hasSavedChoice:
      saved?.selectedIndex != null || Boolean(saved?.classificationFingerprint),
    // Not when the saved choice was lost and the default only stands in.
    isSavedChoice: isSame && current.isCustom,
    isSame,
  };
}

/**
 * Whether the user confirmed the classification a reprint uses: for that job,
 * or since then as the saved choice for the chemical.
 */
export function isReprintClassificationConfirmed(
  chemical,
  customGHSSettings = {},
) {
  const { reprinted, current, isSavedChoice } = compareWithCurrentChoice(
    chemical,
    customGHSSettings,
  );
  return (
    reprinted.isConfirmed ||
    (isSavedChoice && current.isConfirmed && !current.staleSelection)
  );
}

/**
 * Reprinted chemicals whose classification is not the saved choice, or, when
 * nothing is saved, not the primary one suggested now.
 */
export function getReprintClassificationDifferences(
  chemicals = [],
  customGHSSettings = {},
) {
  const savedChoice = [];
  const suggestion = [];
  chemicals
    .filter((chemical) => chemical.print_history_selection)
    .forEach((chemical) => {
      const { hasSavedChoice, isSavedChoice, isSame } =
        compareWithCurrentChoice(chemical, customGHSSettings);
      if (hasSavedChoice) {
        if (!isSavedChoice) savedChoice.push(chemical);
      } else if (!isSame) {
        suggestion.push(chemical);
      }
    });
  return { savedChoice, suggestion };
}
