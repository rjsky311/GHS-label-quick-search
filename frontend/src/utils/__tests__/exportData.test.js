import axios from 'axios';
import { saveAs } from 'file-saver';

jest.mock('axios');
jest.mock('file-saver');

// `sonner`'s toast is called for the user-facing error / info paths.
jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    info: jest.fn(),
  },
}));
import { toast } from 'sonner';

jest.mock('@/i18n', () => ({
  t: (key) => key,
  language: 'en',
}));
jest.mock('@/constants/ghs', () => ({
  API: 'http://test-api',
}));

import {
  exportToExcel,
  exportToCSV,
  escapeCsvCell,
  buildExportFilename,
  buildExportPreview,
  normalizeResultsForExport,
  resolveExportDataState,
} from '../exportData';
import { getExportScopeOptions, summarizeExportResults } from '../exportRows';
import {
  inventoryDataQualityFixtureResults,
} from '../testFixtures/inventoryDataQualityFixtures';

const mockResult = {
  cas_number: '64-17-5',
  name_en: 'Ethanol',
  name_zh: '乙醇',
  ghs_pictograms: [{ code: 'GHS02', name_zh: '易燃' }],
  hazard_statements: [{ code: 'H225', text_zh: '高度易燃液體和蒸氣' }],
  precautionary_statements: [
    { code: 'P210', text_zh: '遠離熱源。' },
    { code: 'P301+P310', text_zh: '如誤吞食：立即呼叫毒物中心。' },
  ],
  signal_word: 'Danger',
  signal_word_zh: '危險',
  found: true,
  primary_source: 'ECHA C&L Notifications Summary',
  primary_report_count: '120',
  retrieved_at: '2026-05-16T00:00:00Z',
  cache_hit: true,
  reference_links: [
    {
      label: 'Supplier SDS',
      url: 'https://example.com/sds',
      link_type: 'sds',
      source: 'manual',
    },
  ],
};

// Silence expected console.error/warn from the error paths.
let originalError, originalWarn;
beforeEach(() => {
  originalError = console.error;
  originalWarn = console.warn;
  console.error = jest.fn();
  console.warn = jest.fn();
});
afterEach(() => {
  console.error = originalError;
  console.warn = originalWarn;
});

describe('escapeCsvCell', () => {
  it('returns empty string for null / undefined', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });

  it('leaves safe values unchanged', () => {
    expect(escapeCsvCell('Ethanol')).toBe('Ethanol');
    expect(escapeCsvCell('64-17-5')).toBe('64-17-5'); // leading digit is safe
  });

  it('neutralizes formula-trigger prefixes', () => {
    expect(escapeCsvCell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
    expect(escapeCsvCell('+cmd|calc')).toBe(`'+cmd|calc`);
    expect(escapeCsvCell('-1+1')).toBe(`'-1+1`);
    expect(escapeCsvCell('@SUM(A1:A10)')).toBe(`'@SUM(A1:A10)`);
    // Tab leads with an apostrophe but does not need RFC 4180 quoting
    // (tab is not a CSV delimiter in our build — commas, quotes, CR,
    // and LF are the only characters that force quoting).
    expect(escapeCsvCell('\tmalicious')).toBe(`'\tmalicious`);
  });

  it('wraps values containing comma, quote, CR, or LF in quotes', () => {
    expect(escapeCsvCell('a, b')).toBe(`"a, b"`);
    expect(escapeCsvCell('a "b" c')).toBe(`"a ""b"" c"`);
    expect(escapeCsvCell('line1\nline2')).toBe(`"line1\nline2"`);
  });

  it('coerces non-string values to string', () => {
    expect(escapeCsvCell(42)).toBe('42');
    expect(escapeCsvCell(true)).toBe('true');
  });
});

describe('buildExportPreview', () => {
  it('builds localized headers and preview rows without exporting a file', () => {
    const preview = buildExportPreview([mockResult], { t: (key) => key });

    expect(preview.headers).toEqual([
      'export.cas',
      'export.nameEn',
      'export.nameZh',
      'export.ghs',
      'export.signalWord',
      'export.hazardStatements',
      'export.precautionaryStatements',
      'export.dataState',
      'export.printable',
      'export.reviewRequired',
      'export.reviewReasons',
      'export.reviewSignalCount',
      'export.primaryReviewAction',
      'export.primarySource',
      'export.reportCount',
      'export.retrievedAt',
      'export.cacheState',
      'export.referenceLinks',
      'export.sourceConflict',
      'export.missingChineseName',
      'export.multipleGhsStatus',
      'export.classificationSelection',
    ]);
    expect(preview.totalRows).toBe(1);
    expect(preview.previewRows).toBe(1);
    expect(preview.hiddenRows).toBe(0);
    expect(preview.summary).toEqual({
      total: 1,
      found: 1,
      ready: 1,
      needsReview: 0,
      unresolved: 0,
      upstreamError: 0,
    });
    expect(preview.rows[0].id).toBe('64-17-5-0');
    expect(preview.rows[0].cells[0]).toBe('64-17-5');
    expect(preview.rows[0].cells[1]).toBe('Ethanol');
    expect(preview.rows[0].cells[7]).toBe('export.dataStateRenderable');
    expect(preview.rows[0].cells[8]).toBe('export.yes');
    expect(preview.rows[0].cells[9]).toBe('export.no');
    expect(preview.rows[0].cells[10]).toBe('export.noReviewReasons');
    expect(preview.rows[0].cells[11]).toBe('0');
    expect(preview.rows[0].cells[12]).toBe('export.noReviewAction');
    expect(preview.rows[0].cells[13]).toBe('ECHA C&L Notifications Summary');

    const nite = buildExportPreview(
      [
        {
          ...mockResult,
          primary_source: null,
          primary_source_name: 'NITE-CMC',
          primary_report_name: 'Ethanol - FY2019 (Revised classification)',
        },
      ],
      { t: (key) => key },
    );
    // Same rule as the backend CSV/XLSX: publisher, then the report's name.
    expect(nite.rows[0].cells[13]).toBe(
      'NITE-CMC — Ethanol - FY2019 (Revised classification)',
    );
    expect(preview.rows[0].cells[14]).toBe('120');
    expect(preview.rows[0].cells[16]).toBe('export.cacheHit');
    expect(preview.rows[0].cells[17]).toBe('export.referenceCount');
    expect(preview.rows[0].cells[20]).toBe('export.multipleGhsNone');
  });

  it('limits preview rows and reports hidden rows', () => {
    const results = Array.from({ length: 7 }, (_, index) => ({
      ...mockResult,
      cas_number: `64-17-${index}`,
    }));

    const preview = buildExportPreview(results, {
      t: (key) => key,
      maxRows: 5,
    });

    expect(preview.totalRows).toBe(7);
    expect(preview.previewRows).toBe(5);
    expect(preview.hiddenRows).toBe(2);
    expect(preview.rows).toHaveLength(5);
  });

  it('does not preview English-only placeholders as Chinese names', () => {
    const preview = buildExportPreview(
      [
        {
          ...mockResult,
          name_en: 'Allyl Alcohol',
          name_zh: 'Allyl Alcohol',
        },
      ],
      { t: (key) => key }
    );

    expect(preview.rows[0].cells[1]).toBe('Allyl Alcohol');
    expect(preview.rows[0].cells[2]).toBe('');
  });

  it('preserves review reasons and multiple-GHS confirmation state in preview rows', () => {
    const preview = buildExportPreview(
      [
        {
          ...mockResult,
          name_zh: 'Ethanol',
          has_multiple_classifications: true,
          selected_classification_index: null,
          other_classifications: [
            { pictograms: [], hazard_statements: [], signal_word: 'Warning' },
          ],
        },
      ],
      { t: (key) => key },
    );

    expect(preview.rows[0].cells[9]).toBe('export.yes');
    expect(preview.rows[0].cells[10]).toContain(
      'dataQuality.issue.multipleClassifications',
    );
    expect(preview.rows[0].cells[10]).toContain(
      'dataQuality.issue.missingChineseName',
    );
    expect(preview.rows[0].cells[11]).toBe('2');
    expect(preview.rows[0].cells[12]).toBe('export.reviewActionConfirmMultipleGhs');
    expect(preview.rows[0].cells[19]).toBe('export.yes');
    expect(preview.rows[0].cells[20]).toBe('export.multipleGhsSystemSuggested');
  });

  it('marks text-only GHS rows as not printable and requiring pictogram review', () => {
    const preview = buildExportPreview(
      [
        {
          ...mockResult,
          cas_number: '100-00-5',
          name_en: 'Text-only GHS sample',
          name_zh: '文字型 GHS 樣品',
          ghs_pictograms: [],
          hazard_statements: [
            { code: 'H302', text_en: 'Harmful if swallowed.' },
          ],
          precautionary_statements: [
            { code: 'P264', text_en: 'Wash hands thoroughly after handling.' },
          ],
          signal_word: 'Warning',
          signal_word_zh: '警告',
        },
      ],
      { t: (key) => key },
    );

    expect(preview.summary).toEqual({
      total: 1,
      found: 1,
      ready: 0,
      needsReview: 1,
      unresolved: 0,
      upstreamError: 0,
    });
    expect(preview.rows[0].cells[7]).toBe('export.dataStateTextOnly');
    expect(preview.rows[0].cells[8]).toBe('export.no');
    expect(preview.rows[0].cells[9]).toBe('export.yes');
    expect(preview.rows[0].cells[10]).toContain(
      'dataQuality.issue.ghsTextNoPictograms',
    );
    expect(preview.rows[0].cells[12]).toBe('export.reviewActionReviewPictograms');
  });

  it('keeps rows printable when raw ghs_pictograms exist beside an empty pictograms array', () => {
    const preview = buildExportPreview(
      [
        {
          ...mockResult,
          pictograms: [],
          ghs_pictograms: [{ code: 'GHS05', name_zh: '腐蝕' }],
        },
      ],
      { t: (key) => key },
    );

    expect(preview.summary.ready).toBe(1);
    expect(preview.summary.needsReview).toBe(0);
    expect(preview.rows[0].cells[7]).toBe('export.dataStateRenderable');
    expect(preview.rows[0].cells[8]).toBe('export.yes');
  });

  it('previews every real-roster review reason without merging them into one generic state', () => {
    const needsReviewRows = getExportScopeOptions({
      allResults: inventoryDataQualityFixtureResults,
      visibleResults: inventoryDataQualityFixtureResults,
    }).find((option) => option.key === 'needs-review').results;
    const preview = buildExportPreview(needsReviewRows, {
      t: (key) => key,
      maxRows: 10,
    });
    const reviewReasonText = preview.rows.map((row) => row.cells[10]).join('; ');

    expect(preview.summary).toEqual({
      total: 6,
      found: 5,
      ready: 0,
      needsReview: 6,
      unresolved: 0,
      upstreamError: 1,
    });
    expect(reviewReasonText).toContain('dataQuality.issue.upstreamError');
    expect(reviewReasonText).toContain('dataQuality.issue.noGhsData');
    expect(reviewReasonText).toContain('dataQuality.issue.ghsTextNoPictograms');
    expect(reviewReasonText).toContain('dataQuality.issue.sourceConflict');
    expect(reviewReasonText).toContain(
      'dataQuality.issue.multipleClassifications',
    );
    expect(reviewReasonText).toContain('dataQuality.issue.missingChineseName');
  });
});

describe('summarizeExportResults', () => {
  it('counts ready, review, unresolved, and upstream rows for batch export decisions', () => {
    const ready = {
      ...mockResult,
      cas_number: '64-17-5',
      name_zh: '銋?',
    };
    const review = {
      ...mockResult,
      cas_number: '67-64-1',
      name_en: 'Acetone',
      name_zh: '',
      has_multiple_classifications: true,
      other_classifications: [{ signal_word: 'Warning', pictograms: [] }],
    };
    const unresolved = {
      cas_number: '999-99-9',
      found: false,
      error: 'Not found',
    };
    const upstream = {
      cas_number: '777-77-7',
      found: false,
      upstream_error: true,
      error: 'PubChem temporarily unavailable',
    };

    expect(summarizeExportResults([ready, review, unresolved, upstream])).toEqual({
      total: 4,
      found: 2,
      ready: 1,
      needsReview: 2,
      unresolved: 1,
      upstreamError: 1,
    });
  });

  it('keeps real-roster export states aligned with batch review buckets', () => {
    expect(summarizeExportResults(inventoryDataQualityFixtureResults)).toEqual({
      total: 8,
      found: 6,
      ready: 1,
      needsReview: 6,
      unresolved: 1,
      upstreamError: 1,
    });
  });
});

describe('getExportScopeOptions', () => {
  it('keeps ready, needs-review, and unresolved export scopes mutually clear', () => {
    const ready = {
      ...mockResult,
      cas_number: '64-17-5',
      name_zh: '乙醇',
    };
    const needsReview = {
      ...mockResult,
      cas_number: '67-64-1',
      name_en: 'Acetone',
      name_zh: '',
      has_multiple_classifications: true,
      other_classifications: [{ signal_word: 'Warning', pictograms: [] }],
    };
    const noGhs = {
      cas_number: '7732-18-5',
      name_en: 'Water',
      name_zh: '水',
      found: true,
      ghs_pictograms: [],
      hazard_statements: [],
    };
    const unresolved = {
      cas_number: '999-99-9',
      found: false,
      error: 'Not found',
    };
    const upstream = {
      cas_number: '777-77-7',
      found: false,
      upstream_error: true,
      error: 'PubChem temporarily unavailable',
    };

    const options = getExportScopeOptions({
      allResults: [ready, needsReview, noGhs, unresolved, upstream],
      visibleResults: [ready, needsReview],
    });

    const byKey = Object.fromEntries(
      options.map((option) => [option.key, option.results.map((row) => row.cas_number)]),
    );
    expect(byKey.ready).toEqual(['64-17-5']);
    expect(byKey['needs-review']).toEqual(['67-64-1', '7732-18-5', '777-77-7']);
    expect(byKey.unresolved).toEqual(['999-99-9']);
    expect(byKey.visible).toEqual(['64-17-5', '67-64-1']);
    expect(byKey.all).toEqual([
      '64-17-5',
      '67-64-1',
      '7732-18-5',
      '999-99-9',
      '777-77-7',
    ]);
  });

  it('routes the real-roster fixture into ready, needs-review, and unresolved scopes', () => {
    const options = getExportScopeOptions({
      allResults: inventoryDataQualityFixtureResults,
      visibleResults: inventoryDataQualityFixtureResults.slice(0, 3),
    });
    const byKey = Object.fromEntries(
      options.map((option) => [
        option.key,
        option.results.map((row) => row.cas_number),
      ]),
    );

    expect(byKey.ready).toEqual(['67-64-1']);
    expect(byKey['needs-review']).toEqual([
      '90-41-5',
      '84-65-1',
      '50-00-0',
      '100-00-5',
      '57-13-6',
      '75-21-8',
    ]);
    expect(byKey.unresolved).toEqual(['9999-99-9']);
    expect(byKey.visible).toEqual(['67-64-1', '90-41-5', '84-65-1']);
  });
});

describe('normalizeResultsForExport', () => {
  it('keeps trusted Chinese names and strips fake Chinese placeholders', () => {
    expect(
      normalizeResultsForExport([
        { name_en: 'Acetone', name_zh: '丙酮' },
        { name_en: 'Allyl Alcohol', name_zh: 'Allyl Alcohol' },
      ]).map((result) => result.name_zh)
    ).toEqual(['丙酮', '']);
  });
});

describe('resolveExportDataState', () => {
  const t = (key) => key;

  it('keeps renderable, text-only, no-GHS, upstream, and not-found states separate', () => {
    expect(resolveExportDataState(mockResult, t)).toBe('export.dataStateRenderable');
    expect(
      resolveExportDataState(
        {
          found: true,
          hazard_statements: [{ code: 'H315', text_en: 'Causes skin irritation.' }],
          ghs_pictograms: [],
        },
        t
      )
    ).toBe('export.dataStateTextOnly');
    expect(resolveExportDataState({ found: true }, t)).toBe('export.dataStateNoGhs');
    expect(resolveExportDataState({ upstream_error: true }, t)).toBe(
      'export.dataStateUpstreamError'
    );
    expect(resolveExportDataState({ found: false }, t)).toBe('export.dataStateNotFound');
  });
});

describe('buildExportFilename', () => {
  it('builds scope-aware export filenames', () => {
    expect(buildExportFilename('xlsx', { scopeKey: 'needs-review', count: 12 })).toBe(
      'ghs_batch_needs-review_12.xlsx'
    );
    expect(buildExportFilename('csv', { scopeKey: 'Ready Rows!', count: 3 })).toBe(
      'ghs_batch_ready-rows_3.csv'
    );
  });

  it('falls back to visible scope and safe xlsx extension', () => {
    expect(buildExportFilename('pdf', {})).toBe('ghs_batch_visible_0.xlsx');
  });
});

describe('exportToExcel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns immediately for empty results', async () => {
    await exportToExcel([]);
    expect(axios.post).not.toHaveBeenCalled();
    expect(saveAs).not.toHaveBeenCalled();
  });

  it('calls server endpoint and saves blob on success', async () => {
    const blob = new Blob(['test']);
    axios.post.mockResolvedValueOnce({ data: blob });

    await exportToExcel([mockResult]);

    expect(axios.post).toHaveBeenCalledWith(
      'http://test-api/export/xlsx',
      expect.objectContaining({
        results: [mockResult],
        format: 'xlsx',
        export_scope: 'visible',
        export_scope_label: 'Visible filtered',
        export_count: 1,
        source_total_count: 1,
        visible_count: 1,
      }),
      { responseType: 'blob' }
    );
    expect(saveAs).toHaveBeenCalledWith(blob, 'ghs_batch_visible_1.xlsx');
  });

  it('sends selected export scope metadata with the actual row count to the backend export endpoint', async () => {
    const blob = new Blob(['test']);
    axios.post.mockResolvedValueOnce({ data: blob });

    await exportToExcel([mockResult], {
      scopeKey: 'needs-review',
      scopeLabel: 'Needs review',
      count: 99,
      totalCount: 12,
      visibleCount: 4,
    });

    expect(axios.post).toHaveBeenCalledWith(
      'http://test-api/export/xlsx',
      expect.objectContaining({
        format: 'xlsx',
        export_scope: 'needs-review',
        export_scope_label: 'Needs review',
        export_count: 1,
        source_total_count: 12,
        visible_count: 4,
      }),
      { responseType: 'blob' }
    );
    expect(saveAs).toHaveBeenCalledWith(blob, 'ghs_batch_needs-review_1.xlsx');
  });

  it('sends normalized Chinese display names to the backend export endpoint', async () => {
    const blob = new Blob(['test']);
    axios.post.mockResolvedValueOnce({ data: blob });

    await exportToExcel([
      { ...mockResult, name_en: 'Allyl Alcohol', name_zh: 'Allyl Alcohol' },
    ]);

    expect(axios.post).toHaveBeenCalledWith(
      'http://test-api/export/xlsx',
      expect.objectContaining({
        results: [
          expect.objectContaining({
            name_en: 'Allyl Alcohol',
            name_zh: '',
          }),
        ],
        format: 'xlsx',
      }),
      { responseType: 'blob' }
    );
  });

  it('shows a toast error on server failure and does NOT emit a client-side file', async () => {
    axios.post.mockRejectedValueOnce(new Error('Server error'));

    await exportToExcel([mockResult]);

    // No client-side fallback: saveAs must not be called, and no
    // unsanitized xlsx is emitted. Only a user-facing error surfaces.
    expect(saveAs).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith('export.errorXlsx');
  });
});

describe('exportToCSV', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns immediately for empty results', async () => {
    await exportToCSV([]);
    expect(axios.post).not.toHaveBeenCalled();
  });

  it('calls server endpoint and saves blob on success', async () => {
    const blob = new Blob(['csv']);
    axios.post.mockResolvedValueOnce({ data: blob });

    await exportToCSV([mockResult]);

    expect(axios.post).toHaveBeenCalledWith(
      'http://test-api/export/csv',
      expect.objectContaining({
        format: 'csv',
        export_scope: 'visible',
        export_scope_label: 'Visible filtered',
        export_count: 1,
        source_total_count: 1,
        visible_count: 1,
      }),
      { responseType: 'blob' }
    );
    expect(saveAs).toHaveBeenCalledWith(blob, 'ghs_batch_visible_1.csv');
    // Happy path should not show a toast
    expect(toast.info).not.toHaveBeenCalled();
  });

  // Helper: capture the string content passed into `new Blob(...)`.
  // jsdom's Blob doesn't expose `.text()` synchronously, so we spy on
  // the constructor and collect the joined content from its first arg.
  function captureBlobContents() {
    let captured = null;
    const original = global.Blob;
    global.Blob = jest.fn(function (parts, opts) {
      const joined = Array.isArray(parts) ? parts.join('') : String(parts || '');
      captured = { content: joined, type: opts?.type || '' };
      // Return an object that passes the `instanceof Blob` check for
      // saveAs by reporting the type; real tests just check content.
      return { type: opts?.type || '', __mocked: true };
    });
    return {
      restore() {
        global.Blob = original;
      },
      get content() {
        return captured?.content ?? '';
      },
      get type() {
        return captured?.type ?? '';
      },
    };
  }

  it('falls back to a native CSV build on server error', async () => {
    axios.post.mockRejectedValueOnce(new Error('fail'));
    const capture = captureBlobContents();
    try {
      await exportToCSV([mockResult]);
    } finally {
      capture.restore();
    }

    expect(saveAs).toHaveBeenCalledTimes(1);
    expect(saveAs.mock.calls[0][1]).toBe('ghs_batch_visible_1.csv');
    expect(capture.type).toBe('text/csv;charset=utf-8');
    expect(toast.info).toHaveBeenCalledWith('export.csvFallbackHint');
  });

  it('client-side CSV fallback neutralizes formula injection in cells', async () => {
    axios.post.mockRejectedValueOnce(new Error('fail'));
    const hostile = {
      cas_number: '64-17-5',
      name_en: '=HYPERLINK("http://bad","click")',
      name_zh: '+cmd',
      signal_word: '@Danger',
      ghs_pictograms: null,
      hazard_statements: null,
    };

    const capture = captureBlobContents();
    try {
      await exportToCSV([hostile]);
    } finally {
      capture.restore();
    }

    const text = capture.content;
    // Dangerous prefixes must be neutralized. `=HYPERLINK(...)` also
    // gets CSV-quoted because it contains commas.
    expect(text).toContain("'=HYPERLINK");
    expect(text).toContain("'@Danger");
    expect(text).not.toContain("'+cmd");
    // BOM so Excel opens as UTF-8.
    expect(text.charCodeAt(0)).toBe(0xfeff);
  });

  it('handles result with null ghs_pictograms in fallback', async () => {
    axios.post.mockRejectedValueOnce(new Error('fail'));
    const noGhs = {
      cas_number: '999-99-9',
      ghs_pictograms: null,
      hazard_statements: null,
    };

    const capture = captureBlobContents();
    try {
      await exportToCSV([noGhs]);
    } finally {
      capture.restore();
    }

    const text = capture.content;
    expect(text).toContain('export.none');
    expect(text).toContain('export.noHazard');
  });

  // ── Precautionary statements column (v1.8 M0 PR-C) ──
  it('client-side CSV fallback includes precautionary statements column', async () => {
    axios.post.mockRejectedValueOnce(new Error('fail'));

    const capture = captureBlobContents();
    try {
      await exportToCSV([mockResult]);
    } finally {
      capture.restore();
    }

    const text = capture.content;
    // Header key for the new column (i18n mock returns keys as-is)
    expect(text).toContain('export.precautionaryStatements');
    // P-code values present
    expect(text).toContain('P210');
    expect(text).toContain('P301+P310');
  });

  it('client-side CSV fallback uses export.noPrecautionary when P-codes missing', async () => {
    axios.post.mockRejectedValueOnce(new Error('fail'));
    const noP = {
      cas_number: '7732-18-5',
      name_en: 'Water',
      name_zh: '水',
      ghs_pictograms: [],
      hazard_statements: [],
      precautionary_statements: [],
    };

    const capture = captureBlobContents();
    try {
      await exportToCSV([noP]);
    } finally {
      capture.restore();
    }

    const text = capture.content;
    expect(text).toContain('export.noPrecautionary');
  });

  it('client-side CSV fallback neutralizes formula injection inside P-code text', async () => {
    axios.post.mockRejectedValueOnce(new Error('fail'));
    const hostile = {
      cas_number: '64-17-5',
      name_en: 'x',
      name_zh: 'x',
      ghs_pictograms: [],
      hazard_statements: [],
      precautionary_statements: [
        // Whole cell value will be "P999: =HYPERLINK(...)" which does
        // NOT start with =, but ensures CSV escape handles the quote
        // character correctly.
        { code: 'P999', text_zh: '=HYPERLINK("http://bad")' },
      ],
    };

    const capture = captureBlobContents();
    try {
      await exportToCSV([hostile]);
    } finally {
      capture.restore();
    }

    const text = capture.content;
    // No raw unescaped HYPERLINK formula at the start of a cell
    expect(text).not.toMatch(/,=HYPERLINK/);
    expect(text).not.toMatch(/"=HYPERLINK/);
  });
});
