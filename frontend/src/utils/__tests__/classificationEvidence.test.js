import {
  SOURCE_CATEGORY,
  buildClassificationEvidenceSummary,
  classifySource,
  getClassificationPublisher,
  getClassificationSourceDetail,
  parseReportCount,
} from "../classificationEvidence";

describe("classificationEvidence", () => {
  it("parses report counts from numbers and PubChem strings", () => {
    expect(parseReportCount(42)).toBe(42);
    expect(parseReportCount("1,236 notifications")).toBe(1236);
    expect(parseReportCount("not recorded")).toBeNull();
    expect(parseReportCount(null)).toBeNull();
  });

  it("classifies common source families", () => {
    expect(classifySource("ECHA C&L Notifications Summary")).toBe(
      SOURCE_CATEGORY.ECHA,
    );
    expect(classifySource("PubChem Laboratory Chemical Safety Summary")).toBe(
      SOURCE_CATEGORY.PUBCHEM,
    );
    expect(classifySource("manual dictionary entry")).toBe(
      SOURCE_CATEGORY.MANUAL,
    );
    expect(classifySource("Vendor SDS")).toBe(SOURCE_CATEGORY.OTHER);
    expect(classifySource("")).toBe(SOURCE_CATEGORY.UNKNOWN);
  });

  it("builds compact evidence metrics from a classification", () => {
    expect(
      buildClassificationEvidenceSummary({
        source: "ECHA C&L Notifications Summary",
        report_count: "236",
        pictograms: [{ code: "GHS05" }, { code: "GHS07" }],
        hazard_statements: [{ code: "H314" }, { code: "H335" }],
        precautionary_statements: [{ code: "P280" }],
      }),
    ).toEqual({
      source: "ECHA C&L Notifications Summary",
      sourceCategory: SOURCE_CATEGORY.ECHA,
      publisherKey: "echa",
      publisherLabelKey: "results.sourceEcha",
      publisherName: "",
      reportName: "",
      isEchaSource: true,
      reportCount: 236,
      pictogramCount: 2,
      hazardCount: 2,
      precautionCount: 1,
      coverageCount: 5,
    });
  });

  it("names the publisher PubChem gives for each report", () => {
    const publisherOf = (source_name, source = null) =>
      getClassificationPublisher({ source, source_name }).key;

    // The five SourceName values behind GHS reports in the 2026-12 dictionary audit.
    expect(publisherOf("European Chemicals Agency (ECHA)")).toBe("echa");
    expect(publisherOf("NITE-CMC")).toBe("nite");
    expect(
      publisherOf(
        "Regulation (EC) No 1272/2008 of the European Parliament and of the Council",
      ),
    ).toBe("eu-clp");
    expect(
      publisherOf(
        "Hazardous Chemical Information System (HCIS), Safe Work Australia",
      ),
    ).toBe("hcis");
    expect(publisherOf("Hazardous Substances Data Bank (HSDB)")).toBe("hsdb");
    // The ECHA report's own source is its notification summary.
    expect(
      publisherOf(
        null,
        "Aggregated GHS information provided per 3121 reports by companies from 9 notifications to the ECHA C&L Inventory.",
      ),
    ).toBe("echa");
    expect(
      getClassificationPublisher({ source_name: "New Zealand EPA" }),
    ).toEqual({ key: "other", labelKey: null, name: "New Zealand EPA" });
    // Whole words only (review finding): "United" is not NITE.
    expect(
      publisherOf("United States Environmental Protection Agency"),
    ).toBe("other");
    expect(publisherOf("PubChem")).toBe("pubchem");
    expect(getClassificationPublisher({})).toEqual({
      key: "unknown",
      labelKey: null,
      name: "",
    });
  });

  it("counts a named publisher as a source and keeps the report name", () => {
    const summary = buildClassificationEvidenceSummary({
      source: null,
      source_name: "NITE-CMC",
      report_name: "Dichloromethane - FY2019 (Revised classification)",
    });

    expect(summary.sourceCategory).toBe(SOURCE_CATEGORY.OTHER);
    expect(summary.publisherLabelKey).toBe("results.sourceNite");
    expect(summary.reportName).toBe(
      "Dichloromethane - FY2019 (Revised classification)",
    );
    expect(
      getClassificationSourceDetail({
        source_name: "NITE-CMC",
        report_name: "Dichloromethane - FY2019 (Revised classification)",
      }),
    ).toBe("NITE-CMC — Dichloromethane - FY2019 (Revised classification)");
  });
});
