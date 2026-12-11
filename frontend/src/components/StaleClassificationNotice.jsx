import { useTranslation } from "react-i18next";
import { AlertTriangle } from "@/components/icons";
import { hasGhsData } from "@/utils/ghsAvailability";

/**
 * Says that the classification saved for a chemical no longer matches what
 * PubChem returns, so the default is showing, and lets the user confirm the
 * default in place. Picking another one stays with the caller's own list.
 */
export default function StaleClassificationNotice({
  effective,
  hasAlternatives = false,
  onConfirm,
  testId,
}) {
  const { t } = useTranslation();
  if (!effective?.staleSelection) return null;
  // With no GHS data there is nothing to confirm; the row already says so.
  const canConfirm = hasGhsData(effective);

  return (
    <div
      role="note"
      data-testid={testId}
      className="notebook-source-note notebook-source-note-warning flex items-start gap-2 rounded-md p-3 text-xs leading-5"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--notebook-warning))]" />
      <div className="min-w-0">
        <p className="font-semibold">{t("classificationChoice.staleTitle")}</p>
        {canConfirm && (
          <p className="mt-1 text-[hsl(var(--notebook-muted-ink))]">
            {hasAlternatives
              ? t("classificationChoice.staleBody")
              : t("classificationChoice.staleBodySingle")}
          </p>
        )}
        {effective.staleNote && (
          <p className="mt-1 break-words">
            {t("classificationChoice.staleNote", { note: effective.staleNote })}
          </p>
        )}
        {canConfirm && (
          <button
            type="button"
            onClick={onConfirm}
            className="notebook-inline-action mt-2 inline-flex items-center rounded px-2 py-1 text-xs font-semibold transition-colors"
            data-testid={`${testId}-confirm`}
          >
            {t("classificationChoice.staleConfirm")}
          </button>
        )}
      </div>
    </div>
  );
}
