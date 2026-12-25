import { render, screen } from "@testing-library/react";
import LabelPreviewSection, {
  getFitPreviewScale,
} from "@/components/label-print/LabelPreviewSection";

const tx = (key, fallback) => fallback;

// A 62 mm QR label preview document is laid out about 470px wide; a phone
// leaves roughly 260px for the preview frame.
const qrBundle = {
  html: "<html><body><div class='label'>QR</div></body></html>",
  previewMetrics: { frameWidthPx: 470, frameHeightPx: 327 },
};

const renderSection = (overrides = {}) =>
  render(
    <LabelPreviewSection
      activePreviewPageIndex={0}
      hasMultiplePreviewPages={false}
      labelFragmentPreviewHeight="327px"
      labelPreviewBundle={qrBundle}
      previewFitLabel="Whole label visible"
      previewNavigationCount={1}
      previewPageLabel="62 mm roll"
      previewPagePositionLabel="Page 1 / 1"
      previewPhysicalSizeLabel="62 x 40 mm"
      previewScaleLabel="179% scale"
      previewZoomMode="fit"
      setPreviewZoomMode={jest.fn()}
      tx={tx}
      updatePreviewPageIndex={jest.fn()}
      {...overrides}
    />,
  );

describe("getFitPreviewScale", () => {
  it("scales a fit preview down only when the frame is narrower", () => {
    expect(
      getFitPreviewScale({
        previewZoomMode: "fit",
        naturalWidthPx: 472,
        availableWidthPx: 236,
      }),
    ).toBe(0.5);
    expect(
      getFitPreviewScale({
        previewZoomMode: "fit",
        naturalWidthPx: 220,
        availableWidthPx: 260,
      }),
    ).toBe(1);
  });

  it("keeps inspect view and unmeasured frames at actual size", () => {
    expect(
      getFitPreviewScale({
        previewZoomMode: "inspect",
        naturalWidthPx: 472,
        availableWidthPx: 236,
      }),
    ).toBe(1);
    expect(
      getFitPreviewScale({
        previewZoomMode: "fit",
        naturalWidthPx: Number.NaN,
        availableWidthPx: 236,
      }),
    ).toBe(1);
    expect(
      getFitPreviewScale({
        previewZoomMode: "fit",
        naturalWidthPx: 472,
        availableWidthPx: 0,
      }),
    ).toBe(1);
  });
});

describe("LabelPreviewSection fit view on a narrow screen", () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get() {
        return 236;
      },
    });
  });

  afterEach(() => {
    delete HTMLElement.prototype.clientWidth;
  });

  it("shrinks the whole label preview into the frame", () => {
    renderSection();

    const frame = screen.getByTestId("label-fragment-preview");
    expect(frame).toHaveAttribute("data-fit-scale", "0.500");
    expect(frame.style.width).toBe("472px");
    expect(frame.style.height).toBe("327px");
    expect(frame.style.transform).toBe("scale(0.5)");
    // Out of flow so its natural width cannot widen the modal column.
    expect(frame).toHaveClass("absolute");
    expect(screen.getByTestId("label-fragment-preview-box")).toHaveClass(
      "relative",
      "overflow-hidden",
    );
    expect(screen.getByTestId("label-fragment-preview-box").style.height).toBe(
      "164px",
    );
  });

  it("measures the frame when the preview arrives after the first render", () => {
    const { rerender } = renderSection({ labelPreviewBundle: null });
    expect(screen.queryByTestId("label-fragment-preview")).not.toBeInTheDocument();

    rerender(
      <LabelPreviewSection
        activePreviewPageIndex={0}
        hasMultiplePreviewPages={false}
        labelFragmentPreviewHeight="327px"
        labelPreviewBundle={qrBundle}
        previewFitLabel="Whole label visible"
        previewNavigationCount={1}
        previewPageLabel="62 mm roll"
        previewPagePositionLabel="Page 1 / 1"
        previewPhysicalSizeLabel="62 x 40 mm"
        previewScaleLabel="179% scale"
        previewZoomMode="fit"
        setPreviewZoomMode={jest.fn()}
        tx={tx}
        updatePreviewPageIndex={jest.fn()}
      />,
    );

    expect(screen.getByTestId("label-fragment-preview")).toHaveAttribute(
      "data-fit-scale",
      "0.500",
    );
  });

  it("leaves inspect view at actual size so it can scroll", () => {
    renderSection({ previewZoomMode: "inspect" });

    const frame = screen.getByTestId("label-fragment-preview");
    expect(frame).not.toHaveAttribute("data-fit-scale");
    expect(frame.style.transform).toBe("");
    expect(frame.style.height).toBe("327px");
    expect(frame).toHaveClass("w-full");
  });

  it("leaves a fallback height (no measured preview) unscaled", () => {
    renderSection({ labelFragmentPreviewHeight: "20rem" });

    const frame = screen.getByTestId("label-fragment-preview");
    expect(frame.style.transform).toBe("");
    expect(frame.style.height).toBe("20rem");
  });
});
