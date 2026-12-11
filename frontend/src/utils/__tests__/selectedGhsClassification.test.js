import {
  applySelectedGhsClassification,
  getGhsClassificationFingerprint,
  listGhsClassifications,
  resolveSelectedGhsClassification,
} from "@/utils/selectedGhsClassification";

const chemical = {
  cas_number: "64-17-5",
  ghs_pictograms: [{ code: "GHS02" }],
  hazard_statements: [{ code: "H225" }],
  precautionary_statements: [{ code: "P210" }],
  signal_word: "Danger",
  signal_word_zh: "危險",
  primary_source: "Primary PubChem",
  primary_report_count: "12",
  other_classifications: [
    {
      pictograms: [{ code: "GHS07" }],
      hazard_statements: [{ code: "H302" }],
      precautionary_statements: [{ code: "P264" }],
      signal_word: "Warning",
      signal_word_zh: "警告",
      source: "Alternate SDS",
      report_count: "3",
    },
  ],
};

describe("selectedGhsClassification", () => {
  it("uses primary classification when there is no valid custom index", () => {
    const selected = resolveSelectedGhsClassification(chemical, {
      "64-17-5": { selectedIndex: 99, note: "out of range" },
    });

    expect(selected).toMatchObject({
      pictograms: [{ code: "GHS02" }],
      signal_word: "Danger",
      source: "Primary PubChem",
      report_count: "12",
      isCustom: false,
      customIndex: 0,
    });
  });

  it("applies a selected alternate classification to print chemicals", () => {
    const effective = applySelectedGhsClassification(chemical, {
      "64-17-5": { selectedIndex: 1, note: "Use alternate" },
    });

    expect(effective).toMatchObject({
      ghs_pictograms: [{ code: "GHS07" }],
      hazard_statements: [{ code: "H302" }],
      precautionary_statements: [{ code: "P264" }],
      signal_word: "Warning",
      signal_word_zh: "警告",
      primary_source: "Alternate SDS",
      primary_report_count: "3",
      selected_classification_index: 1,
      customNote: "Use alternate",
    });
  });

  it("keeps the chosen report's own provenance instead of the default's", () => {
    const withNite = {
      ...chemical,
      primary_source_name: "European Chemicals Agency (ECHA)",
      primary_report_name: "Ethanol (EC: 200-578-6)",
      other_classifications: [
        {
          ...chemical.other_classifications[0],
          source: null,
          report_count: null,
          source_name: "NITE-CMC",
          report_name: "Ethanol - FY2019 (Revised classification)",
        },
      ],
    };

    expect(listGhsClassifications(withNite)[0]).toMatchObject({
      source_name: "European Chemicals Agency (ECHA)",
      report_name: "Ethanol (EC: 200-578-6)",
    });
    expect(
      applySelectedGhsClassification(withNite, {
        "64-17-5": { selectedIndex: 1 },
      }),
    ).toMatchObject({
      primary_source: null,
      primary_report_count: null,
      primary_source_name: "NITE-CMC",
      primary_report_name: "Ethanol - FY2019 (Revised classification)",
    });
  });

  it("uses a stable classification fingerprint when reports reorder", () => {
    const classifications = listGhsClassifications(chemical);
    const alternateFingerprint = getGhsClassificationFingerprint(
      classifications[1],
    );
    const reorderedPrimary = {
      pictograms: [{ code: "GHS08" }],
      hazard_statements: [{ code: "H373" }],
      precautionary_statements: [{ code: "P260" }],
      signal_word: "Warning",
      signal_word_zh: "警告",
      source: "Third reordered report",
      report_count: "1",
    };
    const reorderedChemical = {
      ...chemical,
      ghs_pictograms: reorderedPrimary.pictograms,
      hazard_statements: reorderedPrimary.hazard_statements,
      precautionary_statements: reorderedPrimary.precautionary_statements,
      signal_word: reorderedPrimary.signal_word,
      signal_word_zh: reorderedPrimary.signal_word_zh,
      primary_source: reorderedPrimary.source,
      primary_report_count: reorderedPrimary.report_count,
      other_classifications: [
        {
          ...classifications[1],
        },
        {
          ...classifications[0],
        },
      ],
    };

    const selected = resolveSelectedGhsClassification(reorderedChemical, {
      "64-17-5": {
        // The stale UI index points at the original primary report (index 2
        // after reorder); the fingerprint target is now at the nonzero index 1.
        selectedIndex: 2,
        classificationFingerprint: alternateFingerprint,
        note: "Use alternate",
      },
    });

    expect(selected).toMatchObject({
      signal_word: "Warning",
      source: "Alternate SDS",
      report_count: "3",
      isCustom: true,
      customIndex: 1,
    });
  });

  describe("saved choices when PubChem updates its data", () => {
    const echaSummary = (reports, notifications) =>
      `Aggregated GHS information provided per ${reports} reports by companies from ${notifications} notifications to the ECHA C&L Inventory. Each notification may be associated with multiple companies.`;
    const withAlternate = (overrides = {}) => ({
      ...chemical,
      primary_source: echaSummary(8784, 97),
      other_classifications: [
        {
          ...chemical.other_classifications[0],
          source: echaSummary(54, 6),
          report_count: "54",
          ...overrides,
        },
      ],
    });
    const savedFor = (classification, extra = {}) => ({
      "64-17-5": {
        selectedIndex: 1,
        classificationFingerprint:
          getGhsClassificationFingerprint(classification),
        note: "Matches the supplier SDS",
        ...extra,
      },
    });

    it("keeps the fingerprint format that earlier releases stored", () => {
      // Literal value: choices and print history in people's browsers, and a
      // rolled-back release, all read this exact format.
      expect(
        getGhsClassificationFingerprint(
          withAlternate().other_classifications[0],
        ),
      ).toBe(
        'ghs-classification.v1:{"source":"aggregated ghs information provided per 54 reports by companies from 6 notifications to the echa c&l inventory. each notification may be associated with multiple companies.","pictograms":["GHS07"],"signalWord":"warning","hazardCodes":["H302"],"precautionCodes":["P264"]}',
      );
    });

    it.each([
      ["the counts change", echaSummary(61, 7)],
      [
        "the sentence changes with the count",
        "The GHS information provided by 1 company from 1 notification to the ECHA C&L Inventory.",
      ],
    ])("still applies a choice saved before %s", (_label, source) => {
      const saved = savedFor(withAlternate().other_classifications[0]);

      expect(
        resolveSelectedGhsClassification(
          withAlternate({ source, report_count: "61" }),
          saved,
        ),
      ).toMatchObject({
        signal_word: "Warning",
        hazard_statements: [{ code: "H302" }],
        report_count: "61",
        isCustom: true,
        customIndex: 1,
        staleSelection: false,
        note: "Matches the supplier SDS",
      });
    });

    it("prefers the report whose fingerprint matches exactly", () => {
      const chosen = {
        ...chemical.other_classifications[0],
        source: echaSummary(54, 6),
        report_count: "54",
      };
      const sameContent = {
        ...chosen,
        source: echaSummary(300, 12),
        report_count: "300",
      };

      expect(
        resolveSelectedGhsClassification(
          { ...chemical, other_classifications: [sameContent, chosen] },
          savedFor(chosen),
        ),
      ).toMatchObject({ customIndex: 2, report_count: "54" });
    });

    it.each([
      ["hazard codes", { hazard_statements: [{ code: "H301" }] }],
      ["precaution codes", { precautionary_statements: [{ code: "P270" }] }],
      ["signal word", { signal_word: "Danger" }],
      ["pictograms", { pictograms: [{ code: "GHS06" }] }],
      ["publisher", { source: "Alternate SDS" }],
    ])("marks the choice stale when the %s changed", (_label, overrides) => {
      const changed = withAlternate(overrides);
      const saved = savedFor(withAlternate().other_classifications[0]);

      expect(resolveSelectedGhsClassification(changed, saved)).toMatchObject({
        signal_word: "Danger",
        hazard_statements: [{ code: "H225" }],
        isCustom: false,
        customIndex: 0,
        staleSelection: true,
        note: undefined,
        staleNote: "Matches the supplier SDS",
      });
      // Printing and export keep using the default, not the lost choice.
      expect(applySelectedGhsClassification(changed, saved)).toBe(changed);
    });

    it("only ignores the summary text for ECHA reports", () => {
      const saved = savedFor({
        ...chemical.other_classifications[0],
        source: "Regulation (EC) No 1272/2008",
      });

      expect(
        resolveSelectedGhsClassification(
          withAlternate({ source: "Regulation (EC) No 1272/2009" }),
          saved,
        ),
      ).toMatchObject({ isCustom: false, staleSelection: true });
    });

    it("marks a saved index that no longer exists as stale", () => {
      expect(
        resolveSelectedGhsClassification(chemical, {
          "64-17-5": { selectedIndex: 99, note: "out of range" },
        }),
      ).toMatchObject({
        isCustom: false,
        staleSelection: true,
        staleNote: "out of range",
      });
    });

    it.each([
      ["ghs-classification.v1:{broken"],
      ["ghs-classification.v1:null"],
      ["ghs-classification.v0:{}"],
    ])("treats the unreadable fingerprint %s as stale", (fingerprint) => {
      expect(
        resolveSelectedGhsClassification(chemical, {
          "64-17-5": { selectedIndex: 1, classificationFingerprint: fingerprint },
        }),
      ).toMatchObject({ isCustom: false, staleSelection: true });
    });

    it("asks again when an earlier release saved only the position", () => {
      // The result row's "set as primary" kept no fingerprint. The list is
      // ranked by report count, so another report may sit there by now.
      expect(
        resolveSelectedGhsClassification(chemical, {
          "64-17-5": { selectedIndex: 1, note: "Supplier SDS" },
        }),
      ).toMatchObject({
        signal_word: "Warning",
        isCustom: true,
        customIndex: 1,
        staleSelection: true,
        note: "Supplier SDS",
        staleNote: "Supplier SDS",
      });
    });

    it("has nothing to confirm when the chemical has no GHS data", () => {
      expect(
        resolveSelectedGhsClassification(
          { cas_number: "64-17-5", found: true, other_classifications: [] },
          savedFor(withAlternate().other_classifications[0]),
        ),
      ).toMatchObject({ isCustom: false, staleSelection: false });
    });

    it("does not judge a favorite's older copy against PubChem", () => {
      const saved = savedFor(listGhsClassifications(withAlternate())[0], {
        selectedIndex: 0,
      });
      // Favorites keep neither the source nor the precaution codes.
      const favorite = {
        ...withAlternate(),
        primary_source: undefined,
        precautionary_statements: undefined,
        added_at: "2026-05-01T08:00:00Z",
      };

      expect(resolveSelectedGhsClassification(favorite, saved)).toMatchObject({
        isCustom: false,
        staleSelection: false,
      });
      expect(
        resolveSelectedGhsClassification(withAlternate(), saved),
      ).toMatchObject({ isCustom: true, customIndex: 0 });
    });

    it("is not stale when nothing was saved", () => {
      expect(resolveSelectedGhsClassification(chemical, {})).toMatchObject({
        isCustom: false,
        staleSelection: false,
      });
    });
  });
});
