import {
  describeHazardCodes,
  diffGhsClassification,
} from "@/utils/ghsClassificationDiff";

// Dichloromethane (75-09-2) from PubChem, 2026-12-11: the primary ECHA
// summary is "Warning"; alternate 2 is "Danger" with the same pictograms.
const dcmPrimary = {
  pictograms: [{ code: "GHS07" }, { code: "GHS08" }],
  hazard_statements: ["H302", "H315", "H319", "H336", "H341", "H351", "H373"].map(
    (code) => ({ code }),
  ),
  signal_word: "Warning",
};
const dcmAlternate2 = {
  pictograms: [{ code: "GHS07" }, { code: "GHS08" }],
  hazard_statements: [
    "H315",
    "H319",
    "H332",
    "H336",
    "H350",
    "H361",
    "H370",
    "H372",
    "H402",
    "H412",
  ].map((code) => ({ code })),
  signal_word: "Danger",
};

describe("diffGhsClassification", () => {
  it("lists the H-codes an alternate adds and drops when pictograms match", () => {
    const diff = diffGhsClassification(dcmPrimary, dcmAlternate2);

    expect(diff.addedHazardCodes).toEqual([
      "H332",
      "H350",
      "H361",
      "H370",
      "H372",
      "H402",
      "H412",
    ]);
    expect(diff.removedHazardCodes).toEqual(["H302", "H341", "H351", "H373"]);
    expect(diff.sameHazardCodes).toBe(false);
    expect(diff.addedPictograms).toEqual([]);
    expect(diff.removedPictograms).toEqual([]);
    expect(diff.signalWordChanged).toBe(true);
  });

  it("reports identical hazard codes and normalizes code spelling", () => {
    const diff = diffGhsClassification(
      { hazard_statements: [{ code: "h225" }, { code: "H319" }], signal_word: "Danger" },
      { hazard_statements: [{ code: "H319 " }, { code: "H225" }], signal_word: "danger" },
    );

    expect(diff.sameHazardCodes).toBe(true);
    expect(diff.signalWordChanged).toBe(false);
  });

  it("tracks pictogram differences and tolerates missing fields", () => {
    const diff = diffGhsClassification(
      { pictograms: [{ code: "GHS02" }, { code: "GHS07" }] },
      { pictograms: [{ code: "GHS07" }, { code: "GHS08" }] },
    );

    expect(diff.addedPictograms).toEqual(["GHS08"]);
    expect(diff.removedPictograms).toEqual(["GHS02"]);
    expect(diffGhsClassification(undefined, undefined).sameHazardCodes).toBe(true);
  });
});

describe("describeHazardCodes", () => {
  const classification = {
    hazard_statements: [
      { code: "H350", text_en: "H350 (12%): May cause cancer", text_zh: "可能致癌" },
      { code: "H402", text_en: "", text_zh: "" },
    ],
  };

  it("uses Chinese statement text for a Chinese locale", () => {
    expect(describeHazardCodes(["H350", "H402"], [classification], "zh-TW")).toBe(
      "H350 可能致癌\nH402",
    );
  });

  it("does not repeat the code that PubChem English text already starts with", () => {
    expect(describeHazardCodes(["H350"], [classification], "en")).toBe(
      "H350 (12%): May cause cancer",
    );
  });
});
