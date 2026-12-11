import { useTranslation } from "react-i18next";
import { AlertTriangle } from "@/components/icons";

/**
 * Says that the classification choice saved for a chemical has to be
 * confirmed again and what is showing instead, and lets the user confirm the
 * one on screen. Picking another one stays with the caller's own list.
 */
export default function StaleClassificationNotice({
  effective,
  hasAlternatives = false,
  onConfirm,
  testId,
}) {
  const { t } = useTranslation();
  if (!effective?.staleSelection) return null;
  // Only the position was saved, and what is there now is showing.
  const isPositionOnly = effective.isCustom;

  return (
    <div
      role="note"
      data-testid={testId}
      className="notebook-source-note notebook-source-note-warning flex items-start gap-2 rounded-md p-3 text-xs leading-5"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--notebook-warning))]" />
      <div className="min-w-0">
        <p className="font-semibold">
          {isPositionOnly
            ? t("classificationChoice.positionTitle")
            : t("classificationChoice.staleTitle")}
        </p>
        <p className="mt-1 text-[hsl(var(--notebook-muted-ink))]">
          {isPositionOnly
            ? t("classificationChoice.positionBody", {
                name:
                  effective.customIndex > 0
                    ? t("detail.classN", { n: effective.customIndex + 1 })
                    : t("detail.defaultClass"),
              })
            : hasAlternatives
              ? t("classificationChoice.staleBody")
              : t("classificationChoice.staleBodySingle")}
        </p>
        {effective.staleNote && !isPositionOnly && (
          <p className="mt-1 break-words">
            {t("classificationChoice.staleNote", { note: effective.staleNote })}
          </p>
        )}
        <button
          type="button"
          onClick={onConfirm}
          className="notebook-inline-action mt-2 inline-flex items-center rounded px-2 py-1 text-xs font-semibold transition-colors"
          data-testid={`${testId}-confirm`}
        >
          {t("classificationChoice.staleConfirm")}
        </button>
      </div>
    </div>
  );
}
