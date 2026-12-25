import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Star, CircleDot } from "@/components/icons";
import GHSPictogramStrip from "@/components/GHSPictogramStrip";
import {
  getLocalizedPictogramName,
  getLocalizedSignalWord,
  getLocalizedStatementText,
} from "@/utils/ghsText";
import {
  SOURCE_CATEGORY,
  buildClassificationEvidenceSummary,
  getClassificationSourceDetail,
} from "@/utils/classificationEvidence";

/**
 * Shared comparison table for GHS classifications.
 *
 * mode="same-chemical"  — multiple classifications for one chemical (DetailModal)
 * mode="cross-chemical" — one classification per chemical, side-by-side (ComparisonModal)
 *
 * @param {Object} props
 * @param {"same-chemical"|"cross-chemical"} props.mode
 * @param {Array<{label:string, sublabel?:string, classification:Object, index?:number}>} props.columns
 * @param {number|null} props.selectedIndex   — currently selected index (same-chemical only)
 * @param {Function|null} props.onSelectClassification — callback(index) (same-chemical only)
 */
export default function ClassificationComparisonTable({
  mode,
  columns,
  selectedIndex = null,
  onSelectClassification = null,
}) {
  const { t, i18n } = useTranslation();
  const displayLocale = i18n.language;
  const isSameChemical = mode === "same-chemical";
  const [isNarrowViewport, setIsNarrowViewport] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(max-width: 767px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const handleChange = () => setIsNarrowViewport(mediaQuery.matches);
    handleChange();
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleChange);
    } else {
      mediaQuery.addListener?.(handleChange);
    }
    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener("change", handleChange);
      } else {
        mediaQuery.removeListener?.(handleChange);
      }
    };
  }, []);

  // ── Compute union sets for difference highlighting ──

  const allPictogramCodes = useMemo(() => {
    const codeSet = new Set();
    columns.forEach((col) => {
      (col.classification?.pictograms || []).forEach((p) => codeSet.add(p.code));
    });
    // Sort by GHS number (GHS01 < GHS02 < ...)
    return [...codeSet].sort();
  }, [columns]);

  const allHCodes = useMemo(() => {
    const codeSet = new Set();
    columns.forEach((col) => {
      (col.classification?.hazard_statements || []).forEach((s) => codeSet.add(s.code));
    });
    return [...codeSet].sort();
  }, [columns]);

  const allPCodes = useMemo(() => {
    const codeSet = new Set();
    columns.forEach((col) => {
      (col.classification?.precautionary_statements || []).forEach((s) => codeSet.add(s.code));
    });
    return [...codeSet].sort();
  }, [columns]);

  // Count how many columns contain each H-code (for "unique" marking)
  const hCodePresenceCount = useMemo(() => {
    const counts = {};
    allHCodes.forEach((code) => {
      counts[code] = 0;
      columns.forEach((col) => {
        if ((col.classification?.hazard_statements || []).some((s) => s.code === code)) {
          counts[code]++;
        }
      });
    });
    return counts;
  }, [allHCodes, columns]);

  // Check if signal words differ across columns
  const signalWordsDiffer = useMemo(() => {
    const words = columns.map((col) => col.classification?.signal_word || "");
    return new Set(words).size > 1;
  }, [columns]);

  const evidenceSummaries = useMemo(
    () =>
      columns.map((col) =>
        buildClassificationEvidenceSummary(col.classification),
      ),
    [columns],
  );

  // ── Helpers ──

  const getColumnPictogramCodes = (col) =>
    new Set((col.classification?.pictograms || []).map((p) => p.code));

  const getColumnHCodes = (col) =>
    new Set((col.classification?.hazard_statements || []).map((s) => s.code));

  const getHStatement = (col, code) =>
    (col.classification?.hazard_statements || []).find((s) => s.code === code);

  const getColumnPCodes = (col) =>
    new Set((col.classification?.precautionary_statements || []).map((s) => s.code));

  const getPStatement = (col, code) =>
    (col.classification?.precautionary_statements || []).find((s) => s.code === code);

  const getSourceEvidenceLabel = (summary) => {
    switch (summary.sourceCategory) {
      case SOURCE_CATEGORY.ECHA:
        return t("compare.evidenceSourceEcha");
      case SOURCE_CATEGORY.PUBCHEM:
        return t("compare.evidenceSourcePubChem");
      case SOURCE_CATEGORY.MANUAL:
        return t("compare.evidenceSourceManual");
      case SOURCE_CATEGORY.OTHER:
        // Name the publisher (日本 NITE, 歐盟 CLP 法規, ...) instead of "其他來源".
        if (summary.publisherLabelKey) return t(summary.publisherLabelKey);
        return summary.publisherName || t("compare.evidenceSourceOther");
      default:
        return t("compare.evidenceSourceUnknown");
    }
  };

  const renderEvidenceBadges = (summary, colIdx, isSelected, testId) => (
    <div
      className="flex min-w-0 flex-wrap items-center gap-1.5"
      data-testid={testId}
      title={t("compare.evidenceHint")}
    >
      {isSelected && (
        <span
          className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700"
          data-testid={`comparison-evidence-badge-selected-${colIdx}`}
        >
          {t("compare.evidenceSelected")}
        </span>
      )}
      {summary.reportCount !== null ? (
        <span
          className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
          data-testid={`comparison-evidence-badge-report-count-${colIdx}`}
        >
          {t("compare.evidenceReportCount", { count: summary.reportCount })}
        </span>
      ) : summary.sourceCategory === SOURCE_CATEGORY.OTHER ? null : (
        // Only ECHA counts company notifications; a NITE or EU CLP report
        // has no count to be missing.
        <span
          className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
          data-testid={`comparison-evidence-badge-report-count-${colIdx}`}
        >
          {t("compare.evidenceNoReportCount")}
        </span>
      )}
      <span
        className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
        data-testid={`comparison-evidence-badge-source-${colIdx}`}
      >
        {getSourceEvidenceLabel(summary)}
      </span>
      <span
        className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
        data-testid={`comparison-evidence-badge-coverage-${colIdx}`}
      >
        {t("compare.evidenceCoverage", {
          pictograms: summary.pictogramCount,
          hazards: summary.hazardCount,
          precautions: summary.precautionCount,
        })}
      </span>
    </div>
  );

  if (isNarrowViewport) {
    return (
      <div
        className="min-w-0 max-w-full space-y-3 overflow-hidden rounded-lg border border-slate-200 bg-white p-3"
        data-testid="comparison-table"
        data-layout="mobile-cards"
      >
        {columns.map((col, colIdx) => {
          const isSelected = isSameChemical && selectedIndex === col.index;
          const colCodes = getColumnPictogramCodes(col);
          const presentPictograms = (col.classification?.pictograms || [])
            .filter((pic) => pic?.code && allPictogramCodes.includes(pic.code))
            .sort((left, right) => left.code.localeCompare(right.code));
          const absentCodes = allPictogramCodes.filter(
            (code) => !colCodes.has(code),
          );
          const sw = col.classification?.signal_word;
          const isDanger = sw === "Danger";
          const isWarning = sw === "Warning";
          const colHCodes = getColumnHCodes(col);
          const colPCodes = getColumnPCodes(col);
          const source = getClassificationSourceDetail(col.classification);
          const evidence = evidenceSummaries[colIdx];

          return (
            <article
              key={colIdx}
              className={`min-w-0 max-w-full overflow-hidden rounded-md border p-3 ${
                isSelected
                  ? "border-blue-200 bg-blue-50/70"
                  : "border-slate-200 bg-white"
              }`}
              data-testid={`comparison-mobile-card-${colIdx}`}
            >
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    {isSameChemical && (
                      isSelected ? (
                        <Star className="h-4 w-4 shrink-0 fill-current text-blue-600" />
                      ) : (
                        <CircleDot className="h-4 w-4 shrink-0 text-slate-500" />
                      )
                    )}
                    <h4
                      className={`min-w-0 break-words font-medium leading-snug ${
                        isSelected ? "text-blue-800" : "text-slate-950"
                      }`}
                    >
                      {col.label}
                    </h4>
                  </div>
                  {col.sublabel && (
                    <p className="mt-1 break-all font-mono text-xs text-blue-700">
                      {col.sublabel}
                    </p>
                  )}
                </div>
                {isSameChemical && (
                  isSelected ? (
                    <span className="shrink-0 rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                      {t("compare.currentBadge")}
                    </span>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectClassification?.(col.index);
                      }}
                      className="shrink-0 rounded px-2 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 hover:text-blue-800"
                      data-testid={`mobile-set-primary-${colIdx}`}
                    >
                      {t("compare.setAsPrimary")}
                    </button>
                  )
                )}
              </div>

              <div className="mt-3 min-w-0 space-y-3 text-sm">
                <section className="min-w-0">
                  <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t("compare.rowPictograms")}
                  </h5>
                  {allPictogramCodes.length > 0 ? (
                    <div
                      className="min-w-0 max-w-full space-y-2 overflow-hidden"
                      data-testid={`comparison-mobile-pictograms-${colIdx}`}
                    >
                      <GHSPictogramStrip
                        pictograms={presentPictograms}
                        size="md"
                        variant={isSelected ? "selected" : "comparison"}
                        markerTitle={col.label}
                        getName={(pic) =>
                          getLocalizedPictogramName(pic, displayLocale)
                        }
                        showCodes
                      />
                      {absentCodes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] leading-none text-slate-500">
                          <span>{t("compare.absent")}</span>
                          {absentCodes.map((code) => (
                            <span
                              key={code}
                              data-testid={`mobile-absent-${code}-${colIdx}`}
                              className="rounded border border-dashed border-slate-300 bg-slate-50 px-1.5 py-1 font-mono text-slate-500"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-500">{t("compare.noPictograms")}</span>
                  )}
                </section>

                <section className="min-w-0">
                  <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t("compare.rowSignalWord")}
                  </h5>
                  {sw ? (
                    <span
                      className={`inline-block rounded-lg px-3 py-1 text-sm font-bold ${
                        isDanger
                          ? "border border-red-200 bg-red-50 text-red-700"
                          : isWarning
                          ? "border border-amber-200 bg-amber-50 text-amber-800"
                          : "text-slate-700"
                      }`}
                      data-testid={`mobile-signal-word-${colIdx}`}
                    >
                      {getLocalizedSignalWord(col.classification, displayLocale)}
                    </span>
                  ) : (
                    <span className="text-slate-500">{t("compare.noSignalWord")}</span>
                  )}
                </section>

                {isSameChemical && (
                  <section className="min-w-0">
                    <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {t("compare.rowEvidence")}
                    </h5>
                    {renderEvidenceBadges(
                      evidence,
                      colIdx,
                      isSelected,
                      `comparison-mobile-evidence-panel-${colIdx}`,
                    )}
                  </section>
                )}

                <section className="min-w-0">
                  <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t("compare.rowHazards")}
                  </h5>
                  {colHCodes.size > 0 ? (
                    <div className="space-y-1.5">
                      {allHCodes.map((code) => {
                        if (!colHCodes.has(code)) return null;
                        const stmt = getHStatement(col, code);
                        const isUnique = hCodePresenceCount[code] === 1;
                        return (
                          <div
                            key={code}
                            className={`flex min-w-0 items-start gap-2 rounded px-2 py-1 text-xs ${
                              isUnique
                                ? "border-l-2 border-l-blue-600 bg-blue-50"
                                : "bg-slate-50"
                            }`}
                            data-testid={
                              isUnique ? `mobile-unique-${code}-${colIdx}` : undefined
                            }
                          >
                            <span className="shrink-0 font-mono font-medium text-blue-700">
                              {code}
                            </span>
                            <span className="min-w-0 break-words text-slate-700">
                              {getLocalizedStatementText(stmt, displayLocale)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-slate-500">{t("compare.noHazards")}</span>
                  )}
                </section>

                {allPCodes.length > 0 && (
                  <section className="min-w-0">
                    <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {t("compare.rowPrecautions")}
                    </h5>
                    {colPCodes.size > 0 ? (
                      <div className="space-y-1">
                        {allPCodes.map((code) => {
                          if (!colPCodes.has(code)) return null;
                          const stmt = getPStatement(col, code);
                          return (
                            <div
                              key={code}
                              className="flex min-w-0 items-start gap-2 rounded bg-slate-50 px-2 py-1 text-xs"
                            >
                              <span className="shrink-0 font-mono font-medium text-blue-700">
                                {code}
                              </span>
                              <span className="min-w-0 break-words text-slate-700">
                                {getLocalizedStatementText(stmt, displayLocale)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-slate-500">{t("compare.noPrecautions")}</span>
                    )}
                  </section>
                )}

                {isSameChemical && (
                  <section className="min-w-0">
                    <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {t("compare.rowSource")}
                    </h5>
                    {source ? (
                      <p className="break-words text-xs leading-5 text-slate-600">
                        {source}
                      </p>
                    ) : (
                      <span className="text-xs text-slate-600">-</span>
                    )}
                  </section>
                )}
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="overflow-x-auto rounded-lg border border-slate-200 bg-white"
      data-testid="comparison-table"
      data-layout="desktop-table"
    >
      <table className="w-full border-collapse text-sm">
        {/* ── Header Row: Column labels ── */}
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-[100px] border-b border-r border-slate-200 bg-slate-50 p-3 text-left font-medium text-slate-500">
              &nbsp;
            </th>
            {columns.map((col, colIdx) => {
              const isSelected = isSameChemical && selectedIndex === col.index;
              return (
                <th
                  key={colIdx}
                  className={`min-w-[160px] border-b border-slate-200 p-3 text-left ${
                    isSelected
                      ? "border-t-2 border-t-blue-600 bg-blue-50"
                      : "bg-white"
                  }`}
                  data-testid={`col-header-${colIdx}`}
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      {isSameChemical && (
                        isSelected ? (
                           <Star className="w-4 h-4 text-blue-600 fill-current shrink-0" />
                        ) : (
                          <CircleDot className="w-4 h-4 text-slate-500 shrink-0" />
                        )
                      )}
                      <span className={`font-medium ${isSelected ? "text-blue-800" : "text-slate-900"}`}>
                        {col.label}
                      </span>
                    </div>
                    {col.sublabel && (
                      <span className="text-xs text-blue-700 font-mono">{col.sublabel}</span>
                    )}
                    {isSameChemical && (
                      isSelected ? (
                        <span className="inline-flex w-fit rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                          {t("compare.currentBadge")}
                        </span>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectClassification?.(col.index);
                          }}
                          className="inline-flex w-fit rounded px-2 py-0.5 text-xs text-blue-700 transition-colors hover:bg-blue-50 hover:text-blue-800"
                          data-testid={`set-primary-${colIdx}`}
                        >
                          {t("compare.setAsPrimary")}
                        </button>
                      )
                    )}
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody>
          {/* ── Row: Pictograms ── */}
          <tr>
            <td className="sticky left-0 z-10 border-r border-b border-slate-200 bg-slate-50 p-3 font-medium text-slate-600 align-top">
              {t("compare.rowPictograms")}
            </td>
            {columns.map((col, colIdx) => {
              const colCodes = getColumnPictogramCodes(col);
              const isSelected = isSameChemical && selectedIndex === col.index;
              const presentPictograms = (col.classification?.pictograms || [])
                .filter((pic) => pic?.code && allPictogramCodes.includes(pic.code))
                .sort((left, right) => left.code.localeCompare(right.code));
              const absentCodes = allPictogramCodes.filter(
                (code) => !colCodes.has(code),
              );
              return (
                <td
                  key={colIdx}
                  className={`border-b border-slate-200 p-3 align-top ${
                    isSelected ? "bg-blue-50/70" : ""
                  }`}
                >
                  {allPictogramCodes.length > 0 ? (
                    <div
                      className="max-w-[18rem] space-y-2"
                      data-testid={`comparison-pictograms-${colIdx}`}
                    >
                      <GHSPictogramStrip
                        pictograms={presentPictograms}
                        size="md"
                        variant={isSelected ? "selected" : "comparison"}
                        markerTitle={col.label}
                        getName={(pic) =>
                          getLocalizedPictogramName(pic, displayLocale)
                        }
                        showCodes
                      />
                      {presentPictograms.map((pic) => (
                        <span
                          key={`present-${pic.code}`}
                          data-testid={`present-${pic.code}-${colIdx}`}
                          className="sr-only"
                        >
                          {pic.code}
                        </span>
                      ))}
                      {absentCodes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] leading-none text-slate-500">
                          <span>{t("compare.absent")}</span>
                          {absentCodes.map((code) => (
                            <span
                              key={code}
                              data-testid={`absent-${code}-${colIdx}`}
                              className="rounded border border-dashed border-slate-300 bg-slate-50 px-1.5 py-1 font-mono text-slate-500"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-500">{t("compare.noPictograms")}</span>
                  )}
                </td>
              );
            })}
          </tr>

          {/* ── Row: Signal Word ── */}
          <tr>
            <td className="sticky left-0 z-10 border-r border-b border-slate-200 bg-slate-50 p-3 font-medium text-slate-600 align-middle">
              {t("compare.rowSignalWord")}
            </td>
            {columns.map((col, colIdx) => {
              const sw = col.classification?.signal_word;
              const isSelected = isSameChemical && selectedIndex === col.index;
              const isDanger = sw === "Danger";
              const isWarning = sw === "Warning";
              return (
                <td
                  key={colIdx}
                  className={`border-b border-slate-200 p-3 align-middle ${
                    isSelected ? "bg-blue-50/70" : ""
                  } ${signalWordsDiffer && sw ? (isDanger ? "bg-red-50" : "bg-amber-50") : ""}`}
                >
                  {sw ? (
                    <span
                      className={`inline-block px-3 py-1 rounded-lg font-bold text-sm ${
                        isDanger
                          ? "bg-red-50 text-red-700 border border-red-200"
                          : isWarning
                          ? "bg-amber-50 text-amber-800 border border-amber-200"
                          : "text-slate-700"
                      }`}
                      data-testid={`signal-word-${colIdx}`}
                    >
                      {getLocalizedSignalWord(col.classification, displayLocale)}
                    </span>
                  ) : (
                    <span className="text-slate-500">{t("compare.noSignalWord")}</span>
                  )}
                </td>
              );
            })}
          </tr>

          {/* Row: Evidence (same-chemical only) */}
          {isSameChemical && (
            <tr>
              <td className="sticky left-0 z-10 border-r border-b border-slate-200 bg-slate-50 p-3 font-medium text-slate-600 align-top">
                {t("compare.rowEvidence")}
              </td>
              {columns.map((col, colIdx) => {
                const isSelected = selectedIndex === col.index;
                return (
                  <td
                    key={colIdx}
                    className={`border-b border-slate-200 p-3 align-top ${
                      isSelected ? "bg-blue-50/70" : ""
                    }`}
                  >
                    {renderEvidenceBadges(
                      evidenceSummaries[colIdx],
                      colIdx,
                      isSelected,
                      `comparison-evidence-panel-${colIdx}`,
                    )}
                  </td>
                );
              })}
            </tr>
          )}

          {/* ── Row: Hazard Statements ── */}
          <tr>
            <td className="sticky left-0 z-10 border-r border-b border-slate-200 bg-slate-50 p-3 font-medium text-slate-600 align-top">
              {t("compare.rowHazards")}
            </td>
            {columns.map((col, colIdx) => {
              const colHCodes = getColumnHCodes(col);
              const isSelected = isSameChemical && selectedIndex === col.index;
              return (
                <td
                  key={colIdx}
                  className={`border-b border-slate-200 p-3 align-top ${
                    isSelected ? "bg-blue-50/70" : ""
                  }`}
                >
                  {colHCodes.size > 0 ? (
                    <div className="space-y-1.5">
                      {allHCodes.map((code) => {
                        if (!colHCodes.has(code)) return null;
                        const stmt = getHStatement(col, code);
                        const isUnique = hCodePresenceCount[code] === 1;
                        return (
                          <div
                            key={code}
                            className={`flex gap-2 items-start text-xs rounded px-2 py-1 ${
                              isUnique
                                ? "border-l-2 border-l-blue-600 bg-blue-50"
                                : "bg-slate-50"
                            }`}
                            data-testid={isUnique ? `unique-${code}-${colIdx}` : undefined}
                          >
                            <span className="text-blue-700 font-mono font-medium shrink-0">
                              {code}
                            </span>
                            <span className="text-slate-700">
                              {getLocalizedStatementText(stmt, displayLocale)}
                            </span>
                            {isUnique && (
                              <span className="shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-700">
                                {t("compare.uniqueToThis")}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-slate-500">{t("compare.noHazards")}</span>
                  )}
                </td>
              );
            })}
          </tr>

          {/* ── Row: Precautionary Statements ── */}
          {allPCodes.length > 0 && (
            <tr>
              <td className="sticky left-0 z-10 border-r border-b border-slate-200 bg-slate-50 p-3 font-medium text-slate-600 align-top">
                {t("compare.rowPrecautions")}
              </td>
              {columns.map((col, colIdx) => {
                const colPCodes = getColumnPCodes(col);
                const isSelected = isSameChemical && selectedIndex === col.index;
                return (
                  <td
                    key={colIdx}
                    className={`border-b border-slate-200 p-3 align-top ${
                      isSelected ? "bg-blue-50/70" : ""
                    }`}
                  >
                    {colPCodes.size > 0 ? (
                      <div className="space-y-1">
                        {allPCodes.map((code) => {
                          if (!colPCodes.has(code)) return null;
                          const stmt = getPStatement(col, code);
                          return (
                            <div
                              key={code}
                              className="flex gap-2 items-start text-xs rounded bg-slate-50 px-2 py-1"
                            >
                              <span className="text-blue-700 font-mono font-medium shrink-0">
                                {code}
                              </span>
                              <span className="text-slate-700">
                                {getLocalizedStatementText(stmt, displayLocale)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-slate-500">{t("compare.noPrecautions")}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          )}

          {/* ── Row: Source (same-chemical only) ── */}
          {isSameChemical && (
            <tr>
              <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 p-3 font-medium text-slate-600 align-top">
                {t("compare.rowSource")}
              </td>
              {columns.map((col, colIdx) => {
                const source = getClassificationSourceDetail(col.classification);
                const isSelected = isSameChemical && selectedIndex === col.index;
                return (
                  <td
                    key={colIdx}
                    className={`border-slate-200 p-3 align-top ${
                      isSelected ? "bg-blue-50/70" : ""
                    }`}
                  >
                    {source ? (
                      <p className="text-xs text-slate-500 line-clamp-2" title={source}>
                        {source}
                      </p>
                    ) : (
                      <span className="text-xs text-slate-600">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
