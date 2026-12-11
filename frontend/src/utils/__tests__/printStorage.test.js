import {
  PRINT_JOB_REQUERY_POLICY,
  PRINT_JOB_SNAPSHOT_KIND,
  buildPrintJobRecord,
  normalizePrintJob,
  rehydrateHistoricalPrintItems,
} from "@/utils/printStorage";
import {
  applySelectedGhsClassification,
  getGhsClassificationFingerprint,
} from "@/utils/selectedGhsClassification";
import { buildPreparedSolutionItem } from "@/utils/preparedSolution";

const historicalChemical = {
  cas_number: "64-17-5",
  cid: 702,
  name_en: "Ethanol",
  name_zh: "乙醇",
  found: true,
  signal_word: "Danger",
  primary_source: "PubChem snapshot",
  retrieved_at: "2026-07-15T01:02:03Z",
  ghs_pictograms: [{ code: "GHS02" }],
  hazard_statements: [{ code: "H225", text_en: "Historical wording" }],
  precautionary_statements: [{ code: "P210", text_en: "Historical precaution" }],
};

const buildRecord = () =>
  buildPrintJobRecord({
    items: [historicalChemical],
    labelConfig: { stockPreset: "a4-primary" },
    customLabelFields: {},
    labelQuantities: { "64-17-5": 1 },
    labProfile: {
      organization: "Materials Lab",
      phone: "02-1234",
      address: "Taipei",
    },
  });

describe("printStorage record size", () => {
  it("keeps every chemical of the job and the codes, not the wording, of its statements", () => {
    const record = buildPrintJobRecord({
      items: Array.from({ length: 100 }, (_, index) => ({
        ...historicalChemical,
        cas_number: `10000-${index}-0`,
      })),
      labelConfig: {},
      customLabelFields: {},
      labelQuantities: { "10000-99-0": 3 },
      labProfile: {},
    });

    expect(record.items).toHaveLength(100);
    expect(record.totalChemicals).toBe(100);
    expect(record.totalLabels).toBe(102);
    expect(record.items[99].hazard_statements).toEqual([{ code: "H225" }]);
    expect(record.items[99].precautionary_statements).toEqual([
      { code: "P210" },
    ]);
    const reloaded = normalizePrintJob(JSON.parse(JSON.stringify(record)));
    expect(reloaded).toEqual(record);
    expect(reloaded).not.toHaveProperty("mayBeIncomplete");
  });

  it("marks an older record that may have lost chemicals to the 12-item limit", () => {
    const olderRecord = (count) => ({
      ...buildRecord(),
      schemaVersion: 2,
      items: Array.from({ length: count }, (_, index) => ({
        ...historicalChemical,
        cas_number: `10000-${index}-0`,
      })),
    });

    expect(normalizePrintJob(olderRecord(11))).not.toHaveProperty(
      "mayBeIncomplete",
    );
    const marked = normalizePrintJob(olderRecord(12));
    expect(marked.mayBeIncomplete).toBe(true);
    // The mark outlives the rewrite of the stored list in the new format.
    expect(normalizePrintJob(marked).mayBeIncomplete).toBe(true);
  });
});

describe("printStorage historical print jobs", () => {
  it("marks snapshots as historical and preserves retrieval/source/fingerprint provenance", () => {
    const record = buildRecord();

    expect(record).toMatchObject({
      snapshotKind: PRINT_JOB_SNAPSHOT_KIND,
      requeryPolicy: PRINT_JOB_REQUERY_POLICY,
    });
    expect(record.items[0]).toMatchObject({
      retrieved_at: "2026-07-15T01:02:03Z",
      primary_source: "PubChem snapshot",
      classification_fingerprint: getGhsClassificationFingerprint({
        pictograms: historicalChemical.ghs_pictograms,
        hazard_statements: historicalChemical.hazard_statements,
        precautionary_statements: historicalChemical.precautionary_statements,
        signal_word: historicalChemical.signal_word,
        source: historicalChemical.primary_source,
      }),
    });
  });

  it("keeps which report was printed without changing the fingerprint", () => {
    const chosen = {
      ...historicalChemical,
      primary_source: "",
      primary_source_name: "NITE-CMC",
      primary_report_name: "Ethanol - FY2019 (Revised classification)",
      primary_report_count: "",
    };
    const record = buildPrintJobRecord({
      items: [chosen],
      labelConfig: { stockPreset: "a4-primary" },
      customLabelFields: {},
      labelQuantities: { "64-17-5": 1 },
      labProfile: {},
    });

    expect(record.items[0]).toMatchObject({
      primary_source_name: "NITE-CMC",
      primary_report_name: "Ethanol - FY2019 (Revised classification)",
      classification_fingerprint: getGhsClassificationFingerprint({
        pictograms: chosen.ghs_pictograms,
        hazard_statements: chosen.hazard_statements,
        precautionary_statements: chosen.precautionary_statements,
        signal_word: chosen.signal_word,
        source: "",
      }),
    });
  });

  it("rehydrates from current lookup data instead of returning stored hazard snapshots", () => {
    const record = buildRecord();
    const current = {
      ...historicalChemical,
      primary_source: "PubChem live",
      retrieved_at: "2026-07-16T01:02:03Z",
      hazard_statements: [{ code: "H225", text_en: "Current wording" }],
    };
    const currentFingerprint = getGhsClassificationFingerprint({
      pictograms: current.ghs_pictograms,
      hazard_statements: current.hazard_statements,
      precautionary_statements: current.precautionary_statements,
      signal_word: current.signal_word,
      source: current.primary_source,
    });
    record.items[0].classification_fingerprint = currentFingerprint;

    const refreshed = rehydrateHistoricalPrintItems(record, [current]);

    expect(refreshed.issues).toEqual([]);
    expect(refreshed.items[0].hazard_statements[0].text_en).toBe(
      "Current wording",
    );
    expect(refreshed.items[0].hazard_statements[0].text_en).not.toBe(
      "Historical wording",
    );
    expect(refreshed.items[0].print_history_selection).toEqual({
      selectedIndex: 0,
      classificationFingerprint: currentFingerprint,
      note: "",
      confirmed: false,
    });
  });

  it("fails closed when the snapshotted classification no longer exists", () => {
    const record = buildRecord();
    const changed = {
      ...historicalChemical,
      primary_source: "Different source",
      ghs_pictograms: [{ code: "GHS07" }],
      hazard_statements: [{ code: "H302", text_en: "Changed" }],
    };

    const refreshed = rehydrateHistoricalPrintItems(record, [changed]);

    expect(refreshed.items).toEqual([]);
    expect(refreshed.issues).toEqual([
      expect.objectContaining({
        type: "historical-classification-changed",
        cas: "64-17-5",
      }),
    ]);
  });
});

describe("printStorage classification confirmed for a print job", () => {
  const alternate = {
    pictograms: [{ code: "GHS08" }],
    hazard_statements: [{ code: "H351" }],
    precautionary_statements: [],
    signal_word: "Warning",
    source: "Supplier report",
  };
  const current = { ...historicalChemical, other_classifications: [alternate] };
  const alternateFingerprint = getGhsClassificationFingerprint(alternate);
  const printWith = (setting) =>
    buildPrintJobRecord({
      items: [
        applySelectedGhsClassification(
          current,
          setting ? { "64-17-5": setting } : {},
        ),
      ],
    });
  const reloadedSelection = (record) =>
    rehydrateHistoricalPrintItems(
      normalizePrintJob(JSON.parse(JSON.stringify(record))),
      [current],
    ).items[0].print_history_selection;

  it("keeps a confirmed choice apart from a default that was only printed", () => {
    const confirmed = printWith({
      selectedIndex: 1,
      classificationFingerprint: alternateFingerprint,
      note: "Supplier SDS",
    });

    expect(reloadedSelection(confirmed)).toEqual({
      selectedIndex: 1,
      classificationFingerprint: alternateFingerprint,
      note: "Supplier SDS",
      confirmed: true,
    });
    expect(reloadedSelection(printWith(null)).confirmed).toBe(false);
  });

  it("takes a record from before the field as unconfirmed unless it has a note", () => {
    const withoutField = (record) => {
      const copy = JSON.parse(JSON.stringify(record));
      delete copy.items[0].classification_confirmed;
      return copy;
    };
    const choice = {
      selectedIndex: 1,
      classificationFingerprint: alternateFingerprint,
    };

    expect(
      reloadedSelection(withoutField(printWith({ ...choice, note: "" })))
        .confirmed,
    ).toBe(false);
    expect(
      reloadedSelection(
        withoutField(printWith({ ...choice, note: "Supplier SDS" })),
      ).confirmed,
    ).toBe(true);
  });

  it("returns the full fresh result, so the saved choice still applies after the reprint", () => {
    const [item] = rehydrateHistoricalPrintItems(
      printWith({
        selectedIndex: 1,
        classificationFingerprint: alternateFingerprint,
      }),
      [current],
    ).items;

    expect(item).toMatchObject(current);
    expect(item).not.toHaveProperty("selected_classification_index");
  });
});

describe("printStorage prepared solutions with a non-water solvent", () => {
  const parent = {
    cas_number: "64-17-5",
    name_en: "Ethanol",
    found: true,
    signal_word: "Danger",
    primary_source: "PubChem",
    ghs_pictograms: [{ code: "GHS02" }],
    hazard_statements: [{ code: "H225" }],
    precautionary_statements: [{ code: "P210" }],
    other_classifications: [],
  };
  const methanol = {
    cas_number: "67-56-1",
    name_en: "Methanol",
    found: true,
    signal_word: "Danger",
    ghs_pictograms: [{ code: "GHS02" }, { code: "GHS06" }, { code: "GHS08" }],
    hazard_statements: [{ code: "H225" }, { code: "H301" }, { code: "H370" }],
    precautionary_statements: [{ code: "P210" }],
  };
  const prepared = buildPreparedSolutionItem(
    parent,
    { concentration: "10 mM", solvent: "Methanol" },
    { solventResult: methanol },
  );
  const record = buildPrintJobRecord({
    items: [prepared],
    labelConfig: { stockPreset: "a4-primary" },
    customLabelFields: {},
    labelQuantities: { "64-17-5": 1 },
    labProfile: {},
  });

  it("stores the parent's classification identity and the solvent CAS, not solvent hazard data", () => {
    const [snapshot] = record.items;
    expect(snapshot.classification_fingerprint).toBe(
      getGhsClassificationFingerprint({
        pictograms: parent.ghs_pictograms,
        hazard_statements: parent.hazard_statements,
        precautionary_statements: parent.precautionary_statements,
        signal_word: parent.signal_word,
        source: parent.primary_source,
      }),
    );
    expect(snapshot.preparedSolution.solventCas).toBe("67-56-1");
    expect(snapshot.preparedSolution).not.toHaveProperty("solventHazards");
  });

  it("re-merges a freshly looked-up solvent on reprint", () => {
    const refreshed = rehydrateHistoricalPrintItems(record, [parent, methanol]);
    expect(refreshed.issues).toEqual([]);
    const [item] = refreshed.items;
    expect(item.ghs_pictograms.map((p) => p.code)).toEqual([
      "GHS02",
      "GHS06",
      "GHS08",
    ]);
    expect(item.preparedSolution.solventHazards.status).toBe("included");
  });

  it("reprints the alternate classification of that job with the solvent merged", () => {
    const alternate = {
      pictograms: [{ code: "GHS07" }],
      hazard_statements: [{ code: "H319" }],
      precautionary_statements: [],
      signal_word: "Warning",
      source: "Supplier report",
    };
    const current = { ...parent, other_classifications: [alternate] };
    const printed = applySelectedGhsClassification(
      buildPreparedSolutionItem(
        current,
        { concentration: "10 mM", solvent: "Methanol" },
        { solventResult: methanol },
      ),
      {
        "64-17-5": {
          selectedIndex: 1,
          classificationFingerprint: getGhsClassificationFingerprint(alternate),
        },
      },
    );

    const refreshed = rehydrateHistoricalPrintItems(
      buildPrintJobRecord({ items: [printed] }),
      [current, methanol],
    );

    expect(refreshed.issues).toEqual([]);
    const reprinted = applySelectedGhsClassification(refreshed.items[0], {});
    expect(reprinted.hazard_statements).toEqual(printed.hazard_statements);
    expect(reprinted.hazard_statements.map(({ code }) => code)).toEqual([
      "H319",
      "H225",
      "H301",
      "H370",
    ]);
    expect(reprinted.ghs_pictograms).toEqual(printed.ghs_pictograms);
  });

  it("falls back to 'not included' when the solvent cannot be looked up again", () => {
    const refreshed = rehydrateHistoricalPrintItems(record, [parent]);
    expect(refreshed.issues).toEqual([]);
    const [item] = refreshed.items;
    expect(item.ghs_pictograms.map((p) => p.code)).toEqual(["GHS02"]);
    expect(item.preparedSolution.solventHazards).toEqual({
      status: "not_included",
      solvent: "Methanol",
    });
  });
});
