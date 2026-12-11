import { renderHook, act } from '@testing-library/react';
import useCustomGHS from '../useCustomGHS';
import { getGhsClassificationFingerprint } from '@/utils/selectedGhsClassification';

const CUSTOM_GHS_KEY = 'ghs_custom_settings';

const mockResult = {
  cas_number: '64-17-5',
  found: true,
  ghs_pictograms: [{ code: 'GHS02' }],
  hazard_statements: [{ code: 'H225', text_zh: '高度易燃' }],
  signal_word: 'Danger',
  signal_word_zh: '危險',
  primary_source: 'ECHA C&L Notifications Summary',
  primary_report_count: '236',
  other_classifications: [
    {
      pictograms: [{ code: 'GHS07' }],
      hazard_statements: [{ code: 'H302', text_zh: '吞食有害' }],
      signal_word: 'Warning',
      signal_word_zh: '警告',
      source: 'Vendor SDS Alternate',
      report_count: '8',
    },
  ],
  has_multiple_classifications: true,
};

describe('useCustomGHS', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts with empty settings', () => {
    const { result } = renderHook(() => useCustomGHS());
    expect(result.current.customGHSSettings).toEqual({});
  });

  it('resets invalid stored settings shape', () => {
    localStorage.setItem(CUSTOM_GHS_KEY, JSON.stringify(['not-a-settings-map']));
    const { result } = renderHook(() => useCustomGHS());

    expect(result.current.customGHSSettings).toEqual({});
    expect(localStorage.getItem(CUSTOM_GHS_KEY)).toBeNull();
    expect(result.current.getEffectiveClassification(mockResult).isCustom).toBe(false);
  });

  it('resets corrupted stored settings JSON', () => {
    localStorage.setItem(CUSTOM_GHS_KEY, '{broken json');

    const { result } = renderHook(() => useCustomGHS());

    expect(result.current.customGHSSettings).toEqual({});
    expect(localStorage.getItem(CUSTOM_GHS_KEY)).toBeNull();
  });

  it('getEffectiveClassification returns null for null result', () => {
    const { result } = renderHook(() => useCustomGHS());
    expect(result.current.getEffectiveClassification(null)).toBeNull();
  });

  it('getEffectiveClassification returns null for found=false', () => {
    const { result } = renderHook(() => useCustomGHS());
    expect(result.current.getEffectiveClassification({ found: false })).toBeNull();
  });

  it('getEffectiveClassification returns default (index 0) with isCustom=false', () => {
    const { result } = renderHook(() => useCustomGHS());
    const eff = result.current.getEffectiveClassification(mockResult);
    expect(eff.isCustom).toBe(false);
    expect(eff.customIndex).toBe(0);
    expect(eff.pictograms).toEqual([{ code: 'GHS02' }]);
    expect(eff.signal_word).toBe('Danger');
    expect(eff.source).toBe('ECHA C&L Notifications Summary');
    expect(eff.report_count).toBe('236');
  });

  it('getEffectiveClassification returns primary classification fields', () => {
    const { result } = renderHook(() => useCustomGHS());
    const eff = result.current.getEffectiveClassification(mockResult);
    expect(eff).toHaveProperty('pictograms');
    expect(eff).toHaveProperty('hazard_statements');
    expect(eff).toHaveProperty('signal_word');
    expect(eff).toHaveProperty('signal_word_zh');
  });

  it('setCustomClassification saves to localStorage', () => {
    const { result } = renderHook(() => useCustomGHS());
    act(() => result.current.setCustomClassification('64-17-5', 1, 'test note'));

    const saved = JSON.parse(localStorage.getItem(CUSTOM_GHS_KEY));
    expect(saved['64-17-5'].selectedIndex).toBe(1);
    expect(saved['64-17-5'].note).toBe('test note');
    expect(saved['64-17-5']).toHaveProperty('updatedAt');
  });

  it('persists a stable fingerprint with the selected classification', () => {
    const { result } = renderHook(() => useCustomGHS());
    const alternate = mockResult.other_classifications[0];

    act(() =>
      result.current.setCustomClassification(
        '64-17-5',
        1,
        'reviewed alternate',
        alternate,
      ),
    );

    const saved = JSON.parse(localStorage.getItem(CUSTOM_GHS_KEY));
    expect(saved['64-17-5']).toMatchObject({
      selectedIndex: 1,
      note: 'reviewed alternate',
      classificationFingerprint: getGhsClassificationFingerprint(alternate),
    });
  });

  it('getEffectiveClassification respects custom selectedIndex', () => {
    const { result } = renderHook(() => useCustomGHS());
    act(() => result.current.setCustomClassification('64-17-5', 1));

    const eff = result.current.getEffectiveClassification(mockResult);
    expect(eff.isCustom).toBe(true);
    expect(eff.customIndex).toBe(1);
    expect(eff.signal_word).toBe('Warning');
    expect(eff.pictograms).toEqual([{ code: 'GHS07' }]);
    expect(eff.source).toBe('Vendor SDS Alternate');
    expect(eff.report_count).toBe('8');
  });

  it('keeps asking about a position-only choice until it is confirmed', () => {
    localStorage.setItem(
      CUSTOM_GHS_KEY,
      JSON.stringify({ '64-17-5': { selectedIndex: 1, note: '' } }),
    );
    const { result } = renderHook(() => useCustomGHS());
    const effective = () =>
      result.current.getEffectiveClassification(mockResult);
    expect(effective()).toMatchObject({ isCustom: true, staleSelection: true });

    act(() => result.current.setCustomClassification('64-17-5', 1, 'a note'));
    expect(effective()).toMatchObject({ note: 'a note', staleSelection: true });

    act(() =>
      result.current.setCustomClassification(
        '64-17-5',
        1,
        'a note',
        mockResult.other_classifications[0],
      ),
    );
    expect(effective()).toMatchObject({ isCustom: true, staleSelection: false });
  });

  it('getEffectiveClassification falls back to default for out-of-range index', () => {
    const { result } = renderHook(() => useCustomGHS());
    act(() => result.current.setCustomClassification('64-17-5', 99));

    const eff = result.current.getEffectiveClassification(mockResult);
    expect(eff.isCustom).toBe(false);
    expect(eff.customIndex).toBe(0);
  });

  it('keeps a lost choice stale while its note is edited, until one is chosen', () => {
    const cas = '64-17-5';
    const alternate = mockResult.other_classifications[0];
    const updatedResult = {
      ...mockResult,
      other_classifications: [
        { ...alternate, hazard_statements: [{ code: 'H301' }] },
      ],
    };
    const { result } = renderHook(() => useCustomGHS());
    act(() =>
      result.current.setCustomClassification(cas, 1, 'supplier SDS', alternate),
    );

    expect(result.current.getEffectiveClassification(updatedResult)).toMatchObject({
      isCustom: false,
      staleSelection: true,
      staleNote: 'supplier SDS',
    });

    // The detail view edits the note without passing a classification.
    act(() => result.current.setCustomClassification(cas, 1, 'supplier SDS, 2026'));
    expect(result.current.getEffectiveClassification(updatedResult)).toMatchObject({
      staleSelection: true,
      staleNote: 'supplier SDS, 2026',
    });

    act(() =>
      result.current.setCustomClassification(
        cas,
        1,
        'supplier SDS, 2026',
        updatedResult.other_classifications[0],
      ),
    );
    expect(result.current.getEffectiveClassification(updatedResult)).toMatchObject({
      isCustom: true,
      customIndex: 1,
      staleSelection: false,
      note: 'supplier SDS, 2026',
    });
  });

  it('clearCustomClassification removes setting', () => {
    const { result } = renderHook(() => useCustomGHS());
    act(() => result.current.setCustomClassification('64-17-5', 1));
    expect(result.current.hasCustomClassification('64-17-5')).toBe(true);

    act(() => result.current.clearCustomClassification('64-17-5'));
    expect(result.current.hasCustomClassification('64-17-5')).toBe(false);
  });

  it('hasCustomClassification returns correct boolean', () => {
    const { result } = renderHook(() => useCustomGHS());
    expect(result.current.hasCustomClassification('64-17-5')).toBe(false);
    act(() => result.current.setCustomClassification('64-17-5', 0));
    expect(result.current.hasCustomClassification('64-17-5')).toBe(true);
  });
});
