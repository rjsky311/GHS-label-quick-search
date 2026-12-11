/**
 * A favorite stored in the browser is a partial copy of an old lookup: no
 * P-codes, no source. These tests start from such a stored favorite and use
 * the real sidebar, detail view, prepared-solution form, and print preview,
 * so they read the label a user would actually print.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { toast } from "sonner";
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

jest.setTimeout(20000);

const CAS = "75-09-2";

// Exactly what earlier releases wrote to `ghs_favorites`.
const storedFavorite = {
  cas_number: CAS,
  cid: 6344,
  name_en: "Dichloromethane",
  name_zh: "二氯甲烷",
  ghs_pictograms: [{ code: "GHS08", name_zh: "健康危害" }],
  hazard_statements: [
    { code: "H351", text_en: "Suspected of causing cancer.", text_zh: "懷疑致癌" },
  ],
  signal_word: "Warning",
  signal_word_zh: "警告",
  found: true,
  other_classifications: [],
  has_multiple_classifications: false,
  added_at: "2026-05-01T08:00:00.000Z",
};

const secondStoredFavorite = {
  ...storedFavorite,
  cas_number: "67-64-1",
  cid: 180,
  name_en: "Acetone",
  name_zh: "丙酮",
};

const { added_at: _addedAt, ...storedFields } = storedFavorite;
const freshResult = {
  ...storedFields,
  ghs_pictograms: [
    { code: "GHS07", name_zh: "驚嘆號" },
    { code: "GHS08", name_zh: "健康危害" },
  ],
  hazard_statements: [
    { code: "H315", text_en: "Causes skin irritation.", text_zh: "造成皮膚刺激" },
    ...storedFavorite.hazard_statements,
  ],
  precautionary_statements: [
    { code: "P201", text_en: "Obtain special instructions before use.", text_zh: "使用前取得說明" },
    { code: "P280", text_en: "Wear protective gloves.", text_zh: "戴防護手套" },
  ],
  primary_source: "ECHA C&L Notifications Summary",
  primary_report_count: "1930",
  retrieved_at: "2026-12-11T02:00:00Z",
  upstream_error: false,
};

const secondFreshResult = {
  ...freshResult,
  cas_number: secondStoredFavorite.cas_number,
  cid: secondStoredFavorite.cid,
  name_en: secondStoredFavorite.name_en,
  name_zh: secondStoredFavorite.name_zh,
};

const defer = () => {
  const deferred = {};
  deferred.promise = new Promise((resolve, reject) => {
    Object.assign(deferred, { resolve, reject });
  });
  return deferred;
};

const searchCalls = () =>
  axios.get.mock.calls.filter(([url]) => String(url).endsWith("/api/search-single"));

async function openFavorites() {
  await act(async () => {
    fireEvent.click(screen.getByTestId("favorites-toggle-btn"));
  });
  await screen.findByRole("dialog", { name: "favorites.title" });
}

const detailButton = (cas = CAS) => screen.getByTestId(`favorite-detail-btn-${cas}`);

async function clickDetail(cas = CAS) {
  await act(async () => {
    fireEvent.click(detailButton(cas));
  });
}

// The H- and P-codes printed on the previewed label.
const previewCodes = () => {
  const text = Array.from(document.querySelectorAll("iframe"))
    .map((frame) => {
      const html = frame.getAttribute("srcdoc") || "";
      return new DOMParser().parseFromString(html, "text/html").body.textContent;
    })
    .join("\n");
  return [...new Set(text.match(/\b[HP]\d{3}\b/g) || [])].sort();
};

beforeEach(() => {
  window.localStorage.clear();
  jest.clearAllMocks();
  axios.get.mockReset();
  axios.post.mockReset();
  axios.post.mockResolvedValue({ data: [] });
  window.localStorage.setItem(
    "ghs_favorites",
    JSON.stringify([storedFavorite, secondStoredFavorite]),
  );
});

describe("opening a favorite's detail view", () => {
  it("prints the P-codes PubChem lists now, not the stored favorite", async () => {
    axios.get.mockResolvedValue({ data: freshResult });
    render(<App />);
    await openFavorites();
    // By its label, so this also runs against releases without the test id.
    await act(async () => {
      fireEvent.click(screen.getAllByText("favorites.detail")[0]);
    });

    await act(async () => {
      fireEvent.click(await screen.findByTestId("detail-print-label-btn"));
    });
    await screen.findByTestId("label-modal-panel");

    await waitFor(() =>
      expect(previewCodes()).toEqual(["H315", "H351", "P201", "P280"]),
    );
  });

  it("looks the favorite up before showing it, then shows the current data", async () => {
    const lookup = defer();
    axios.get.mockReturnValue(lookup.promise);
    render(<App />);
    await openFavorites();
    await clickDetail();

    expect(searchCalls()).toHaveLength(1);
    expect(searchCalls()[0][1]).toEqual(
      expect.objectContaining({
        params: { q: CAS },
        signal: expect.any(AbortSignal),
      }),
    );
    expect(screen.queryByTestId("detail-modal")).not.toBeInTheDocument();
    expect(detailButton()).toBeDisabled();
    expect(detailButton()).toHaveTextContent("favorites.detailLoading");
    expect(detailButton(secondStoredFavorite.cas_number)).toBeEnabled();

    await act(async () => lookup.resolve({ data: freshResult }));

    expect(await screen.findByTestId("detail-modal")).toBeInTheDocument();
    expect(
      screen.getByTestId("detail-precautionary-statement-P280"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("detail-trust-source")).toHaveTextContent(
      "results.sourceEcha",
    );
    expect(
      screen.queryByRole("dialog", { name: "favorites.title" }),
    ).not.toBeInTheDocument();
  });

  it("prepares a solution from the current data", async () => {
    axios.get.mockResolvedValue({ data: freshResult });
    render(<App />);
    await openFavorites();
    await clickDetail();

    await act(async () => {
      fireEvent.click(await screen.findByTestId("prepare-solution-btn"));
    });
    await screen.findByTestId("prepare-solution-modal");
    await act(async () => {
      fireEvent.change(screen.getByTestId("prepared-concentration-input"), {
        target: { value: "10%" },
      });
      fireEvent.change(screen.getByTestId("prepared-solvent-input"), {
        target: { value: "Water" },
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("prepare-solution-submit-btn"));
    });
    await screen.findByTestId("label-modal-panel");

    await waitFor(() =>
      expect(previewCodes()).toEqual(["H315", "H351", "P201", "P280"]),
    );
  });

  it("still opens a favorite that has no GHS data, and offers no label", async () => {
    axios.get.mockResolvedValue({
      data: {
        ...freshResult,
        ghs_pictograms: [],
        hazard_statements: [],
        precautionary_statements: [],
        signal_word: null,
        signal_word_zh: null,
      },
    });
    render(<App />);
    await openFavorites();
    await clickDetail();

    expect(
      await screen.findByTestId("detail-no-ghs-data-banner"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("detail-print-label-btn")).toBeDisabled();
  });

  it.each([
    [
      "the request fails",
      () => Promise.reject(new Error("network down")),
      "favorites.detailLookupFailed",
    ],
    [
      "PubChem does not answer",
      () =>
        Promise.resolve({
          data: { cas_number: CAS, found: false, upstream_error: true },
        }),
      "favorites.detailLookupFailed",
    ],
    [
      "the response is empty",
      () => Promise.resolve({ data: "" }),
      "favorites.detailLookupFailed",
    ],
    [
      "the chemical is no longer found",
      () => Promise.resolve({ data: { cas_number: CAS, found: false } }),
      "favorites.detailNotFound",
    ],
  ])(
    "says so and shows nothing from the stored favorite when %s",
    async (_case, respond, message) => {
      axios.get.mockImplementation(respond);
      render(<App />);
      await openFavorites();
      await clickDetail();

      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(message);
      expect(screen.queryByTestId("detail-modal")).not.toBeInTheDocument();
      // The list stays open, ready for another try.
      expect(
        screen.getByRole("dialog", { name: "favorites.title" }),
      ).toBeInTheDocument();
      expect(detailButton()).toBeEnabled();
      expect(detailButton()).toHaveTextContent("favorites.detail");
    },
  );

  it("shows only the favorite opened last", async () => {
    const first = defer();
    const second = defer();
    axios.get
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    render(<App />);
    await openFavorites();
    await clickDetail();
    await clickDetail(secondStoredFavorite.cas_number);

    expect(searchCalls()[0][1].signal.aborted).toBe(true);
    expect(detailButton()).toBeEnabled();
    expect(detailButton(secondStoredFavorite.cas_number)).toBeDisabled();

    await act(async () => first.resolve({ data: freshResult }));
    expect(screen.queryByTestId("detail-modal")).not.toBeInTheDocument();
    expect(detailButton(secondStoredFavorite.cas_number)).toBeDisabled();

    await act(async () => second.resolve({ data: secondFreshResult }));
    expect(await screen.findByTestId("detail-modal")).toHaveTextContent("Acetone");
  });

  it("drops the lookup without a message when the list is closed", async () => {
    const lookup = defer();
    axios.get.mockReturnValue(lookup.promise);
    render(<App />);
    await openFavorites();
    await clickDetail();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(searchCalls()[0][1].signal.aborted).toBe(true);
    await act(async () => lookup.reject(new Error("too late")));

    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByTestId("detail-modal")).not.toBeInTheDocument();

    await openFavorites();
    expect(detailButton()).toBeEnabled();
  });

  it("gives way to a print request from the same list", async () => {
    const detailLookup = defer();
    axios.get
      .mockReturnValueOnce(detailLookup.promise)
      .mockResolvedValueOnce({ data: secondFreshResult });
    render(<App />);
    await openFavorites();
    await clickDetail();
    await act(async () => {
      fireEvent.click(screen.getAllByText("favorites.printLabel")[1]);
    });
    await screen.findByTestId("label-modal-panel");
    expect(
      screen.queryByRole("dialog", { name: "favorites.title" }),
    ).not.toBeInTheDocument();

    await act(async () => detailLookup.resolve({ data: freshResult }));
    expect(searchCalls()[0][1].signal.aborted).toBe(true);
    expect(screen.queryByTestId("detail-modal")).not.toBeInTheDocument();
    expect(screen.getByTestId("label-modal-panel")).toBeInTheDocument();
  });
});
