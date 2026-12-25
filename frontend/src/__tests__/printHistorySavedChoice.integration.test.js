import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import axios from "axios";
import App from "@/App";
import { printLabels } from "@/utils/printLabels";
import { buildPrintJobRecord } from "@/utils/printStorage";
import {
  applySelectedGhsClassification,
  getGhsClassificationFingerprint,
} from "@/utils/selectedGhsClassification";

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
}));

jest.mock("@/components/GHSImage", () => (props) => (
  <span data-testid={`ghs-img-${props.code}`}>{props.code}</span>
));

jest.setTimeout(20000);

const CAS = "84-65-1";
const SETTINGS_KEY = "ghs_custom_settings";
const RECENT_PRINTS_KEY = "ghs_recent_print_jobs";

const suggested = {
  pictograms: [{ code: "GHS07" }],
  hazard_statements: [{ code: "H317", text_en: "Skin allergy." }],
  precautionary_statements: [],
  signal_word: "Warning",
  source: "ECHA C&L Notifications Summary",
  report_count: 236,
};
const alternate = {
  pictograms: [{ code: "GHS08" }],
  hazard_statements: [{ code: "H350", text_en: "May cause cancer." }],
  precautionary_statements: [],
  signal_word: "Danger",
  source: "Supplier LCSS",
  report_count: 12,
};

const buildLookup = ([primary, ...others]) => ({
  cas_number: CAS,
  cid: 6780,
  name_en: "Anthraquinone",
  name_zh: "蒽醌",
  found: true,
  ghs_pictograms: primary.pictograms,
  hazard_statements: primary.hazard_statements,
  precautionary_statements: primary.precautionary_statements,
  signal_word: primary.signal_word,
  primary_source: primary.source,
  primary_report_count: primary.report_count,
  has_multiple_classifications: others.length > 0,
  other_classifications: others,
});
const lookup = buildLookup([suggested, alternate]);

const choiceOf = (classification, selectedIndex, note = "") => ({
  [CAS]: {
    selectedIndex,
    note,
    classificationFingerprint: getGhsClassificationFingerprint(classification),
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
});

const buildJob = (settings = {}, printedLookup = lookup) =>
  buildPrintJobRecord({
    items: [applySelectedGhsClassification(printedLookup, settings)],
    labelConfig: { labelPurpose: "quickId", template: "icon", stockPreset: "small-strip" },
    customLabelFields: {},
    labelQuantities: { [CAS]: 1 },
    labProfile: { organization: "Lab A", phone: "02-1234", address: "Taipei" },
  });

const store = (key, value) =>
  window.localStorage.setItem(key, JSON.stringify(value));
const storedSettings = () => window.localStorage.getItem(SETTINGS_KEY);
const printedCodes = () =>
  printLabels.mock.calls.at(-1)[0][0].hazard_statements.map(({ code }) => code);

const click = async (element) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

async function openPrintPanelFromResults(result = lookup) {
  axios.get.mockImplementation(async (url) =>
    String(url).endsWith("/api/search-single")
      ? { data: result }
      : { data: { results: [] } },
  );
  axios.post.mockResolvedValue({ data: [result] });

  render(<App />);
  await act(async () => {
    fireEvent.change(screen.getByTestId("single-cas-input"), {
      target: { value: CAS },
    });
  });
  await click(screen.getByTestId("single-search-btn"));
  await screen.findByTestId("print-label-btn");
  await reopenPrintPanel();
}

async function reopenPrintPanel() {
  await click(screen.getByTestId("print-label-btn"));
  await screen.findByTestId("label-modal-panel");
}

async function loadRecentPrint() {
  const lookups = axios.post.mock.calls.length;
  await click(screen.getByText("Refresh & load"));
  await waitFor(() => expect(axios.post.mock.calls.length).toBe(lookups + 1));
}

const closePrintPanel = () =>
  click(screen.getByRole("button", { name: "label.cancel" }));

const print = async () => {
  await click(screen.getByTestId("print-label-action"));
  await waitFor(() => expect(printLabels).toHaveBeenCalled());
};

beforeEach(() => {
  window.localStorage.clear();
  jest.clearAllMocks();
  store("ghs_lab_profile", {
    organization: "Lab A",
    phone: "02-1234",
    address: "Taipei",
  });
});

describe("loading a print-history entry", () => {
  it("prints that job's classification without rewriting the choice saved since", async () => {
    store(SETTINGS_KEY, choiceOf(alternate, 1, "Only for this supplier SDS"));
    store(RECENT_PRINTS_KEY, [buildJob()]);
    const before = storedSettings();

    await openPrintPanelFromResults();
    await loadRecentPrint();

    expect(storedSettings()).toBe(before);
    // Nobody confirmed the default that job was printed with.
    expect(screen.getByTestId("print-multiple-ghs-warning")).toBeInTheDocument();
    expect(
      screen.getByTestId("reprint-classification-saved-choice"),
    ).toHaveTextContent(CAS);
    await print();
    expect(printedCodes()).toEqual(["H317"]);

    await closePrintPanel();
    expect(storedSettings()).toBe(before);
    expect(screen.getByText("Only for this supplier SDS")).toBeInTheDocument();

    // The job's classification ends with the job.
    await reopenPrintPanel();
    expect(
      screen.queryByTestId("reprint-classification-warning"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("print-multiple-ghs-warning"),
    ).not.toBeInTheDocument();
    await print();
    expect(printedCodes()).toEqual(["H350"]);
  });

  it("does not turn a default nobody confirmed into a confirmed choice", async () => {
    store(RECENT_PRINTS_KEY, [buildJob()]);

    await openPrintPanelFromResults();
    await loadRecentPrint();

    expect(storedSettings()).toBeNull();
    expect(screen.getByTestId("print-multiple-ghs-warning")).toHaveTextContent(
      "does not show that you confirmed this version",
    );
    expect(
      screen.queryByTestId("reprint-classification-warning"),
    ).not.toBeInTheDocument();

    await closePrintPanel();
    expect(storedSettings()).toBeNull();
    expect(screen.getByTestId(`classification-state-${CAS}`)).toHaveTextContent(
      "results.classificationStateSystemSuggested",
    );
  });

  it("records the reprint of an unconfirmed default as still unconfirmed", async () => {
    store(RECENT_PRINTS_KEY, [buildJob()]);

    await openPrintPanelFromResults();
    await loadRecentPrint();
    await print();
    const { onPrintHandoff } = printLabels.mock.calls.at(-1)[6];
    await act(async () => onPrintHandoff());

    const [latest] = JSON.parse(window.localStorage.getItem(RECENT_PRINTS_KEY));
    expect(latest.items[0]).toMatchObject({
      hazard_statements: [expect.objectContaining({ code: "H317" })],
      classification_confirmed: false,
    });
  });

  it("does not ask again about a classification confirmed for that job", async () => {
    store(RECENT_PRINTS_KEY, [
      buildJob(choiceOf(alternate, 1, "Supplier SDS 2025")),
    ]);

    await openPrintPanelFromResults();
    await loadRecentPrint();

    expect(
      screen.queryByTestId("print-multiple-ghs-warning"),
    ).not.toBeInTheDocument();
    // The choice is no longer saved, so the results would print the default.
    expect(
      screen.getByTestId("reprint-classification-suggestion"),
    ).toHaveTextContent(CAS);
    await print();
    expect(printedCodes()).toEqual(["H350"]);
    expect(printLabels.mock.calls.at(-1)[0][0].customNote).toBe(
      "Supplier SDS 2025",
    );
    expect(storedSettings()).toBeNull();
  });

  it("stays quiet when the saved choice is the classification being reprinted", async () => {
    store(SETTINGS_KEY, choiceOf(suggested, 0));
    store(RECENT_PRINTS_KEY, [buildJob()]);
    const before = storedSettings();

    await openPrintPanelFromResults();
    await loadRecentPrint();

    expect(
      screen.queryByTestId("print-multiple-ghs-warning"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("reprint-classification-warning"),
    ).not.toBeInTheDocument();
    expect(storedSettings()).toBe(before);
  });

  it("ignores a lookup that answers after the print panel was closed", async () => {
    store(RECENT_PRINTS_KEY, [buildJob()]);
    await openPrintPanelFromResults();
    let answer;
    axios.post.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    await loadRecentPrint();
    await closePrintPanel();
    await act(async () => answer({ data: [lookup] }));

    expect(screen.queryByTestId("label-modal-panel")).not.toBeInTheDocument();
    await reopenPrintPanel();
    expect(screen.getByTestId("print-multiple-ghs-warning")).toHaveTextContent(
      "system-suggested primary classification",
    );
  });

  it("describes the reprinted classification in the selected list", async () => {
    const result = buildLookup([{ ...suggested, pictograms: [] }, alternate]);
    store(RECENT_PRINTS_KEY, [buildJob(choiceOf(alternate, 1), result)]);

    await openPrintPanelFromResults(result);
    const list = () => screen.getByTestId("selected-labels-controls");
    expect(list()).not.toHaveTextContent("label.pictogramCount");
    await loadRecentPrint();
    expect(list()).toHaveTextContent("label.pictogramCount");
  });

  it("still blocks a job whose classification PubChem no longer lists", async () => {
    store(SETTINGS_KEY, choiceOf(alternate, 1, "Only for this supplier SDS"));
    store(RECENT_PRINTS_KEY, [
      buildJob({}, buildLookup([{ ...suggested, signal_word: "Danger" }])),
    ]);
    const before = storedSettings();

    await openPrintPanelFromResults();
    await loadRecentPrint();
    await print();

    expect(printedCodes()).toEqual(["H350"]);
    expect(storedSettings()).toBe(before);
  });
});
