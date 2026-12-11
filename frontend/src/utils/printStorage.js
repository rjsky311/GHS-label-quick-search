import { normalizePrintLabelConfig } from "@/constants/labelStocks";
import { buildPreparedSolutionItem } from "@/utils/preparedSolution";
import {
  getGhsClassificationFingerprint,
  listGhsClassifications,
} from "@/utils/selectedGhsClassification";

export const PRINT_TEMPLATE_SCHEMA = 2;
// 3: every chemical of the job is kept, and statements by code only.
export const PRINT_JOB_SCHEMA = 3;
export const PRINT_JOB_SNAPSHOT_KIND = "historical-print-snapshot";
export const PRINT_JOB_REQUERY_POLICY = "fresh-lookup-required-before-reuse";

export const EMPTY_CUSTOM_LABEL_FIELDS = Object.freeze({
  date: "",
  batchNumber: "",
});

// Records before schema 3 kept only this many chemicals and did not say so.
const LEGACY_PRINT_JOB_ITEM_LIMIT = 12;

function sanitizeString(value) {
  return typeof value === "string" ? value : "";
}

/**
 * Only the codes of the statements. A reprint always takes their wording from
 * a fresh lookup, and the wording would be three quarters of the record.
 */
function sanitizeStatementCodes(statements) {
  return Array.isArray(statements)
    ? statements
        .map((statement) => ({ code: sanitizeString(statement?.code) }))
        .filter((statement) => statement.code)
    : [];
}

function sanitizePictogram(pictogram) {
  return {
    code: sanitizeString(pictogram?.code),
    name_zh: sanitizeString(pictogram?.name_zh),
    name_en: sanitizeString(pictogram?.name_en),
  };
}

function sanitizePreparedSolution(raw) {
  if (!raw || typeof raw !== "object") return undefined;
  return {
    concentration: sanitizeString(raw.concentration),
    solvent: sanitizeString(raw.solvent),
    parentCas: sanitizeString(raw.parentCas),
    parentNameEn: sanitizeString(raw.parentNameEn),
    parentNameZh: sanitizeString(raw.parentNameZh),
    preparedBy: sanitizeString(raw.preparedBy),
    preparedDate: sanitizeString(raw.preparedDate),
    expiryDate: sanitizeString(raw.expiryDate),
    // Identifier of the solvent whose hazards were merged (not hazard
    // data), so a reprint can look the solvent up again.
    ...(sanitizeString(raw.solventHazards?.solventCas || raw.solventCas)
      ? {
          solventCas: sanitizeString(
            raw.solventHazards?.solventCas || raw.solventCas,
          ),
        }
      : {}),
  };
}

export function normalizeLabProfile(raw) {
  return {
    organization: sanitizeString(raw?.organization),
    phone: sanitizeString(raw?.phone),
    address: sanitizeString(raw?.address),
  };
}

export function normalizeCustomLabelFields(raw) {
  return {
    labName: sanitizeString(raw?.labName),
    date: sanitizeString(raw?.date),
    batchNumber: sanitizeString(raw?.batchNumber),
  };
}

export function sanitizeChemicalForPrintRecord(
  chemical,
  { deriveFingerprint = true } = {},
) {
  if (!chemical || typeof chemical !== "object") return null;

  const pictograms = Array.isArray(chemical?.ghs_pictograms)
    ? chemical.ghs_pictograms
        .map(sanitizePictogram)
        .filter((pictogram) => pictogram.code)
    : [];
  const hazardStatements = sanitizeStatementCodes(chemical?.hazard_statements);
  const precautionaryStatements = sanitizeStatementCodes(
    chemical?.precautionary_statements,
  );
  const primarySource = sanitizeString(chemical?.primary_source);
  const storedClassificationFingerprint = sanitizeString(
    chemical?.selected_classification_fingerprint ||
      chemical?.classification_fingerprint,
  );
  const classificationFingerprint =
    storedClassificationFingerprint ||
    (deriveFingerprint
      ? getGhsClassificationFingerprint({
          pictograms,
          hazard_statements: hazardStatements,
          precautionary_statements: precautionaryStatements,
          signal_word: chemical?.signal_word,
          source: primarySource,
        })
      : "");

  const customNote = sanitizeString(chemical?.customNote);
  const classificationConfirmed = [
    chemical?.classification_confirmed,
    chemical?.selected_classification_confirmed,
  ].find((value) => typeof value === "boolean");

  return {
    cas_number: sanitizeString(chemical.cas_number),
    name_en: sanitizeString(chemical.name_en),
    name_zh: sanitizeString(chemical.name_zh),
    cid: chemical?.cid ?? null,
    found: chemical?.found !== false,
    signal_word: sanitizeString(chemical.signal_word),
    signal_word_zh: sanitizeString(chemical.signal_word_zh),
    ghs_pictograms: pictograms,
    hazard_statements: hazardStatements,
    precautionary_statements: precautionaryStatements,
    primary_source: primarySource,
    // Which report was printed: kept for the record, not part of the fingerprint.
    primary_source_name: sanitizeString(chemical?.primary_source_name),
    primary_report_name: sanitizeString(chemical?.primary_report_name),
    primary_report_count: sanitizeString(chemical?.primary_report_count),
    retrieved_at: sanitizeString(chemical?.retrieved_at),
    classification_fingerprint: classificationFingerprint,
    // Whether the user had confirmed this classification or it was only the
    // default. Records saved before this field cannot tell, except that a
    // note was only ever kept with a confirmed choice.
    classification_confirmed: classificationConfirmed ?? Boolean(customNote),
    snapshot_kind: PRINT_JOB_SNAPSHOT_KIND,
    customNote,
    isPreparedSolution: Boolean(chemical?.isPreparedSolution),
    preparedSolution: sanitizePreparedSolution(chemical?.preparedSolution),
  };
}

function normalizeLabelQuantities(raw, items) {
  const normalized = {};
  const list = Array.isArray(items) ? items : [];

  list.forEach((item) => {
    const key = item?.cas_number;
    if (!key) return;
    const fallback = 1;
    const quantity = Number(raw?.[key]);
    normalized[key] = Number.isFinite(quantity)
      ? Math.max(1, Math.min(20, Math.round(quantity)))
      : fallback;
  });

  return normalized;
}

export function buildPrintTemplateRecord(name, labelConfig, customLabelFields) {
  const trimmed = typeof name === "string" ? name.trim().slice(0, 30) : "";
  if (!trimmed) return null;

  return {
    schemaVersion: PRINT_TEMPLATE_SCHEMA,
    id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: trimmed,
    labelConfig: normalizePrintLabelConfig(labelConfig),
    customLabelFields: normalizeCustomLabelFields(customLabelFields),
    createdAt: new Date().toISOString(),
  };
}

export function normalizePrintTemplate(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 30) : "";
  if (!name) return null;

  return {
    schemaVersion: PRINT_TEMPLATE_SCHEMA,
    id: sanitizeString(raw.id) || `tpl-${Date.now()}`,
    name,
    labelConfig: normalizePrintLabelConfig(raw.labelConfig),
    customLabelFields: normalizeCustomLabelFields(raw.customLabelFields),
    createdAt: sanitizeString(raw.createdAt) || new Date().toISOString(),
  };
}

function recentPrintKey(record) {
  const items = Array.isArray(record?.items) ? record.items : [];
  const casKey = items.map((item) => item.cas_number).join("|");
  const config = normalizePrintLabelConfig(record?.labelConfig);
  const fields = normalizeCustomLabelFields(record?.customLabelFields);
  return [
    casKey,
    config.labelPurpose,
    config.template,
    config.stockPreset,
    config.orientation,
    fields.date,
    fields.batchNumber,
  ].join("::");
}

export function buildPrintJobRecord({
  items,
  labelConfig,
  customLabelFields,
  labelQuantities,
  labProfile,
}) {
  const sanitizedItems = Array.isArray(items)
    ? items
        .map(sanitizeChemicalForPrintRecord)
        .filter((item) => item && item.cas_number)
    : [];

  if (sanitizedItems.length === 0) return null;

  const normalizedConfig = normalizePrintLabelConfig(labelConfig);
  const normalizedFields = normalizeCustomLabelFields(customLabelFields);
  const normalizedProfile = normalizeLabProfile(labProfile);
  const normalizedQuantities = normalizeLabelQuantities(
    labelQuantities,
    sanitizedItems,
  );
  const totalLabels = sanitizedItems.reduce(
    (sum, item) => sum + (normalizedQuantities[item.cas_number] || 1),
    0,
  );

  return {
    schemaVersion: PRINT_JOB_SCHEMA,
    id: `print-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    snapshotKind: PRINT_JOB_SNAPSHOT_KIND,
    requeryPolicy: PRINT_JOB_REQUERY_POLICY,
    items: sanitizedItems,
    labelConfig: normalizedConfig,
    customLabelFields: normalizedFields,
    labProfile: normalizedProfile,
    labelQuantities: normalizedQuantities,
    totalChemicals: sanitizedItems.length,
    totalLabels,
  };
}

export function normalizePrintJob(record) {
  if (!record || typeof record !== "object") return null;
  const items = Array.isArray(record.items)
    ? record.items
        .map((item) =>
          sanitizeChemicalForPrintRecord(item, { deriveFingerprint: false }),
        )
        .filter((item) => item && item.cas_number)
    : [];

  if (items.length === 0) return null;

  const mayBeIncomplete =
    record.mayBeIncomplete === true ||
    (!(Number(record.schemaVersion) >= PRINT_JOB_SCHEMA) &&
      items.length === LEGACY_PRINT_JOB_ITEM_LIMIT);

  return {
    schemaVersion: PRINT_JOB_SCHEMA,
    id: sanitizeString(record.id) || `print-${Date.now()}`,
    createdAt: sanitizeString(record.createdAt) || new Date().toISOString(),
    snapshotKind: PRINT_JOB_SNAPSHOT_KIND,
    requeryPolicy: PRINT_JOB_REQUERY_POLICY,
    items,
    labelConfig: normalizePrintLabelConfig(record.labelConfig),
    customLabelFields: normalizeCustomLabelFields(record.customLabelFields),
    labProfile: normalizeLabProfile(record.labProfile),
    labelQuantities: normalizeLabelQuantities(record.labelQuantities, items),
    totalChemicals: items.length,
    ...(mayBeIncomplete ? { mayBeIncomplete } : {}),
    totalLabels:
      Number(record.totalLabels) ||
      items.reduce(
        (sum, item) =>
          sum + (Number(record?.labelQuantities?.[item.cas_number]) || 1),
        0,
      ),
  };
}

/**
 * Rebuild the items of an earlier print from fresh lookup results. Each item
 * keeps the full fresh result and names the classification of that job in
 * `print_history_selection`, which applies to the reprint only: the choices
 * saved for these chemicals stay as they are.
 */
export function rehydrateHistoricalPrintItems(record, currentResults) {
  const snapshots = Array.isArray(record?.items) ? record.items : [];
  const currentByCas = new Map(
    (Array.isArray(currentResults) ? currentResults : [])
      .filter((item) => item?.cas_number)
      .map((item) => [item.cas_number, item]),
  );
  const items = [];
  const issues = [];

  snapshots.forEach((snapshot) => {
    const cas =
      sanitizeString(snapshot?.preparedSolution?.parentCas) ||
      sanitizeString(snapshot?.cas_number);
    const current = currentByCas.get(cas);
    if (!current?.found) {
      issues.push({ type: "historical-item-unavailable", cas });
      return;
    }

    const storedFingerprint = sanitizeString(
      snapshot?.classification_fingerprint,
    );
    let printHistorySelection = null;
    if (storedFingerprint) {
      const selectedIndex = listGhsClassifications(current).findIndex(
        (classification) =>
          getGhsClassificationFingerprint(classification) === storedFingerprint,
      );
      if (selectedIndex < 0) {
        issues.push({
          type: "historical-classification-changed",
          cas,
          classificationFingerprint: storedFingerprint,
        });
        return;
      }

      printHistorySelection = {
        selectedIndex,
        classificationFingerprint: storedFingerprint,
        note: sanitizeString(snapshot?.customNote),
        confirmed: snapshot?.classification_confirmed === true,
      };
    }

    let item = current;
    if (snapshot?.isPreparedSolution) {
      // The solvent is looked up again by the caller (its CAS is in
      // `currentResults`); without a fresh usable result the label prints
      // "Solvent hazards not included" instead of reusing stored hazards.
      const solventCas = sanitizeString(snapshot.preparedSolution?.solventCas);
      item = buildPreparedSolutionItem(current, snapshot.preparedSolution, {
        solventResult: solventCas ? currentByCas.get(solventCas) || null : null,
      });
      if (!item) {
        issues.push({ type: "historical-prepared-item-invalid", cas });
        return;
      }
    }

    items.push(
      printHistorySelection
        ? { ...item, print_history_selection: printHistorySelection }
        : item,
    );
  });

  if (issues.length > 0) {
    return { items: [], issues };
  }
  return { items, issues: [] };
}

export function mergeRecentPrints(records, nextRecord, limit = 10) {
  if (!nextRecord) return Array.isArray(records) ? records : [];
  const previous = Array.isArray(records) ? records : [];
  const dedupKey = recentPrintKey(nextRecord);
  return [
    nextRecord,
    // A reprint of what an incomplete record still holds is not that job.
    ...previous.filter(
      (record) => record.mayBeIncomplete || recentPrintKey(record) !== dedupKey,
    ),
  ].slice(0, limit);
}
