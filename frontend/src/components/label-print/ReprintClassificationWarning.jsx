import { AlertTriangle } from "@/components/icons";
import { buildDisplayNames } from "@/components/label-print/labelPrintModalHelpers";

const MAX_EXAMPLES = 3;
const CHIP_CLASS_NAME =
  "notebook-print-stage-fact rounded-full border-[hsl(var(--notebook-warning)/0.34)] px-2 py-1 text-xs font-medium text-[hsl(var(--notebook-warning))]";

/**
 * A reprint uses the classification of the earlier job, which can differ
 * from what the same chemical prints from the results. Shown next to the
 * print summary, not inside the folded decision notes: someone with a saved
 * choice expects that choice on the label.
 */
export default function ReprintClassificationWarning({
  differences,
  locale,
  tx,
}) {
  const { savedChoice, suggestion } = differences;
  const groups = [
    savedChoice.length > 0 && {
      key: "saved-choice",
      items: savedChoice,
      title: tx(
        "label.reprintSavedChoiceTitle",
        "{{count}} reprinted classification(s) are not the choice you have saved",
        { count: savedChoice.length },
      ),
    },
    suggestion.length > 0 && {
      key: "suggestion",
      items: suggestion,
      title: tx(
        "label.reprintSuggestionTitle",
        "{{count}} reprinted classification(s) are not the primary one the system suggests now",
        { count: suggestion.length },
      ),
    },
  ].filter(Boolean);
  if (groups.length === 0) return null;

  return (
    <div
      className="notebook-print-stage-section flex items-start gap-2 rounded-md border-[hsl(var(--notebook-warning)/0.44)] px-4 py-3 text-[hsl(var(--notebook-ink))]"
      data-testid="reprint-classification-warning"
      role="alert"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--notebook-warning))]" />
      <div className="min-w-0 space-y-2">
        {groups.map(({ key, items, title }) => (
          <div key={key} data-testid={`reprint-classification-${key}`}>
            <p className="text-sm font-semibold text-[hsl(var(--notebook-warning))]">
              {title}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {items.slice(0, MAX_EXAMPLES).map((chemical) => (
                <span key={chemical.cas_number} className={CHIP_CLASS_NAME}>
                  {[
                    chemical.cas_number,
                    buildDisplayNames(chemical, "both", locale)[0],
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ))}
              {items.length > MAX_EXAMPLES && (
                <span className={CHIP_CLASS_NAME}>
                  {tx("label.multipleGhsPrintWarningMore", "+{{count}} more", {
                    count: items.length - MAX_EXAMPLES,
                  })}
                </span>
              )}
            </div>
          </div>
        ))}
        <p className="text-xs leading-5">
          {tx(
            "label.reprintClassificationBody",
            "This reprint uses the classification of that earlier print and leaves your saved choices as they are. To print the current one, close this window, confirm the classification in the search results, and print from there.",
          )}
        </p>
      </div>
    </div>
  );
}
