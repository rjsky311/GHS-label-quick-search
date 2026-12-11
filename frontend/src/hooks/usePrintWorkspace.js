import { useCallback, useEffect, useMemo, useState } from "react";
import {
  arePrintLabelConfigsEqual,
  DEFAULT_LABEL_CONFIG,
  normalizePrintLabelConfig,
} from "@/constants/labelStocks";
import useLabProfile from "@/hooks/useLabProfile";
import usePrintRecents from "@/hooks/usePrintRecents";
import usePrintTemplates from "@/hooks/usePrintTemplates";
import {
  fetchWorkspaceDocument,
  hasMeaningfulWorkspacePayload,
  saveWorkspaceDocument,
} from "@/utils/workspaceDocuments";
import {
  readJsonStorage,
  writeJsonStorage,
} from "@/utils/localStorageJson";
import {
  EMPTY_CUSTOM_LABEL_FIELDS,
  normalizeCustomLabelFields,
  normalizeLabProfile,
} from "@/utils/printStorage";

export const CUSTOM_FIELDS_KEY = "ghs_custom_label_fields";
const LAB_PROFILE_FIELDS = ["organization", "phone", "address"];

function loadCustomLabelFields() {
  return readJsonStorage(CUSTOM_FIELDS_KEY, { ...EMPTY_CUSTOM_LABEL_FIELDS }, {
    normalize: (value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? normalizeCustomLabelFields(value)
        : null,
    validate: Boolean,
  });
}

function persistCustomLabelFields(fields) {
  writeJsonStorage(CUSTOM_FIELDS_KEY, fields);
}

/**
 * The lab details and label fields a print-history job was printed with. A
 * lab name from the old label field belongs to the lab details. A job without
 * lab details keeps the saved ones: only a complete label prints them, and it
 * cannot print while they are missing.
 */
function readReprintDetails(record) {
  const { labName, ...customLabelFields } = normalizeCustomLabelFields(
    record.customLabelFields
  );
  const labProfile = normalizeLabProfile(record.labProfile);
  labProfile.organization = labProfile.organization || labName;
  return {
    customLabelFields,
    labProfile: hasMeaningfulWorkspacePayload(labProfile) ? labProfile : null,
  };
}

const isSameLabProfile = (first, second) =>
  LAB_PROFILE_FIELDS.every(
    (field) => (first?.[field] || "") === (second?.[field] || "")
  );

export default function usePrintWorkspace(adminKey = "") {
  const [labelConfig, setLabelConfigState] = useState(() =>
    normalizePrintLabelConfig(DEFAULT_LABEL_CONFIG)
  );
  const [savedCustomLabelFields, setSavedCustomLabelFields] = useState(() =>
    loadCustomLabelFields()
  );
  // Details of a loaded print-history job. They stand in for the saved ones
  // until `endReprint` and are never saved themselves.
  const [reprintDetails, setReprintDetails] = useState(null);
  const [labelQuantities, setLabelQuantities] = useState({});
  const { templates, saveTemplate: persistTemplate, deleteTemplate } = usePrintTemplates(adminKey);
  const {
    labProfile: savedLabProfile,
    setLabProfile: saveLabProfile,
    clearLabProfile: clearSavedLabProfile,
  } = useLabProfile(adminKey);
  const { recentPrints, addRecentPrint, clearRecentPrints } = usePrintRecents(adminKey);
  const customLabelFields = useMemo(
    () =>
      reprintDetails
        ? {
            ...savedCustomLabelFields,
            ...(reprintDetails.labProfile ? { labName: "" } : {}),
            ...reprintDetails.customLabelFields,
          }
        : savedCustomLabelFields,
    [reprintDetails, savedCustomLabelFields]
  );
  const labProfile = reprintDetails?.labProfile ?? savedLabProfile;
  const isReprintLabProfile = !isSameLabProfile(labProfile, savedLabProfile);

  const setLabelConfig = useCallback((nextConfig) => {
    setLabelConfigState((prev) => {
      const resolved =
        typeof nextConfig === "function" ? nextConfig(prev) : nextConfig;
      const normalized = normalizePrintLabelConfig(resolved);
      return arePrintLabelConfigsEqual(prev, normalized) ? prev : normalized;
    });
  }, []);

  const saveCustomLabelFields = useCallback((nextFields) => {
    setSavedCustomLabelFields((prev) => {
      const resolved =
        typeof nextFields === "function" ? nextFields(prev) : nextFields;
      const normalized = normalizeCustomLabelFields(resolved);
      persistCustomLabelFields(normalized);
      void saveWorkspaceDocument("print_custom_label_fields", normalized, adminKey).catch(() => {});
      return normalized;
    });
  }, [adminKey]);

  // The date and the batch number are independent, so an edit during a
  // reprint saves the edited field only, not that job's other one.
  const setCustomLabelFields = useCallback(
    (nextFields) => {
      if (!reprintDetails) {
        saveCustomLabelFields(nextFields);
        return;
      }
      const next = normalizeCustomLabelFields(
        typeof nextFields === "function"
          ? nextFields(customLabelFields)
          : nextFields
      );
      const edited = Object.fromEntries(
        Object.entries(next).filter(
          ([key, value]) => value !== customLabelFields[key]
        )
      );
      if (Object.keys(edited).length === 0) return;
      setReprintDetails(
        (prev) =>
          prev && {
            ...prev,
            customLabelFields: { ...prev.customLabelFields, ...edited },
          }
      );
      saveCustomLabelFields((saved) => ({ ...saved, ...edited }));
    },
    [customLabelFields, reprintDetails, saveCustomLabelFields]
  );

  // Organization, phone and address name one responsible party. An edit during
  // a reprint saves all three as shown, so two parties are never mixed. The
  // end of an IME composition reports the field even when nothing changed.
  const setLabProfile = useCallback(
    (nextProfile) => {
      const next =
        typeof nextProfile === "function" ? nextProfile(labProfile) : nextProfile;
      if (reprintDetails?.labProfile && isSameLabProfile(next, labProfile)) return;
      saveLabProfile(next);
      setReprintDetails((prev) => prev && { ...prev, labProfile: null });
    },
    [labProfile, reprintDetails, saveLabProfile]
  );

  const clearLabProfile = useCallback(() => {
    clearSavedLabProfile();
    setReprintDetails((prev) => prev && { ...prev, labProfile: null });
  }, [clearSavedLabProfile]);

  useEffect(() => {
    let cancelled = false;
    const localSnapshot = loadCustomLabelFields();

    async function syncFromBackend() {
      try {
        const remote = await fetchWorkspaceDocument("print_custom_label_fields", adminKey);
        const remoteFields = normalizeCustomLabelFields(remote?.payload);

        if (hasMeaningfulWorkspacePayload(remoteFields)) {
          if (!cancelled) {
            setSavedCustomLabelFields(remoteFields);
            persistCustomLabelFields(remoteFields);
          }
          return;
        }

        if (hasMeaningfulWorkspacePayload(localSnapshot)) {
          await saveWorkspaceDocument("print_custom_label_fields", localSnapshot, adminKey);
        }
      } catch {
        // Local fallback remains active if backend sync is unavailable.
      }
    }

    syncFromBackend();
    return () => {
      cancelled = true;
    };
  }, [adminKey]);

  const saveTemplate = useCallback(
    (name) => persistTemplate(name, labelConfig, customLabelFields),
    [persistTemplate, labelConfig, customLabelFields]
  );

  const loadTemplate = useCallback(
    (template) => {
      setLabelConfig(template?.labelConfig || DEFAULT_LABEL_CONFIG);
      saveCustomLabelFields(template?.customLabelFields || EMPTY_CUSTOM_LABEL_FIELDS);
      setReprintDetails((prev) => prev && { ...prev, customLabelFields: null });
    },
    [setLabelConfig, saveCustomLabelFields]
  );

  const loadRecentPrint = useCallback(
    (record) => {
      if (!record) return [];
      setLabelConfig(record.labelConfig || DEFAULT_LABEL_CONFIG);
      setReprintDetails(readReprintDetails(record));
      setLabelQuantities(record.labelQuantities || {});
      return Array.isArray(record.items) ? record.items : [];
    },
    [setLabelConfig]
  );

  const endReprint = useCallback(() => setReprintDetails(null), []);

  return {
    labelConfig,
    setLabelConfig,
    customLabelFields,
    setCustomLabelFields,
    labelQuantities,
    setLabelQuantities,
    templates,
    saveTemplate,
    deleteTemplate,
    loadTemplate,
    labProfile,
    isReprintLabProfile,
    setLabProfile,
    clearLabProfile,
    recentPrints,
    addRecentPrint,
    clearRecentPrints,
    loadRecentPrint,
    endReprint,
  };
}
