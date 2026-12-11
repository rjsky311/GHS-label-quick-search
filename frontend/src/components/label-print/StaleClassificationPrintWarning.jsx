import { AlertTriangle } from "@/components/icons";

/**
 * A saved classification choice could not be matched, so this print would use
 * the default instead. Shown next to the print summary, not inside the folded
 * decision notes: the user believes this one is already settled.
 */
export default function StaleClassificationPrintWarning({
  count = 0,
  examples = [],
  remainingCount = 0,
  tx,
}) {
  if (count === 0) return null;

  return (
    <div
      className="notebook-print-stage-section rounded-md border-[hsl(var(--notebook-warning)/0.44)] px-4 py-3 text-[hsl(var(--notebook-ink))]"
      data-testid="print-stale-classification-warning"
      role="alert"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--notebook-warning))]" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[hsl(var(--notebook-warning))]">
            {tx(
              "label.staleClassificationTitle",
              "{{count}} saved classification choice(s) no longer match the current PubChem data. Please confirm again.",
              { count },
            )}
          </p>
          <p className="mt-1 text-xs leading-5">
            {tx(
              "label.staleClassificationBody",
              "This print will use the system-suggested primary classification, not the one you chose before. Confirm it in the result row or detail view, then come back to print.",
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {examples.map((item) => (
              <span
                key={item}
                className="notebook-print-stage-fact rounded-full border-[hsl(var(--notebook-warning)/0.34)] px-2 py-1 text-xs font-medium text-[hsl(var(--notebook-warning))]"
              >
                {item}
              </span>
            ))}
            {remainingCount > 0 && (
              <span className="notebook-print-stage-fact rounded-full border-[hsl(var(--notebook-warning)/0.34)] px-2 py-1 text-xs font-medium text-[hsl(var(--notebook-warning))]">
                {tx("label.multipleGhsPrintWarningMore", "+{{count}} more", {
                  count: remainingCount,
                })}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
