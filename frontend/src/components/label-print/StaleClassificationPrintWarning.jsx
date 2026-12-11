import { AlertTriangle } from "@/components/icons";

const CHIP_CLASS_NAME =
  "notebook-print-stage-fact rounded-full border-[hsl(var(--notebook-warning)/0.34)] px-2 py-1 text-xs font-medium text-[hsl(var(--notebook-warning))]";

/**
 * A saved classification choice has to be confirmed again, so this print may
 * not carry what the user chose. Shown next to the print summary, not inside
 * the folded decision notes: the user believes this one is already settled.
 */
export default function StaleClassificationPrintWarning({
  items,
  describeExamples,
  tx,
}) {
  const { unmatched, positionOnly } = items;
  const groups = [
    unmatched.length > 0 && {
      key: "unmatched",
      items: unmatched,
      title: tx(
        "label.staleClassificationTitle",
        "{{count}} saved classification choice(s) no longer match the current PubChem data. Please confirm again.",
        { count: unmatched.length },
      ),
      body: tx(
        "label.staleClassificationBody",
        "This print will use the system-suggested primary classification, not the one you chose before. Confirm it in the result row or detail view, then come back to print.",
      ),
    },
    positionOnly.length > 0 && {
      key: "position",
      items: positionOnly,
      title: tx(
        "label.positionOnlyClassificationTitle",
        "{{count}} classification choice(s) were saved by an earlier version that only kept the position in the list. Please confirm again.",
        { count: positionOnly.length },
      ),
      body: tx(
        "label.positionOnlyClassificationBody",
        "This print will use the classification now at that position, which may not be the one you chose before. Confirm it in the result row or detail view, then come back to print.",
      ),
    },
  ].filter(Boolean);
  if (groups.length === 0) return null;

  return (
    <div
      className="notebook-print-stage-section space-y-3 rounded-md border-[hsl(var(--notebook-warning)/0.44)] px-4 py-3 text-[hsl(var(--notebook-ink))]"
      data-testid="print-stale-classification-warning"
      role="alert"
    >
      {groups.map((group) => {
        const examples = describeExamples(group.items);
        const remainingCount = group.items.length - examples.length;
        return (
          <div
            key={group.key}
            className="flex items-start gap-2"
            data-testid={`print-stale-classification-${group.key}`}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--notebook-warning))]" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[hsl(var(--notebook-warning))]">
                {group.title}
              </p>
              <p className="mt-1 text-xs leading-5">{group.body}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {examples.map((item) => (
                  <span key={item} className={CHIP_CLASS_NAME}>
                    {item}
                  </span>
                ))}
                {remainingCount > 0 && (
                  <span className={CHIP_CLASS_NAME}>
                    {tx("label.multipleGhsPrintWarningMore", "+{{count}} more", {
                      count: remainingCount,
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
