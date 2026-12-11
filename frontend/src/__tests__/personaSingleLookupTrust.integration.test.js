import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import axios from "axios";
import App from "@/App";

jest.mock("axios");

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
  Toaster: () => null,
}));

jest.mock("@/utils/printLabels", () => ({
  buildPrintPreviewDocument: jest.fn(() => ({
    html: "<html><body>preview</body></html>",
  })),
  printLabels: jest.fn(),
  resolveEffectiveChemicalForPrint: jest.fn((chemical) => chemical),
  getQRCodeUrl: jest.fn(() => "http://qr.test"),
}));

jest.mock("@/utils/sdsLinks", () => ({
  getPubChemSDSUrl: jest.fn(() => "http://sds.test"),
  getECHASearchUrl: jest.fn(() => "http://echa.test"),
  getPreferredQrTargetInfo: jest.fn((cid, cas) =>
    cid
      ? {
          label: "PubChem Safety & Hazards",
          url: "http://sds.test",
          linkType: "sds",
          source: "pubchem",
          isFallback: true,
        }
      : cas
        ? {
            label: "ECHA Substance Search",
            url: "http://echa.test",
            linkType: "regulatory",
            source: "echa",
            isFallback: true,
          }
        : null,
  ),
  getReferenceLinks: jest.fn((result) => {
    const links = [];
    if (result?.cid) {
      links.push({
        label: "PubChem Safety & Hazards",
        url: "http://sds.test",
        linkType: "sds",
        source: "pubchem",
      });
    }
    if (result?.cas_number) {
      links.push({
        label: "ECHA Substance Search",
        url: "http://echa.test",
        linkType: "regulatory",
        source: "echa",
      });
    }
    return links;
  }),
}));

jest.mock("@/components/GHSImage", () => (props) => (
  <span data-testid={`ghs-img-${props.code}`}>{props.code}</span>
));

jest.setTimeout(20000);

const singleLookupTrustResult = {
  cas_number: "84-65-1",
  cid: 6780,
  name_en: "Anthraquinone",
  name_zh: "",
  found: true,
  ghs_pictograms: [{ code: "GHS07", name_zh: "" }],
  hazard_statements: [
    {
      code: "H317",
      text: "May cause an allergic skin reaction.",
      text_en: "May cause an allergic skin reaction.",
      text_zh: "",
    },
  ],
  precautionary_statements: [],
  signal_word: "Warning",
  signal_word_zh: "",
  primary_source: "ECHA C&L Notifications Summary",
  primary_report_count: 236,
  retrieved_at: "2026-06-01T08:00:00Z",
  cache_hit: true,
  has_multiple_classifications: true,
  other_classifications: [
    {
      pictograms: [{ code: "GHS08", name_zh: "" }],
      hazard_statements: [
        {
          code: "H350",
          text: "May cause cancer.",
          text_en: "May cause cancer.",
          text_zh: "",
        },
      ],
      signal_word: "Danger",
      signal_word_zh: "",
      source: "PubChem LCSS alternate",
      report_count: 12,
    },
  ],
};

beforeEach(() => {
  window.localStorage.clear();
  jest.clearAllMocks();
});

async function runSingleSearch(result) {
  axios.get.mockImplementation(async (url) => {
    if (String(url).endsWith("/api/search-single")) {
      return { data: result };
    }
    return { data: { results: [] } };
  });
  axios.post.mockResolvedValue({ data: [] });

  await act(async () => {
    fireEvent.change(screen.getByTestId("single-cas-input"), {
      target: { value: result.cas_number },
    });
  });
  await act(async () => {
    fireEvent.click(screen.getByTestId("single-search-btn"));
  });

  await waitFor(() =>
    expect(screen.getByText("results.title")).toBeInTheDocument()
  );
}

describe("persona gate: general single lookup trust", () => {
  it("surfaces source confidence, missing Chinese-name curation, and authority boundaries", async () => {
    render(<App />);

    expect(await screen.findByTestId("empty-workbench-trust-slot")).toContainElement(
      screen.getByTestId("product-trust-panel-empty")
    );
    expect(screen.getByTestId("product-trust-panel-empty")).toHaveAttribute(
      "data-layout",
      "embedded"
    );

    await runSingleSearch(singleLookupTrustResult);

    expect(
      screen.getByTestId(`source-badge-echa-${singleLookupTrustResult.cas_number}`)
    ).toBeInTheDocument();
    expect(
      screen.getByTestId(`data-quality-link-missing-chinese-name-${singleLookupTrustResult.cas_number}`)
    ).toBeInTheDocument();
    expect(
      screen.getByTestId(`classification-state-${singleLookupTrustResult.cas_number}`)
    ).toBeInTheDocument();
    expect(
      screen.getByTestId(`other-classifications-toggle-${singleLookupTrustResult.cas_number}`)
    ).toBeInTheDocument();
    expect(screen.getByTestId("authoritative-source-note-results")).toBeInTheDocument();
    expect(screen.getByTestId("sds-btn-0")).toHaveAttribute("href", "http://sds.test");

    await act(async () => {
      fireEvent.click(screen.getByTestId("detail-btn-0"));
    });
    await waitFor(() =>
      expect(screen.getByTestId("detail-modal")).toBeInTheDocument()
    );

    expect(screen.getByTestId("detail-trust-strip")).toBeInTheDocument();
    expect(screen.getByTestId("detail-trust-source")).toHaveTextContent(
      "results.sourceEcha"
    );
    expect(screen.getByTestId("detail-trust-classification")).toHaveTextContent(
      "detail.trustReportCount"
    );
    expect(screen.getByTestId("detail-missing-chinese-name-note")).toBeInTheDocument();
    expect(screen.getByTestId("detail-report-missing-chinese-name-link")).toHaveAttribute(
      "href",
      expect.stringContaining("Issue+key%3A+missing-chinese-name")
    );
    expect(screen.getByTestId("detail-source-conflict-note")).toBeInTheDocument();
    expect(screen.getByTestId("detail-reference-verification-hint")).toBeInTheDocument();
    expect(screen.getByTestId("detail-reference-link-sds")).toHaveAttribute(
      "data-reference-url-scheme",
      "http"
    );
    expect(screen.getByTestId("detail-reference-link-regulatory")).toHaveAttribute(
      "data-reference-url-scheme",
      "http"
    );
    expect(screen.getByTestId("provenance-report-count")).toHaveTextContent(
      "detail.provenanceReportCount"
    );
    expect(screen.getByTestId("provenance-cache-badge")).toBeInTheDocument();
    expect(screen.getByTestId("authoritative-source-note-detail")).toBeInTheDocument();
  });

  it("keeps a single result on screen after picking a classification from the review prompt", async () => {
    render(<App />);
    await runSingleSearch(singleLookupTrustResult);

    await act(async () => {
      fireEvent.click(screen.getByTestId("results-multiple-ghs-review-primary"));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("detail-btn-0"));
    });
    const setAsMain = await screen.findByRole("button", { name: /compare\.setAsPrimary/ });
    await act(async () => {
      fireEvent.click(setAsMain);
    });

    expect(screen.getByTestId("result-row-0")).toBeInTheDocument();
  });

  it("asks again when a classification saved on an earlier visit no longer matches PubChem", async () => {
    const cas = singleLookupTrustResult.cas_number;
    // As an earlier release stored it, when PubChem still listed the
    // alternate as H351 (Warning) instead of today's H350 (Danger).
    window.localStorage.setItem(
      "ghs_custom_settings",
      JSON.stringify({
        [cas]: {
          selectedIndex: 1,
          note: "Supplier SDS 2025",
          classificationFingerprint:
            'ghs-classification.v1:{"source":"pubchem lcss alternate","pictograms":["GHS08"],"signalWord":"warning","hazardCodes":["H351"],"precautionCodes":[]}',
          updatedAt: "2026-05-01T08:00:00Z",
        },
      }),
    );
    const openPrintPanel = async () => {
      await act(async () => {
        fireEvent.click(screen.getByTestId("print-label-btn"));
      });
      await screen.findByTestId("label-modal-panel");
    };

    render(<App />);
    await runSingleSearch(singleLookupTrustResult);

    expect(screen.getByTestId(`stale-classification-${cas}`)).toBeInTheDocument();
    await openPrintPanel();
    expect(
      screen.getByTestId("print-stale-classification-warning"),
    ).toHaveTextContent(cas);
    expect(screen.getByTestId("print-multiple-ghs-warning")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "label.cancel" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`stale-classification-${cas}-confirm`));
    });
    expect(
      screen.queryByTestId(`stale-classification-${cas}`),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId(`classification-state-${cas}`)).toHaveTextContent(
      "results.classificationStateUserConfirmed",
    );

    await openPrintPanel();
    expect(
      screen.queryByTestId("print-stale-classification-warning"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("print-multiple-ghs-warning"),
    ).not.toBeInTheDocument();
  });

  it("does not carry the review prompt's filter into the next single search", async () => {
    render(<App />);
    await runSingleSearch(singleLookupTrustResult);

    await act(async () => {
      fireEvent.click(screen.getByTestId("results-multiple-ghs-review-primary"));
    });
    await runSingleSearch({
      ...singleLookupTrustResult,
      has_multiple_classifications: false,
      other_classifications: [],
    });

    expect(screen.getByTestId("result-row-0")).toBeInTheDocument();
  });

  async function runBatchSearch() {
    axios.post.mockResolvedValue({
      data: [
        singleLookupTrustResult,
        {
          ...singleLookupTrustResult,
          cas_number: "64-17-5",
          name_en: "Ethanol",
          signal_word: "Danger",
          has_multiple_classifications: false,
          other_classifications: [],
        },
      ],
    });
    axios.get.mockResolvedValue({ data: { results: [] } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-search-tab"));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId("batch-cas-input"), {
        target: { value: "84-65-1\n64-17-5" },
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-search-btn"));
    });
    await screen.findByTestId("results-filter-toolbar");
  }

  it("does not let a batch filter hide the next single search", async () => {
    render(<App />);
    await runBatchSearch();
    await act(async () => {
      fireEvent.click(screen.getByTestId("result-filter-danger"));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("single-search-tab"));
    });
    await runSingleSearch({
      ...singleLookupTrustResult,
      has_multiple_classifications: false,
      other_classifications: [],
    });

    expect(screen.queryByTestId("results-filter-toolbar")).not.toBeInTheDocument();
    expect(screen.getByTestId("result-row-0")).toBeInTheDocument();
  });

  it("still narrows a batch, and the toolbar clears it", async () => {
    render(<App />);
    await runBatchSearch();
    expect(screen.getAllByTestId(/^result-row-/)).toHaveLength(2);

    await act(async () => {
      fireEvent.click(screen.getByTestId("results-multiple-ghs-review-primary"));
    });
    expect(screen.getAllByTestId(/^result-row-/)).toHaveLength(1);

    await act(async () => {
      fireEvent.click(screen.getByTestId("active-review-reason-filter"));
    });
    expect(screen.getAllByTestId(/^result-row-/)).toHaveLength(2);
  });
});
