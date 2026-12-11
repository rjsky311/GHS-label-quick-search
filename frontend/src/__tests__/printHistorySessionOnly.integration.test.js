import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import axios from "axios";
import { toast } from "sonner";
import App from "@/App";
import { buildPreparedSolutionItem } from "@/utils/preparedSolution";
import { printLabels } from "@/utils/printLabels";
import { buildPrintJobRecord } from "@/utils/printStorage";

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
const PROFILE_KEY = "ghs_lab_profile";
const FIELDS_KEY = "ghs_custom_label_fields";
const RECENT_PRINTS_KEY = "ghs_recent_print_jobs";

const savedProfile = {
  organization: "Lab A",
  phone: "02-1234",
  address: "Taipei",
};
const jobProfile = {
  organization: "Lab B",
  phone: "03-5678",
  address: "Hsinchu",
};
const savedFields = { labName: "", date: "2026-12-10", batchNumber: "NOW-1" };
const jobFields = { labName: "", date: "2026-04-18", batchNumber: "OLD-7" };

const buildLookup = (cas = CAS, name = "Anthraquinone") => ({
  cas_number: cas,
  cid: 6780,
  name_en: name,
  name_zh: "",
  found: true,
  ghs_pictograms: [{ code: "GHS07" }],
  hazard_statements: [{ code: "H317", text_en: "Skin allergy." }],
  precautionary_statements: [],
  signal_word: "Warning",
  primary_source: "ECHA C&L Notifications Summary",
  primary_report_count: 236,
  has_multiple_classifications: false,
  other_classifications: [],
});
const lookup = buildLookup();

const buildJob = (overrides = {}) =>
  buildPrintJobRecord({
    items: [lookup],
    labelConfig: { labelPurpose: "quickId", template: "icon", stockPreset: "small-strip" },
    customLabelFields: jobFields,
    labelQuantities: { [CAS]: 1 },
    labProfile: jobProfile,
    ...overrides,
  });

const store = (key, value) =>
  window.localStorage.setItem(key, JSON.stringify(value));
const stored = (key) => JSON.parse(window.localStorage.getItem(key));
const lastPrint = () => {
  const [items, , , fields, quantities, profile, callbacks] =
    printLabels.mock.calls.at(-1);
  return { items, fields, quantities, profile, callbacks };
};

const click = async (element) => {
  await act(async () => {
    fireEvent.click(element);
  });
};
const type = async (testId, value) => {
  await act(async () => {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
  });
};

async function openPrintPanelFromResults() {
  axios.get.mockImplementation(async (url) =>
    String(url).endsWith("/api/search-single")
      ? { data: lookup }
      : { data: { results: [] } },
  );
  axios.post.mockImplementation(async (url, body) => ({
    data: (body?.cas_numbers || []).map((cas) => buildLookup(cas)),
  }));

  render(<App />);
  await type("single-cas-input", CAS);
  await click(screen.getByTestId("single-search-btn"));
  await screen.findByTestId("print-label-btn");
  await reopenPrintPanel();
}

async function reopenPrintPanel() {
  await click(screen.getByTestId("print-label-btn"));
  await screen.findByTestId("label-modal-panel");
}

async function loadRecentPrint(index = 0) {
  const lookups = axios.post.mock.calls.length;
  await click(screen.getAllByText("Refresh & load")[index]);
  await waitFor(() =>
    expect(axios.post.mock.calls.length).toBeGreaterThan(lookups),
  );
}

const incompleteNote = () =>
  screen.queryByTestId("recent-print-may-be-incomplete");
const reprintNote = () =>
  screen.queryByTestId("responsible-profile-reprint-note");

const closePrintPanel = () =>
  click(screen.getByRole("button", { name: "label.cancel" }));

const print = async () => {
  await click(screen.getByTestId("print-label-action"));
  await waitFor(() => expect(printLabels).toHaveBeenCalled());
};

beforeEach(() => {
  window.localStorage.clear();
  jest.clearAllMocks();
  store(PROFILE_KEY, savedProfile);
  store(FIELDS_KEY, savedFields);
});

describe("lab details and label fields of a print-history job", () => {
  it("prints that job's details without rewriting the saved ones", async () => {
    store(RECENT_PRINTS_KEY, [buildJob()]);
    await openPrintPanelFromResults();

    await loadRecentPrint();
    await print();
    expect(lastPrint().profile).toEqual(jobProfile);
    expect(lastPrint().fields).toEqual(jobFields);
    expect(stored(PROFILE_KEY)).toEqual(savedProfile);
    expect(stored(FIELDS_KEY)).toEqual(savedFields);

    await closePrintPanel();
    await reopenPrintPanel();
    await print();
    expect(lastPrint().profile).toEqual(savedProfile);
    expect(lastPrint().fields).toEqual(savedFields);
  });

  it("says whose details these are, and saves them once the user edits them", async () => {
    store(RECENT_PRINTS_KEY, [buildJob()]);
    await openPrintPanelFromResults();
    expect(reprintNote()).not.toBeInTheDocument();
    await loadRecentPrint();
    expect(reprintNote()).toBeInTheDocument();

    await type("responsible-profile-field-phone", "03-9999");
    await type("custom-label-field-batchNumber", "NEW-2");
    expect(reprintNote()).not.toBeInTheDocument();
    await print();
    expect(lastPrint().fields).toEqual({ ...jobFields, batchNumber: "NEW-2" });

    await closePrintPanel();
    await reopenPrintPanel();
    await print();
    // One responsible party, as shown when it was edited.
    expect(lastPrint().profile).toEqual({ ...jobProfile, phone: "03-9999" });
    expect(stored(PROFILE_KEY)).toEqual({ ...jobProfile, phone: "03-9999" });
    // The date of that job was not edited, so it is not saved.
    expect(lastPrint().fields).toEqual({ ...savedFields, batchNumber: "NEW-2" });
    expect(stored(FIELDS_KEY)).toEqual({ ...savedFields, batchNumber: "NEW-2" });
  });

  it("does not save that job's lab details when an edit changes nothing", async () => {
    store(RECENT_PRINTS_KEY, [buildJob()]);
    await openPrintPanelFromResults();
    await loadRecentPrint();

    const field = screen.getByTestId("responsible-profile-field-organization");
    await act(async () => {
      fireEvent.compositionStart(field);
      fireEvent.compositionEnd(field);
    });

    expect(reprintNote()).toBeInTheDocument();
    expect(stored(PROFILE_KEY)).toEqual(savedProfile);
  });

  it("shows and replaces a lab name kept in the old label field as one set", async () => {
    store(RECENT_PRINTS_KEY, [
      buildJob({
        customLabelFields: { ...jobFields, labName: "Old name" },
        labProfile: {},
      }),
    ]);
    await openPrintPanelFromResults();
    await loadRecentPrint();

    expect(
      screen.getByTestId("responsible-profile-field-organization"),
    ).toHaveValue("Old name");
    await click(screen.getByText("label.profileClear"));
    await print();
    expect(lastPrint().profile.organization).toBe("");
    expect(lastPrint().fields).toEqual(jobFields);
    expect(stored(FIELDS_KEY)).toEqual(savedFields);
  });

  it("keeps the saved lab details for a job printed without any", async () => {
    store(RECENT_PRINTS_KEY, [buildJob({ labProfile: {} })]);
    await openPrintPanelFromResults();
    await loadRecentPrint();

    expect(reprintNote()).not.toBeInTheDocument();
    await print();
    expect(lastPrint().profile).toEqual(savedProfile);
    expect(lastPrint().fields).toEqual(jobFields);
  });
});

describe("a prepared solution in print history", () => {
  it("leaves the selection when the panel closes", async () => {
    store(RECENT_PRINTS_KEY, [
      buildJob({
        items: [
          buildPreparedSolutionItem(lookup, {
            concentration: "1 mM",
            solvent: "water",
          }),
        ],
        labelQuantities: { [CAS]: 4 },
      }),
    ]);
    await openPrintPanelFromResults();
    await loadRecentPrint();
    await print();
    expect(lastPrint().items[0].isPreparedSolution).toBe(true);
    expect(lastPrint().quantities).toEqual({ [CAS]: 4 });

    await closePrintPanel();
    await reopenPrintPanel();
    expect(
      within(screen.getByTestId("selected-labels-controls")).queryByTestId(
        `selected-prepared-${CAS}`,
      ),
    ).not.toBeInTheDocument();
    await print();
    expect(lastPrint().items[0].isPreparedSolution).toBeFalsy();
    expect(lastPrint().quantities[CAS] ?? 1).toBe(1);
  });

  it("gives way to an ordinary job loaded after it", async () => {
    const prepared = buildPreparedSolutionItem(lookup, {
      concentration: "1 mM",
      solvent: "water",
    });
    store(RECENT_PRINTS_KEY, [
      buildJob({ items: [prepared] }),
      buildJob({ items: [buildLookup("67-64-1")] }),
    ]);
    await openPrintPanelFromResults();
    await loadRecentPrint(0);
    await loadRecentPrint(1);
    await closePrintPanel();

    // The chemical of an ordinary job stays selected, as before.
    await reopenPrintPanel();
    await print();
    expect(lastPrint().items.map((item) => item.cas_number)).toEqual([
      "67-64-1",
    ]);
  });
});

describe("a print job of more than 12 chemicals", () => {
  it("reprints every chemical of the job", async () => {
    const casNumbers = Array.from({ length: 30 }, (_, i) => `10000-${10 + i}-0`);
    store(RECENT_PRINTS_KEY, [
      buildJob({
        items: casNumbers.map((cas) => buildLookup(cas, `Chemical ${cas}`)),
        labelQuantities: {},
      }),
    ]);
    expect(stored(RECENT_PRINTS_KEY)[0].totalChemicals).toBe(30);
    expect(stored(RECENT_PRINTS_KEY)[0].totalLabels).toBe(30);

    await openPrintPanelFromResults();
    expect(incompleteNote()).not.toBeInTheDocument();
    await loadRecentPrint();
    await print();
    expect(lastPrint().items.map((item) => item.cas_number)).toEqual(casNumbers);
    // In the chunks of a batch search: one lookup takes at most 100.
    expect(
      axios.post.mock.calls
        .filter(([url]) => String(url).endsWith("/api/search"))
        .map(([, body]) => body.cas_numbers.length),
    ).toEqual([20, 10]);
  });

  it("records every chemical when the job is handed to the printer", async () => {
    const items = Array.from({ length: 13 }, (_, i) =>
      buildLookup(`10000-${10 + i}-0`),
    );
    store(RECENT_PRINTS_KEY, [buildJob({ items })]);
    await openPrintPanelFromResults();
    await loadRecentPrint();
    await print();
    await act(async () => lastPrint().callbacks.onPrintHandoff());

    const jobs = stored(RECENT_PRINTS_KEY);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].items).toHaveLength(13);
    expect(jobs[0].totalChemicals).toBe(13);
  });

  it.each([
    ["a later lookup is refused", () => Promise.reject(new Error("429"))],
    [
      "PubChem does not answer for one chemical",
      (casNumbers) =>
        Promise.resolve({
          data: casNumbers.map((cas, index) =>
            index === 0
              ? { cas_number: cas, found: false, upstream_error: true }
              : buildLookup(cas),
          ),
        }),
    ],
  ])("asks to try again when %s", async (_, answerSecond) => {
    const casNumbers = Array.from({ length: 30 }, (_item, i) => `10000-${10 + i}-0`);
    store(RECENT_PRINTS_KEY, [
      buildJob({ items: casNumbers.map((cas) => buildLookup(cas)) }),
    ]);
    await openPrintPanelFromResults();
    axios.post.mockImplementation((url, body) =>
      body.cas_numbers.length === 20
        ? Promise.resolve({ data: body.cas_numbers.map((cas) => buildLookup(cas)) })
        : answerSecond(body.cas_numbers),
    );
    await loadRecentPrint();

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith("label.recentPrintLookupFailed");
    expect(reprintNote()).not.toBeInTheDocument();
    await print();
    expect(lastPrint().items.map((item) => item.cas_number)).toEqual([CAS]);
  });

  it("drops the rest of the lookups when the panel closes", async () => {
    const casNumbers = Array.from({ length: 30 }, (_, i) => `10000-${10 + i}-0`);
    store(RECENT_PRINTS_KEY, [
      buildJob({ items: casNumbers.map((cas) => buildLookup(cas)) }),
    ]);
    await openPrintPanelFromResults();
    let answer;
    axios.post.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const lookups = axios.post.mock.calls.length;
    await loadRecentPrint();
    expect(screen.getByText("Refreshing…")).toBeDisabled();

    await closePrintPanel();
    await act(async () =>
      answer({ data: casNumbers.slice(0, 20).map((cas) => buildLookup(cas)) }),
    );
    expect(axios.post).toHaveBeenCalledTimes(lookups + 1);
    expect(screen.queryByTestId("label-modal-panel")).not.toBeInTheDocument();
    await reopenPrintPanel();
    expect(screen.getByText("Refresh & load")).toBeEnabled();
  });

  it("says when an older record may have left some out", async () => {
    const items = Array.from({ length: 12 }, (_, i) =>
      buildLookup(`10000-${10 + i}-0`),
    );
    store(RECENT_PRINTS_KEY, [{ ...buildJob({ items }), schemaVersion: 2 }]);
    await openPrintPanelFromResults();

    expect(incompleteNote()).toHaveTextContent("at most 12 chemicals");

    // Reprinting those 12 does not replace the record that may lack some.
    await loadRecentPrint();
    await print();
    await act(async () => lastPrint().callbacks.onPrintHandoff());
    expect(
      stored(RECENT_PRINTS_KEY).map((job) => Boolean(job.mayBeIncomplete)),
    ).toEqual([false, true]);
  });
});
