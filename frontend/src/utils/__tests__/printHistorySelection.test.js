import {
  dropPrintHistorySelections,
  getReprintClassificationDifferences,
  isReprintClassificationConfirmed,
} from "@/utils/printHistorySelection";
import {
  applySelectedGhsClassification,
  getGhsClassificationFingerprint,
  listGhsClassifications,
} from "@/utils/selectedGhsClassification";

const CAS = "84-65-1";
const chemical = {
  cas_number: CAS,
  found: true,
  ghs_pictograms: [{ code: "GHS07" }],
  hazard_statements: [{ code: "H317" }],
  precautionary_statements: [],
  signal_word: "Warning",
  primary_source: "Suggested report",
  other_classifications: [
    {
      pictograms: [{ code: "GHS08" }],
      hazard_statements: [{ code: "H350" }],
      precautionary_statements: [],
      signal_word: "Danger",
      source: "Supplier report",
    },
  ],
};
const fingerprints = listGhsClassifications(chemical).map(
  getGhsClassificationFingerprint,
);
const reprintOf = (index, selection = {}) => ({
  ...chemical,
  print_history_selection: {
    selectedIndex: index,
    classificationFingerprint: fingerprints[index],
    note: "",
    confirmed: false,
    ...selection,
  },
});
const savedChoice = (index) => ({
  [CAS]: {
    selectedIndex: index,
    note: "Saved since",
    classificationFingerprint: fingerprints[index],
  },
});
const lostChoice = {
  [CAS]: {
    selectedIndex: 1,
    note: "Saved since",
    classificationFingerprint: fingerprints[1].replace("H350", "H351"),
  },
};

describe("a reprint's classification", () => {
  it("wins over the saved choice, note included, until the reprint ends", () => {
    const reprint = reprintOf(0, { note: "Note of that job" });

    expect(applySelectedGhsClassification(reprint, savedChoice(1))).toMatchObject({
      hazard_statements: [{ code: "H317" }],
      customNote: "Note of that job",
      selected_classification_confirmed: false,
    });

    const [ended] = dropPrintHistorySelections([reprint]);
    expect(ended).toEqual(chemical);
    expect(applySelectedGhsClassification(ended, savedChoice(1))).toMatchObject({
      hazard_statements: [{ code: "H350" }],
      customNote: "Saved since",
      selected_classification_confirmed: true,
    });
  });

  it("prints the same when an already resolved item is resolved again", () => {
    const once = applySelectedGhsClassification(reprintOf(1), savedChoice(0));

    expect(applySelectedGhsClassification(once, {})).toMatchObject({
      hazard_statements: [{ code: "H350" }],
      signal_word: "Danger",
    });
  });

  it("leaves a selection without reprints untouched", () => {
    const items = [chemical];
    expect(dropPrintHistorySelections(items)).toBe(items);
  });

  it.each([
    ["nobody confirmed it", reprintOf(0), {}, false],
    ["it was confirmed for that job", reprintOf(0, { confirmed: true }), {}, true],
    ["it has been saved as the choice since", reprintOf(0), savedChoice(0), true],
    ["another one has been saved since", reprintOf(0), savedChoice(1), false],
    ["the saved choice was lost", reprintOf(0), lostChoice, false],
  ])("knows whether it is confirmed when %s", (_case, item, settings, expected) => {
    expect(isReprintClassificationConfirmed(item, settings)).toBe(expected);
  });

  it.each([
    ["the suggested one, nothing saved", reprintOf(0), {}, null],
    ["not the suggested one, nothing saved", reprintOf(1), {}, "suggestion"],
    ["the saved choice", reprintOf(1), savedChoice(1), null],
    ["not the saved choice", reprintOf(0), savedChoice(1), "savedChoice"],
    // The default only stands in for the lost choice; it is not the choice.
    ["the default while the saved choice was lost", reprintOf(0), lostChoice, "savedChoice"],
    ["an ordinary selection", chemical, savedChoice(1), null],
  ])("says when it differs: %s", (_case, item, settings, group) => {
    const differences = getReprintClassificationDifferences([item], settings);

    expect(differences).toEqual({
      savedChoice: group === "savedChoice" ? [item] : [],
      suggestion: group === "suggestion" ? [item] : [],
    });
  });
});
