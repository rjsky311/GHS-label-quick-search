/**
 * Shared test fixtures for Phase 2 component tests.
 */

// Complete chemical with Danger signal word, 2 pictograms, multiple classifications
export const mockFoundResult = {
  cas_number: '64-17-5',
  cid: 702,
  name_en: 'Ethanol',
  name_zh: '乙醇',
  found: true,
  ghs_pictograms: [
    { code: 'GHS02', name_zh: '易燃' },
    { code: 'GHS07', name_zh: '刺激性' },
  ],
  hazard_statements: [
    { code: 'H225', text_zh: '高度易燃液體和蒸氣' },
    { code: 'H319', text_zh: '造成嚴重眼睛刺激' },
  ],
  precautionary_statements: [
    { code: 'P210', text_en: 'Keep away from heat.', text_zh: '遠離熱源。' },
    { code: 'P233', text_en: 'Keep container tightly closed.', text_zh: '保持容器密閉。' },
    { code: 'P301+P310', text_en: 'IF SWALLOWED: Immediately call a POISON CENTER.', text_zh: '如誤吞食：立即呼叫毒物中心。' },
  ],
  signal_word: 'Danger',
  signal_word_zh: '危險',
  other_classifications: [
    {
      pictograms: [{ code: 'GHS07', name_zh: '刺激性' }],
      hazard_statements: [{ code: 'H302', text_zh: '吞食有害' }],
      precautionary_statements: [
        { code: 'P264', text_en: 'Wash hands thoroughly after handling.', text_zh: '處理後徹底洗手。' },
      ],
      signal_word: 'Warning',
      signal_word_zh: '警告',
      source: 'ECHA C&L Notifications (source 2)',
    },
  ],
  has_multiple_classifications: true,
  // v1.8 M1 provenance
  primary_source: 'ECHA C&L Notifications Summary',
  primary_report_count: '236',
  retrieved_at: '2026-04-16T11:55:00Z',
  cache_hit: false,
};

// Not found result
export const mockNotFoundResult = {
  cas_number: '999-99-9',
  found: false,
  error: 'CAS number not found in PubChem',
};

// Found but no GHS hazard (Water)
export const mockNoHazardResult = {
  cas_number: '7732-18-5',
  cid: 962,
  name_en: 'Water',
  name_zh: '水',
  found: true,
  ghs_pictograms: [],
  hazard_statements: [],
  signal_word: null,
  signal_word_zh: null,
  other_classifications: [],
  has_multiple_classifications: false,
};

// Warning-level chemical (Acetone)
export const mockWarningResult = {
  cas_number: '67-64-1',
  cid: 180,
  name_en: 'Acetone',
  name_zh: '丙酮',
  found: true,
  ghs_pictograms: [{ code: 'GHS02', name_zh: '易燃' }],
  hazard_statements: [{ code: 'H225', text_zh: '高度易燃液體和蒸氣' }],
  signal_word: 'Warning',
  signal_word_zh: '警告',
  other_classifications: [],
  has_multiple_classifications: false,
};

/**
 * Creates a mock getEffectiveClassification function.
 * Returns classification data from the result object, or null for unfound results.
 */
export function createMockGetEffective(overrides = {}) {
  return jest.fn((result) => {
    if (!result || !result.found) return null;
    return {
      pictograms: result.ghs_pictograms || [],
      hazard_statements: result.hazard_statements || [],
      precautionary_statements: result.precautionary_statements || [],
      signal_word: result.signal_word,
      signal_word_zh: result.signal_word_zh,
      source: result.primary_source,
      report_count: result.primary_report_count,
      source_name: result.primary_source_name,
      report_name: result.primary_report_name,
      isCustom: false,
      customIndex: 0,
      note: '',
      ...overrides,
    };
  });
}
