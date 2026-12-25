import { render, screen, fireEvent, within } from '@testing-library/react';
import ResultsTable from '../ResultsTable';
import {
  mockFoundResult,
  mockNotFoundResult,
  mockNoHazardResult,
  mockWarningResult,
  createMockGetEffective,
} from '../../__fixtures__/testData';
import {
  inventoryDataQualityFixtureResults,
} from '../../utils/testFixtures/inventoryDataQualityFixtures';

// Mock GHSImage to a simple span
jest.mock('../GHSImage', () => {
  return function MockGHSImage(props) {
    return <span data-testid={`ghs-img-${props.code}`}>{props.code}</span>;
  };
});

// Mock sdsLinks with deterministic URLs
jest.mock('@/utils/sdsLinks', () => ({
  getPubChemSDSUrl: jest.fn((cid) => (cid ? `https://pubchem.example.com/${cid}` : null)),
}));

const defaultProps = {
  results: [mockFoundResult],
  totalCount: 1,
  resultFilter: 'all',
  onSetResultFilter: jest.fn(),
  advancedFilter: { minPictograms: 0, hCodeSearch: '', reviewIssueType: '' },
  onSetAdvancedFilter: jest.fn(),
  sortConfig: { key: null, direction: null },
  onRequestSort: jest.fn(),
  selectedForLabel: [],
  expandedOtherClassifications: {},
  onOpenLabelModal: jest.fn(),
  onPrintAllWithGhs: jest.fn(),
  onExportToExcel: jest.fn(),
  onExportToCSV: jest.fn(),
  onSelectAllForLabel: jest.fn(),
  onClearLabelSelection: jest.fn(),
  onToggleSelectForLabel: jest.fn(),
  isSelectedForLabel: jest.fn(() => false),
  onToggleFavorite: jest.fn(),
  isFavorited: jest.fn(() => false),
  getEffectiveClassification: createMockGetEffective(),
  onToggleOtherClassifications: jest.fn(),
  onSetCustomClassification: jest.fn(),
  onClearCustomClassification: jest.fn(),
  onViewDetail: jest.fn(),
  onOpenComparison: jest.fn(),
};

// Re-import the mock module to restore its mock implementation after clearAllMocks
const sdsLinks = require('@/utils/sdsLinks');

beforeEach(() => {
  jest.clearAllMocks();
  // Restore default mock implementations after clearAllMocks
  defaultProps.isSelectedForLabel = jest.fn(() => false);
  defaultProps.isFavorited = jest.fn(() => false);
  defaultProps.getEffectiveClassification = createMockGetEffective();
  // Restore sdsLinks mock implementation
  sdsLinks.getPubChemSDSUrl.mockImplementation((cid) => (cid ? `https://pubchem.example.com/${cid}` : null));
});

describe('ResultsTable', () => {
  describe('Header action buttons', () => {
    it('renders print label button with data-testid', () => {
      render(<ResultsTable {...defaultProps} />);
      expect(screen.getByTestId('print-label-btn')).toBeInTheDocument();
    });

    it('uses one notebook workbench shell for result actions and summary', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult, mockWarningResult]}
          totalCount={2}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(screen.getByTestId('results-table-shell')).toHaveClass(
        'results-workbench',
        'notebook-surface',
        'notebook-results-sheet',
        'rounded-md',
      );
      expect(screen.getByTestId('results-table-shell').className).not.toContain(
        'rounded-lg',
      );
      expect(screen.getByTestId('results-workbench-header')).toHaveClass(
        'notebook-results-header',
      );
      expect(screen.getByTestId('results-action-rail')).toHaveClass(
        'results-action-rail',
        'grid',
      );
      expect(screen.getByTestId('results-decision-guide')).toHaveClass(
        'notebook-note',
        'notebook-decision-strip',
      );
      expect(screen.getByTestId('results-workflow-summary')).toHaveClass(
        'notebook-results-summary-board',
        'notebook-workbench-divider',
      );
    });

    it('keeps result header copy on notebook theme tokens', () => {
      render(<ResultsTable {...defaultProps} />);

      expect(screen.getByTestId('results-title')).toHaveClass(
        'text-[hsl(var(--notebook-ink))]',
      );
      expect(screen.getByTestId('results-summary-copy')).toHaveClass(
        'text-[hsl(var(--notebook-muted-ink))]',
      );
    });

    it('keeps the result decision guide on notebook ink/action tokens', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult, mockWarningResult]}
          totalCount={2}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      const guide = screen.getByTestId('results-decision-guide');
      expect(within(guide).getByText('results.decisionGuideTitle')).toHaveClass(
        'text-[hsl(var(--notebook-ink))]',
      );
      expect(guide.querySelector('.text-blue-950')).not.toBeInTheDocument();
      for (const key of ['identity', 'verify', 'output']) {
        expect(
          screen.getByTestId(`results-decision-step-${key}`).querySelector('svg'),
        ).toHaveClass('text-[hsl(var(--notebook-action))]');
      }
    });

    it('uses notebook controls for result header actions', () => {
      render(<ResultsTable {...defaultProps} printAllWithGhsCount={1} />);

      expect(screen.getByTestId('print-label-btn')).toHaveClass(
        'notebook-control',
        'notebook-control-primary',
        'w-full',
        'sm:w-auto',
      );
      expect(screen.getByTestId('print-label-btn').className).not.toContain('bg-blue-700');
      expect(screen.getByTestId('print-all-with-ghs-btn')).toHaveClass(
        'notebook-control',
        'notebook-control-secondary'
      );
      expect(screen.getByTestId('export-xlsx-btn')).toHaveClass(
        'notebook-control',
        'notebook-control-secondary'
      );
      expect(screen.getByTestId('export-csv-btn')).toHaveClass(
        'notebook-control',
        'notebook-control-secondary'
      );
    });

    it('renders export Excel button', () => {
      render(<ResultsTable {...defaultProps} />);
      expect(screen.getByTestId('export-xlsx-btn')).toBeInTheDocument();
    });

    it('renders export CSV button', () => {
      render(<ResultsTable {...defaultProps} />);
      expect(screen.getByTestId('export-csv-btn')).toBeInTheDocument();
    });

    it('raises multiple GHS review ahead of output actions', () => {
      const onSetAdvancedFilter = jest.fn();

      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          totalCount={1}
          advancedFilter={{ minPictograms: 0, hCodeSearch: '', reviewIssueType: '' }}
          onSetAdvancedFilter={onSetAdvancedFilter}
          getEffectiveClassification={createMockGetEffective()}
        />,
      );

      const reviewGate = screen
        .getByTestId('results-multiple-ghs-review-title')
        .closest('.notebook-safety-gate');
      const actionRail = screen.getByTestId('results-action-rail');
      expect(reviewGate).not.toBeNull();
      expect(reviewGate).toHaveClass('notebook-safety-gate');
      expect(
        reviewGate.compareDocumentPosition(actionRail) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      fireEvent.click(screen.getByTestId('results-multiple-ghs-review-primary'));

      expect(onSetAdvancedFilter).toHaveBeenCalledWith({
        minPictograms: 0,
        hCodeSearch: '',
        reviewIssueType: 'multiple-classifications',
      });
    });

    it('clicking print label button calls onOpenLabelModal', () => {
      render(<ResultsTable {...defaultProps} />);
      fireEvent.click(screen.getByTestId('print-label-btn'));
      expect(defaultProps.onOpenLabelModal).toHaveBeenCalled();
    });

    it('clicking export Excel button calls onExportToExcel', () => {
      render(<ResultsTable {...defaultProps} />);
      fireEvent.click(screen.getByTestId('export-xlsx-btn'));
      expect(defaultProps.onExportToExcel).toHaveBeenCalled();
    });

    it('clicking export CSV button calls onExportToCSV', () => {
      render(<ResultsTable {...defaultProps} />);
      fireEvent.click(screen.getByTestId('export-csv-btn'));
      expect(defaultProps.onExportToCSV).toHaveBeenCalled();
    });

    it('print label button shows selection count badge when items selected', () => {
      render(
        <ResultsTable
          {...defaultProps}
          selectedForLabel={[mockFoundResult, mockWarningResult]}
        />
      );
      const printBtn = screen.getByTestId('print-label-btn');
      expect(within(printBtn).getByText('2')).toBeInTheDocument();
    });

    it('does not offer label selection when found results have no GHS hazard content', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockNoHazardResult]}
          selectedForLabel={[mockNoHazardResult]}
        />
      );

      expect(screen.getByTestId('print-label-btn')).toBeDisabled();
      expect(screen.queryByText('results.selectAll')).not.toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('still allows label selection for text-only GHS data without pictograms', () => {
      const textOnlyGhs = {
        ...mockNoHazardResult,
        cas_number: '50-00-0',
        name_en: 'Text-only hazard',
        hazard_statements: [{ code: 'H302', text_en: 'Harmful if swallowed.' }],
        signal_word: 'Warning',
      };

      render(
        <ResultsTable
          {...defaultProps}
          results={[textOnlyGhs]}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(screen.getByTestId('print-label-btn')).not.toBeDisabled();
      expect(screen.getByText('results.selectAll')).toBeInTheDocument();
      expect(screen.getByRole('checkbox')).toBeInTheDocument();
      expect(screen.getByTestId('ghs-data-no-pictograms-50-00-0')).toBeInTheDocument();
    });

    it('renders a compact first-time decision guide when results are usable', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} />);

      expect(screen.getByTestId('results-decision-guide')).toBeInTheDocument();
      expect(screen.getByText('results.decisionGuideTitle')).toBeInTheDocument();
      expect(screen.getByTestId('results-decision-step-identity')).toHaveTextContent(
        'results.decisionIdentity',
      );
      expect(screen.getByTestId('results-decision-step-verify')).toHaveTextContent(
        'results.decisionVerify',
      );
      expect(screen.getByTestId('results-decision-step-output')).toHaveTextContent(
        'results.decisionOutput',
      );
    });

    it('does not show the decision guide for not-found-only result sets', () => {
      render(<ResultsTable {...defaultProps} results={[mockNotFoundResult]} />);
      expect(screen.queryByTestId('results-decision-guide')).not.toBeInTheDocument();
    });

    it('renders a batch workflow summary for multi-row result sets', () => {
      const onSetAdvancedFilter = jest.fn();
      render(
        <ResultsTable
          {...defaultProps}
          results={[
            mockFoundResult,
            mockWarningResult,
            mockNoHazardResult,
            mockNotFoundResult,
          ]}
          totalCount={4}
          advancedFilter={{ minPictograms: 0, hCodeSearch: '', reviewIssueType: '' }}
          onSetAdvancedFilter={onSetAdvancedFilter}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(screen.getByTestId('results-workflow-summary')).toBeInTheDocument();
      expect(
        screen.getByTestId('results-workflow-summary-found-value')
      ).toHaveTextContent('3/4');
      expect(
        screen.getByTestId('results-workflow-summary-input-total-value')
      ).toHaveTextContent('4');
      expect(
        screen.getByTestId('results-workflow-summary-valid-unique-value')
      ).toHaveTextContent('4');
      expect(
        screen.getByTestId('results-workflow-summary-unresolved-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-label-ready-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-needs-review-value')
      ).toHaveTextContent('3');
      expect(
        screen.getByTestId('results-workflow-summary-export-value')
      ).toHaveTextContent('4');
      expect(screen.getByText('results.workflowSummaryTitle')).toBeInTheDocument();
      expect(
        screen.getByTestId('results-workflow-review-action-queue')
      ).toBeInTheDocument();
      expect(
        screen.getByTestId(
          'results-workflow-review-action-multiple-classifications',
        ),
      ).toHaveTextContent('results.reviewActionConfirmMultipleGhs');
      expect(
        screen.getByTestId('results-workflow-review-action-unresolved-search'),
      ).toHaveTextContent('results.reviewActionReportLookupGap');
      expect(screen.getByTestId('results-next-action')).toBeInTheDocument();
      expect(screen.getByTestId('results-next-action-eyebrow')).toHaveTextContent(
        'results.nextActionEyebrow'
      );
      expect(screen.getByTestId('results-next-action-title')).toHaveTextContent(
        'results.nextActionReviewTitle'
      );
      expect(screen.getByTestId('results-next-action-body')).toHaveTextContent(
        'results.nextActionReviewBody'
      );
      expect(screen.getByTestId('results-workflow-output-scope')).toHaveTextContent(
        'results.workflowOutputScope'
      );
      const reviewGate = screen
        .getByTestId('results-multiple-ghs-review-title')
        .closest('.notebook-safety-gate');
      expect(reviewGate).not.toBeNull();
      expect(reviewGate).toHaveClass('notebook-safety-gate');
      expect(
        screen.getByTestId('results-multiple-ghs-review-title')
      ).toHaveTextContent('results.multipleGhsReviewTitle');
      expect(
        screen.getByTestId('results-multiple-ghs-review-body')
      ).toHaveTextContent('results.multipleGhsReviewBody');
      expect(screen.getByTestId('results-multiple-ghs-review-body')).toHaveClass(
        'notebook-tone-warning',
      );
      expect(
        screen.getByTestId('results-multiple-ghs-review-body').className,
      ).not.toMatch(/text-amber-/);
      expect(screen.getByTestId('results-multiple-ghs-review-primary')).toHaveClass(
        'notebook-tone-warning',
      );
      expect(
        screen.getByTestId('results-multiple-ghs-review-primary').className,
      ).not.toMatch(/text-amber-/);
      expect(
        screen.queryByTestId('results-multiple-ghs-review-callout')
      ).not.toBeInTheDocument();
      for (const key of ['ready', 'review', 'blocked']) {
        expect(screen.getByTestId(`results-workflow-lane-${key}`)).toHaveClass(
          'nb-stat',
        );
        expect(screen.getByTestId(`results-workflow-lane-${key}`)).not.toHaveClass(
          'notebook-status-card',
          'notebook-control',
        );
      }
      for (const key of ['found', 'label-ready', 'needs-review', 'export']) {
        expect(screen.getByTestId(`results-workflow-summary-${key}`)).toHaveClass(
          'nb-stat',
        );
        expect(screen.getByTestId(`results-workflow-summary-${key}`)).not.toHaveClass(
          'notebook-status-card',
          'notebook-control',
        );
      }

      fireEvent.click(screen.getByTestId('results-multiple-ghs-review-primary'));

      expect(onSetAdvancedFilter).toHaveBeenCalledWith({
        minPictograms: 0,
        hCodeSearch: '',
        reviewIssueType: 'multiple-classifications',
      });
    });

    it('keeps upstream retry rows out of unresolved lookup counts', () => {
      const onSetAdvancedFilter = jest.fn();
      const upstreamResult = {
        ...mockNotFoundResult,
        cas_number: '75-21-8',
        upstream_error: true,
        error: 'PubChem temporarily unavailable',
      };

      render(
        <ResultsTable
          {...defaultProps}
          results={[mockWarningResult, mockNotFoundResult, upstreamResult]}
          totalCount={3}
          advancedFilter={{ minPictograms: 0, hCodeSearch: '', reviewIssueType: '' }}
          onSetAdvancedFilter={onSetAdvancedFilter}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(
        screen.getByTestId('results-workflow-summary-found-value')
      ).toHaveTextContent('1/3');
      expect(
        screen.getByTestId('results-workflow-summary-unresolved-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-needs-review-value')
      ).toHaveTextContent('2');
      expect(
        screen.getByTestId('results-workflow-review-action-upstream-error'),
      ).toHaveTextContent('results.reviewActionRetryUpstream');
      expect(
        screen.getByTestId('results-workflow-review-action-unresolved-search'),
      ).toHaveTextContent('results.reviewActionReportLookupGap');

      fireEvent.click(screen.getByTestId('results-next-action-primary'));

      expect(onSetAdvancedFilter).toHaveBeenCalledWith({
        minPictograms: 0,
        hCodeSearch: '',
        reviewIssueType: 'upstream-error',
      });
    });

    it('explains overlapping review signals separately from unique review rows', () => {
      const overlappingReviewResult = {
        ...mockWarningResult,
        cas_number: '100-00-5',
        name_en: '4-Nitrochlorobenzene',
        name_zh: '',
        source_conflict: true,
        has_multiple_classifications: true,
        other_classifications: [
          {
            pictograms: [{ code: 'GHS07' }],
            hazard_statements: [{ code: 'H302', text_en: 'Harmful if swallowed.' }],
            signal_word: 'Warning',
          },
        ],
      };

      render(
        <ResultsTable
          {...defaultProps}
          results={[overlappingReviewResult, mockWarningResult]}
          totalCount={2}
          advancedFilter={{ minPictograms: 0, hCodeSearch: '', reviewIssueType: '' }}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(
        screen.getByTestId('results-workflow-summary-needs-review-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-label-ready-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-review-signal-count')
      ).toHaveTextContent('results.workflowReviewSignalCount');
      expect(
        screen.getByTestId('results-workflow-review-signal-note')
      ).toHaveTextContent('results.workflowReviewSignalNote');
      expect(screen.getByTestId('results-workflow-review-signal-count')).toHaveClass(
        'notebook-tone-warning',
      );
      expect(screen.getByTestId('results-workflow-review-signal-count').className).not.toMatch(
        /text-amber-|bg-amber-|ring-amber-/,
      );
      expect(
        screen.getByTestId('results-workflow-review-action-source-conflict'),
      ).toHaveTextContent('results.reviewActionReviewSourceConflict');
      expect(
        screen.getByTestId('results-workflow-review-action-source-conflict').className,
      ).not.toMatch(/text-blue-|text-slate-|bg-blue-|bg-slate-/);
      expect(
        screen.getByTestId('results-workflow-review-action-multiple-classifications'),
      ).toHaveTextContent('results.reviewActionConfirmMultipleGhs');
      expect(
        screen.getByTestId('results-workflow-review-action-missing-chinese-name'),
      ).toHaveTextContent('results.reviewActionReportChineseName');
    });

    it('keeps real-roster review buckets and next actions separated in the batch summary', () => {
      const onSetAdvancedFilter = jest.fn();

      render(
        <ResultsTable
          {...defaultProps}
          results={inventoryDataQualityFixtureResults}
          totalCount={inventoryDataQualityFixtureResults.length}
          advancedFilter={{ minPictograms: 0, hCodeSearch: '', reviewIssueType: '' }}
          onSetAdvancedFilter={onSetAdvancedFilter}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(
        screen.getByTestId('results-workflow-summary-found-value')
      ).toHaveTextContent('6/8');
      expect(
        screen.getByTestId('results-workflow-summary-unresolved-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-label-ready-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-needs-review-value')
      ).toHaveTextContent('7');

      [
        ['upstream-error', 'results.reviewActionRetryUpstream'],
        ['unresolved-search', 'results.reviewActionReportLookupGap'],
        ['no-ghs-data', 'results.reviewActionReportNoGhs'],
        ['ghs-text-no-pictograms', 'results.reviewActionReviewPictograms'],
        ['source-conflict', 'results.reviewActionReviewSourceConflict'],
        ['multiple-classifications', 'results.reviewActionConfirmMultipleGhs'],
        ['missing-chinese-name', 'results.reviewActionReportChineseName'],
      ].forEach(([issueType, actionKey]) => {
        expect(
          screen.getByTestId(`results-workflow-review-action-${issueType}`)
        ).toHaveTextContent(actionKey);
      });

      fireEvent.click(screen.getByTestId('results-next-action-primary'));

      expect(onSetAdvancedFilter).toHaveBeenCalledWith({
        minPictograms: 0,
        hCodeSearch: '',
        reviewIssueType: 'upstream-error',
      });
    });

    it('includes batch input cleanup counts when available', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult, mockNotFoundResult]}
          totalCount={2}
          batchSummary={{
            inputCount: 5,
            acceptedCount: 2,
            duplicateCount: 2,
            invalidCount: 1,
            rehyphenatedCount: 1,
          }}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(
        screen.getByTestId('results-workflow-summary-input-total-value')
      ).toHaveTextContent('5');
      expect(
        screen.getByTestId('results-workflow-summary-valid-unique-value')
      ).toHaveTextContent('2');
      expect(
        screen.getByTestId('results-workflow-summary-rehyphenated-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-duplicate-ignored-value')
      ).toHaveTextContent('2');
      expect(
        screen.getByTestId('results-workflow-summary-invalid-rejected-value')
      ).toHaveTextContent('1');
    });

    it('shows the primary review reason and next action on rows needing review', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          totalCount={1}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(
        screen.getByTestId(
          `classification-state-${mockFoundResult.cas_number}`,
        ),
      ).toHaveTextContent('results.classificationStateSystemSuggested');
      expect(
        screen.getByTestId(
          `data-quality-next-action-${mockFoundResult.cas_number}`,
        ),
      ).toHaveTextContent('results.reviewActionConfirmMultipleGhs');
    });

    it('lets review action queue cards filter the batch table', () => {
      const onSetAdvancedFilter = jest.fn();
      render(
        <ResultsTable
          {...defaultProps}
          results={[
            mockFoundResult,
            mockWarningResult,
            mockNoHazardResult,
            mockNotFoundResult,
          ]}
          totalCount={4}
          advancedFilter={{ minPictograms: 0, hCodeSearch: '', reviewIssueType: '' }}
          onSetAdvancedFilter={onSetAdvancedFilter}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      fireEvent.click(
        screen.getByTestId('results-workflow-review-action-multiple-classifications'),
      );

      expect(onSetAdvancedFilter).toHaveBeenCalledWith({
        minPictograms: 0,
        hCodeSearch: '',
        reviewIssueType: 'multiple-classifications',
      });
    });

    it('lets the next-action CTA filter the highest-priority review rows', () => {
      const onSetAdvancedFilter = jest.fn();
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult, mockNoHazardResult, mockNotFoundResult]}
          totalCount={3}
          advancedFilter={{ minPictograms: 0, hCodeSearch: '', reviewIssueType: '' }}
          onSetAdvancedFilter={onSetAdvancedFilter}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      fireEvent.click(screen.getByTestId('results-next-action-primary'));

      expect(onSetAdvancedFilter).toHaveBeenCalledWith({
        minPictograms: 0,
        hCodeSearch: '',
        reviewIssueType: 'unresolved-search',
      });
    });

    it('uses the next action to print when a batch has only ready rows', () => {
      const onPrintAllWithGhs = jest.fn();
      const secondReady = {
        ...mockWarningResult,
        cas_number: '67-56-1',
        name_en: 'Methanol',
      };
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockWarningResult, secondReady]}
          totalCount={2}
          getEffectiveClassification={createMockGetEffective()}
          printAllWithGhsCount={2}
          onPrintAllWithGhs={onPrintAllWithGhs}
        />
      );

      expect(screen.getByTestId('results-next-action-title')).toHaveTextContent(
        'results.nextActionReadyTitle'
      );
      expect(
        screen.queryByTestId('results-multiple-ghs-review-callout')
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId('results-next-action-primary'));
      expect(onPrintAllWithGhs).toHaveBeenCalledTimes(1);
    });

    it('shows when filters reduce the visible batch scope', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult, mockWarningResult]}
          allResults={[
            mockFoundResult,
            mockWarningResult,
            mockNoHazardResult,
            mockNotFoundResult,
          ]}
          totalCount={4}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(
        screen.getByTestId('results-workflow-summary-found-value')
      ).toHaveTextContent('3/4');
      expect(
        screen.getByTestId('results-workflow-summary-label-ready-value')
      ).toHaveTextContent('1');
      expect(
        screen.getByTestId('results-workflow-summary-needs-review-value')
      ).toHaveTextContent('3');
      expect(screen.getByTestId('results-workflow-filtered-scope')).toHaveTextContent(
        'results.workflowFilteredScope'
      );
    });

    it('does not render the batch workflow summary for a single result', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} totalCount={1} />);
      expect(screen.queryByTestId('results-workflow-summary')).not.toBeInTheDocument();
    });
  });

  describe('Selection controls', () => {
    it('renders select all / deselect all when found results exist', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} />);
      expect(screen.getByText('results.selectAll')).toBeInTheDocument();
      expect(screen.getByText('results.deselectAll')).toBeInTheDocument();
    });

    it('does not render selection controls when no found results', () => {
      render(<ResultsTable {...defaultProps} results={[mockNotFoundResult]} />);
      expect(screen.queryByText('results.selectAll')).not.toBeInTheDocument();
    });

    it('clicking select all calls onSelectAllForLabel', () => {
      render(<ResultsTable {...defaultProps} />);
      fireEvent.click(screen.getByText('results.selectAll'));
      expect(defaultProps.onSelectAllForLabel).toHaveBeenCalled();
    });

    it('uses a notebook tool strip for label selection controls', () => {
      render(<ResultsTable {...defaultProps} />);

      expect(screen.getByTestId('results-label-selection-toolbar')).toHaveClass(
        'notebook-tool-tray',
        'notebook-compact-toolbar',
      );
      expect(screen.getByTestId('results-select-all-btn')).toHaveClass(
        'notebook-inline-action',
      );
      expect(screen.getByTestId('results-clear-selection-btn')).toHaveClass(
        'notebook-inline-action',
      );
    });
  });

  describe('Filter toolbar', () => {
    const renderMultiResults = () => {
      return render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult, mockWarningResult]}
          totalCount={2}
          getEffectiveClassification={createMockGetEffective()}
        />
      );
    };

    it('renders filter buttons when totalCount > 1', () => {
      renderMultiResults();
      expect(screen.getByText('filter.all')).toBeInTheDocument();
      expect(screen.getByText('filter.danger')).toBeInTheDocument();
      expect(screen.getByText('filter.warning')).toBeInTheDocument();
    });

    it('does not render filter toolbar when totalCount <= 1', () => {
      render(<ResultsTable {...defaultProps} totalCount={1} />);
      expect(screen.queryByText('filter.danger')).not.toBeInTheDocument();
    });

    it('clicking danger filter calls onSetResultFilter("danger")', () => {
      renderMultiResults();
      fireEvent.click(screen.getByText('filter.danger'));
      expect(defaultProps.onSetResultFilter).toHaveBeenCalledWith('danger');
    });

    it('renders H-code search input', () => {
      renderMultiResults();
      const hCodeInput = screen.getByPlaceholderText('filter.hCodePlaceholder');
      expect(hCodeInput).toBeInTheDocument();
    });

    it('uses notebook field tokens for the H-code search control', () => {
      renderMultiResults();

      const hCodeInput = screen.getByTestId('results-hcode-filter-input');
      expect(screen.getByTestId('results-hcode-filter-shell')).toHaveClass(
        'relative',
        'ml-1',
      );
      expect(screen.getByTestId('results-hcode-filter-icon')).toHaveClass(
        'text-[hsl(var(--notebook-muted-ink))]',
      );
      expect(hCodeInput).toHaveClass(
        'notebook-field',
        'text-[hsl(var(--notebook-ink))]',
      );
      expect(hCodeInput.className).not.toContain('text-slate-950');
      expect(hCodeInput.className).not.toContain('placeholder-slate-400');
      expect(hCodeInput.className).not.toContain('focus:ring-blue-500');
    });
  });

  describe('Found result rows', () => {
    it('uses notebook row cards and filter chips without losing responsive row classes', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult, mockWarningResult]}
          totalCount={2}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(screen.getByTestId('results-filter-toolbar')).toHaveClass(
        'notebook-tool-tray',
        'notebook-compact-toolbar',
      );
      expect(screen.getByTestId('result-filter-all')).toHaveClass('notebook-chip-action');
      expect(screen.getByTestId('result-row-0')).toHaveClass(
        'notebook-result-row',
        'block',
        'md:table-row'
      );
      expect(screen.getByTestId('detail-btn-0')).toHaveClass(
        'notebook-inline-action',
        'whitespace-nowrap'
      );
      expect(screen.getByTestId('sds-btn-0')).toHaveClass(
        'notebook-inline-action',
        'whitespace-nowrap'
      );
    });

    it('uses notebook tone colors for result row identity text and table headers', () => {
      render(<ResultsTable {...defaultProps} />);

      expect(screen.getByText('64-17-5')).toHaveClass('notebook-tone-action');
      expect(screen.getByText('64-17-5').className).not.toMatch(/text-blue-/);
      expect(screen.getByText('Ethanol')).toHaveClass('notebook-tone-ink');
      expect(screen.getByText('Ethanol').className).not.toMatch(/text-slate-/);
      expect(screen.getByText('乙醇')).toHaveClass('notebook-tone-muted');
      expect(screen.getByText('乙醇').className).not.toMatch(/text-slate-/);

      expect(screen.getByText('results.colSelect').closest('th')).toHaveClass(
        'notebook-tone-muted',
      );
      expect(
        screen.getByText('results.colSelect').closest('th')?.className,
      ).not.toMatch(/text-slate-/);
    });

    it('keeps the results readable on narrow screens without a desktop-only minimum table width', () => {
      render(<ResultsTable {...defaultProps} />);

      expect(screen.getByTestId('results-table-scroll')).toHaveClass(
        'overflow-visible',
      );
      expect(screen.getByTestId('results-table')).toHaveClass(
        'min-w-0',
        'md:min-w-[1120px]',
      );
      expect(screen.getByTestId('result-row-0')).toHaveClass(
        'block',
        'md:table-row',
      );
      expect(screen.getByTestId('detail-btn-0')).toHaveClass(
        'whitespace-nowrap',
      );
      expect(screen.getByTestId('sds-btn-0')).toHaveClass('whitespace-nowrap');
    });

    it('renders CAS number', () => {
      render(<ResultsTable {...defaultProps} />);
      expect(screen.getByText('64-17-5')).toBeInTheDocument();
    });

    it('renders English name', () => {
      render(<ResultsTable {...defaultProps} />);
      expect(screen.getByText('Ethanol')).toBeInTheDocument();
    });

    it('renders Chinese name when present', () => {
      render(<ResultsTable {...defaultProps} />);
      expect(screen.getByText('乙醇')).toBeInTheDocument();
    });

    it('shows a row-level correction link when the trusted Chinese name is missing', () => {
      const missingChineseName = {
        ...mockFoundResult,
        cas_number: '107-18-6',
        name_en: 'Allyl Alcohol',
        name_zh: 'Allyl Alcohol',
        name: 'Allyl Alcohol',
        has_multiple_classifications: false,
        other_classifications: [],
      };

      render(
        <ResultsTable
          {...defaultProps}
          results={[missingChineseName]}
          getEffectiveClassification={createMockGetEffective()}
        />,
      );

      const link = screen.getByTestId(
        'data-quality-link-missing-chinese-name-107-18-6',
      );
      const url = new URL(link.getAttribute('href'));
      expect(link).toHaveTextContent('dataQuality.issue.missingChineseName');
      expect(url.searchParams.get('title')).toBe(
        'Missing trusted Chinese name: 107-18-6',
      );
      expect(url.searchParams.get('body')).toContain(
        '- English name: Allyl Alcohol',
      );
    });

    it('opens the in-app correction dialog handler while preserving fallback href', () => {
      const onOpenDataCorrection = jest.fn();
      const missingChineseName = {
        ...mockFoundResult,
        cas_number: '107-18-6',
        name_en: 'Allyl Alcohol',
        name_zh: 'Allyl Alcohol',
        name: 'Allyl Alcohol',
        has_multiple_classifications: false,
        other_classifications: [],
      };

      render(
        <ResultsTable
          {...defaultProps}
          results={[missingChineseName]}
          getEffectiveClassification={createMockGetEffective()}
          onOpenDataCorrection={onOpenDataCorrection}
        />,
      );

      const link = screen.getByTestId(
        'data-quality-link-missing-chinese-name-107-18-6',
      );
      expect(link.getAttribute('href')).toContain('data-correction.yml');
      fireEvent.click(link);
      expect(onOpenDataCorrection).toHaveBeenCalledWith(
        expect.objectContaining({
          issueType: 'missing-chinese-name',
          payload: expect.objectContaining({
            issue_type: 'missing-chinese-name',
            cas_number: '107-18-6',
          }),
        }),
      );
    });

    it('renders GHS pictograms via mocked GHSImage', () => {
      render(<ResultsTable {...defaultProps} />);
      expect(screen.getByTestId('ghs-img-GHS02')).toBeInTheDocument();
      expect(screen.getByTestId('ghs-img-GHS07')).toBeInTheDocument();
    });

    it('renders detail button that calls onViewDetail', () => {
      render(<ResultsTable {...defaultProps} />);
      fireEvent.click(screen.getByTestId('detail-btn-0'));
      expect(defaultProps.onViewDetail).toHaveBeenCalledWith(mockFoundResult);
    });

    it('keeps action buttons horizontally readable', () => {
      render(<ResultsTable {...defaultProps} />);

      expect(screen.getByTestId('detail-btn-0')).toHaveClass(
        'whitespace-nowrap',
      );
      expect(screen.getByTestId('sds-btn-0')).toHaveClass('whitespace-nowrap');
    });

    it('renders SDS link when cid is present', () => {
      render(
        <ResultsTable
          {...defaultProps}
          getEffectiveClassification={createMockGetEffective()}
        />
      );
      expect(screen.getByTestId('sds-btn-0')).toBeInTheDocument();
    });

    it('checkbox calls onToggleSelectForLabel when clicked', () => {
      render(
        <ResultsTable
          {...defaultProps}
          getEffectiveClassification={createMockGetEffective()}
        />
      );
      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);
      expect(defaultProps.onToggleSelectForLabel).toHaveBeenCalledWith(mockFoundResult);
    });

    it('favorite button calls onToggleFavorite when clicked', () => {
      render(<ResultsTable {...defaultProps} />);
      fireEvent.click(screen.getByTestId('favorite-btn-0'));
      expect(defaultProps.onToggleFavorite).toHaveBeenCalledWith(mockFoundResult);
    });
  });

  describe('Not-found result rows', () => {
    it('renders error text for not-found result', () => {
      render(<ResultsTable {...defaultProps} results={[mockNotFoundResult]} />);
      expect(screen.getByText('CAS number not found in PubChem')).toBeInTheDocument();
    });

    it('renders a structured correction link for unresolved lookups', () => {
      render(<ResultsTable {...defaultProps} results={[mockNotFoundResult]} />);

      const link = screen.getByTestId(
        'data-quality-link-unresolved-search-999-99-9',
      );
      const url = new URL(link.getAttribute('href'));
      expect(link).toHaveTextContent('dataQuality.issue.unresolvedSearch');
      expect(url.searchParams.get('title')).toBe(
        'Unresolved lookup: 999-99-9',
      );
      expect(url.searchParams.get('issue_type')).toBe('Chemical identity or alias');
      expect(url.searchParams.get('cas_number')).toBe('999-99-9');
      expect(url.searchParams.get('body')).toContain(
        '- Issue key: unresolved-search',
      );
      expect(url.searchParams.get('current_output')).toContain(
        'could not resolve this lookup',
      );
      expect(url.searchParams.get('expected_output')).toContain(
        'reviewed CAS/name mapping',
      );
    });

    it('does not render checkbox for not-found result', () => {
      render(<ResultsTable {...defaultProps} results={[mockNotFoundResult]} />);
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('does not render detail button for not-found result', () => {
      render(<ResultsTable {...defaultProps} results={[mockNotFoundResult]} />);
      expect(screen.queryByTestId('detail-btn-0')).not.toBeInTheDocument();
    });
  });

  describe('GHS data availability (v1.8 M2)', () => {
    // mockNoHazardResult has no pictograms, no H-codes, no P-codes, no signal word.
    // Per M2 contract, that is "PubChem has no GHS classification data for this
    // CAS" rather than "this chemical is safe" — so we show the new warning
    // instead of the misleading "No hazard label" string.
    it('renders "no GHS classification" warning when no GHS data at all', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockNoHazardResult]}
          getEffectiveClassification={createMockGetEffective()}
        />
      );
      expect(screen.getByText('results.noGhsDataAvailable')).toBeInTheDocument();
      expect(screen.getByText('results.noGhsDataHint')).toBeInTheDocument();
      expect(
        screen.getByTestId(`no-ghs-data-${mockNoHazardResult.cas_number}`)
      ).toBeInTheDocument();
      expect(
        screen.getByTestId(`data-quality-link-no-ghs-data-${mockNoHazardResult.cas_number}`)
      ).toHaveTextContent('dataQuality.issue.noGhsData');
    });

    it('shows a text-only GHS state when the classification has H/signal data but no pictograms', () => {
      // Has H-codes and signal word but no pictogram. This is a real GHS record
      // that the pictogram visual can't render, not a no-hazard result.
      const signalOnly = {
        ...mockNoHazardResult,
        cas_number: '100-00-1',
        hazard_statements: [{ code: 'H225', text_zh: 'x' }],
        signal_word: 'Danger',
        signal_word_zh: '危險',
      };
      render(
        <ResultsTable
          {...defaultProps}
          results={[signalOnly]}
          getEffectiveClassification={createMockGetEffective()}
        />
      );
      expect(screen.queryByText('results.noGhsDataAvailable')).not.toBeInTheDocument();
      expect(
        screen.queryByTestId(`no-ghs-data-${signalOnly.cas_number}`)
      ).not.toBeInTheDocument();
      expect(screen.getByText('results.ghsDataNoPictograms')).toBeInTheDocument();
      expect(screen.getByText('results.ghsDataNoPictogramsHint')).toBeInTheDocument();
      expect(
        screen.getByTestId(`ghs-data-no-pictograms-${signalOnly.cas_number}`)
      ).toBeInTheDocument();
      expect(
        screen.getByTestId(`data-quality-link-ghs-text-no-pictograms-${signalOnly.cas_number}`)
      ).toHaveTextContent('dataQuality.issue.ghsTextNoPictograms');
    });

    it('shows a text-only GHS state when H/P/signal exist but nothing has pictograms (Codex PR #10 regression)', () => {
      // Codex caught that hasRenderableGhsVisual was treating
      // `other_classifications.length > 0` as renderable even when
      // those alternate classifications had no pictograms.
      //
      // Scenario:
      //   - found = true
      //   - primary has no pictograms
      //   - other_classifications has entries, but none have pictograms
      //   - there ARE hazard_statements + signal_word
      //
      // Expected: no "no GHS data" warning (there IS GHS data), no empty
      // pictogram block, and a distinct text-only GHS state.
      const noPicsAnywhere = {
        ...mockNoHazardResult,
        cas_number: '300-00-3',
        ghs_pictograms: [],
        hazard_statements: [{ code: 'H302', text_zh: 'x' }],
        signal_word: 'Warning',
        signal_word_zh: '警告',
        other_classifications: [
          {
            pictograms: [],
            hazard_statements: [{ code: 'H302', text_zh: 'x' }],
            signal_word: 'Warning',
          },
        ],
      };
      render(
        <ResultsTable
          {...defaultProps}
          results={[noPicsAnywhere]}
          getEffectiveClassification={createMockGetEffective()}
        />
      );
      // Not the "no GHS data" warning: there IS GHS data.
      expect(screen.queryByText('results.noGhsDataAvailable')).not.toBeInTheDocument();
      expect(
        screen.queryByTestId(`no-ghs-data-${noPicsAnywhere.cas_number}`)
      ).not.toBeInTheDocument();
      expect(screen.getByText('results.ghsDataNoPictograms')).toBeInTheDocument();
      expect(screen.getByText('results.ghsDataNoPictogramsHint')).toBeInTheDocument();
      expect(
        screen.getByTestId(`ghs-data-no-pictograms-${noPicsAnywhere.cas_number}`)
      ).toBeInTheDocument();
    });

    it('custom override that selects an alternate classification with H-codes suppresses the warning', () => {
      // Raw result has no GHS data. But the custom override points at an
      // alternate classification that DOES have H-codes. The warning must
      // follow the effective classification, not the raw one.
      const emptyRaw = {
        ...mockNoHazardResult,
        cas_number: '200-00-2',
        other_classifications: [
          {
            pictograms: [],
            hazard_statements: [{ code: 'H302', text_zh: 'x' }],
            signal_word: 'Warning',
          },
        ],
      };
      // Override getEffectiveClassification to return the alternate shape
      const overrideEffective = jest.fn(() => ({
        pictograms: [],
        hazard_statements: [{ code: 'H302', text_zh: 'x' }],
        precautionary_statements: [],
        signal_word: 'Warning',
        isCustom: true,
        customIndex: 1,
      }));
      render(
        <ResultsTable
          {...defaultProps}
          results={[emptyRaw]}
          getEffectiveClassification={overrideEffective}
        />
      );
      expect(screen.queryByText('results.noGhsDataAvailable')).not.toBeInTheDocument();
      expect(
        screen.queryByTestId(`no-ghs-data-${emptyRaw.cas_number}`)
      ).not.toBeInTheDocument();
    });

    it('custom override that selects an empty classification DOES show the warning (regression: effective really drives it)', () => {
      // Raw result has pictograms (so without custom override, normal
      // visual would render). Custom override points at an empty classification.
      // The warning must follow the override, proving the helper runs on
      // effective rather than raw.
      const overrideEffective = jest.fn(() => ({
        pictograms: [],
        hazard_statements: [],
        precautionary_statements: [],
        signal_word: null,
        isCustom: true,
        customIndex: 2,
      }));
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={overrideEffective}
        />
      );
      expect(screen.getByText('results.noGhsDataAvailable')).toBeInTheDocument();
      expect(
        screen.getByTestId(`no-ghs-data-${mockFoundResult.cas_number}`)
      ).toBeInTheDocument();
    });

    it('cache tooltip uses the with-age key when retrieved_at is present', () => {
      const cached = {
        ...mockFoundResult,
        cache_hit: true,
        retrieved_at: '2026-04-16T11:55:00Z',
      };
      render(<ResultsTable {...defaultProps} results={[cached]} />);
      // i18n mock returns keys verbatim — assert which key was selected.
      const cacheBadge = screen.getByText('results.cacheBadge').closest('span');
      expect(cacheBadge.getAttribute('title')).toBe(
        'detail.provenanceCacheTooltipWithAge'
      );
    });

    it('cache tooltip falls back to static key when retrieved_at is absent', () => {
      const cached = {
        ...mockFoundResult,
        cache_hit: true,
        retrieved_at: null,
      };
      render(<ResultsTable {...defaultProps} results={[cached]} />);
      const cacheBadge = screen.getByText('results.cacheBadge').closest('span');
      expect(cacheBadge.getAttribute('title')).toBe(
        'detail.provenanceCacheTooltip'
      );
    });
  });

  describe('Sort columns', () => {
    it('clicking CAS column header calls onRequestSort("cas_number")', () => {
      render(<ResultsTable {...defaultProps} />);
      const casHeader = screen.getByRole('button', { name: /results\.colCAS/ });
      expect(casHeader.closest('th')).toHaveAttribute('aria-sort', 'none');
      fireEvent.click(casHeader);
      expect(defaultProps.onRequestSort).toHaveBeenCalledWith('cas_number');
    });

    it('clicking Name column header calls onRequestSort("name")', () => {
      render(<ResultsTable {...defaultProps} />);
      const nameHeader = screen.getByRole('button', { name: /results\.colName/ });
      fireEvent.click(nameHeader);
      expect(defaultProps.onRequestSort).toHaveBeenCalledWith('name');
    });

    it('clicking Signal Word header calls onRequestSort("signal_word")', () => {
      render(<ResultsTable {...defaultProps} />);
      const swHeader = screen.getByRole('button', {
        name: /results\.colSignalWord/,
      });
      fireEvent.click(swHeader);
      expect(defaultProps.onRequestSort).toHaveBeenCalledWith('signal_word');
    });

    it('marks the sorted column with aria-sort', () => {
      render(
        <ResultsTable
          {...defaultProps}
          sortConfig={{ key: 'name', direction: 'desc' }}
        />
      );
      expect(
        screen.getByRole('button', { name: /results\.colName/ }).closest('th')
      ).toHaveAttribute('aria-sort', 'descending');
    });
  });

  describe('Other classifications toggle', () => {
    it('shows toggle button when result has multiple classifications', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} />);
      expect(screen.getByText(/results\.otherClassifications/)).toBeInTheDocument();
      expect(
        screen.getByTestId(`data-quality-action-multiple-classifications-${mockFoundResult.cas_number}`)
      ).toHaveTextContent('dataQuality.issue.multipleClassifications');
    });

    it('clicking the multiple-classifications review chip expands alternatives', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} />);

      fireEvent.click(
        screen.getByTestId(
          `data-quality-action-multiple-classifications-${mockFoundResult.cas_number}`,
        ),
      );

      expect(defaultProps.onToggleOtherClassifications).toHaveBeenCalledWith(
        mockFoundResult.cas_number,
      );
    });

    it('renders expanded classifications as compact cards without status-dot clutter', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          expandedOtherClassifications={{
            [mockFoundResult.cas_number]: true,
          }}
        />
      );

      const expanded = screen.getByTestId(
        `other-classifications-${mockFoundResult.cas_number}`,
      );
      expect(expanded).toHaveClass('rounded-md');
      expect(expanded).not.toHaveClass('border-l-2');
      expect(within(expanded).getByText('results.alternateClassification')).toBeInTheDocument();
      expect(within(expanded).getByText('results.setAsPrimary')).toBeInTheDocument();
      expect(within(expanded).getByTestId('ghs-img-GHS07')).toBeInTheDocument();
    });

    it('shows how each alternate differs from the current primary classification', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          expandedOtherClassifications={{
            [mockFoundResult.cas_number]: true,
          }}
        />
      );

      const cas = mockFoundResult.cas_number;
      expect(
        screen.getByTestId(`other-classifications-hint-${cas}`),
      ).toHaveTextContent('results.otherClassificationsCompareHint');
      // Primary has H225 + H319; alternate 2 has H302 only.
      expect(
        screen.getByTestId(`other-classification-diff-added-${cas}-1`),
      ).toHaveTextContent('results.classificationDiffAdded');
      expect(
        screen.getByTestId(`other-classification-diff-added-${cas}-1`),
      ).toHaveAttribute('title', 'H302 吞食有害');
      expect(
        screen.getByTestId(`other-classification-diff-removed-${cas}-1`),
      ).toHaveAttribute('title', 'H225 高度易燃液體和蒸氣\nH319 造成嚴重眼睛刺激');
      expect(
        screen.getByTestId(`other-classification-source-${cas}-1`),
      ).toHaveTextContent('results.sourceEcha');
    });

    it('names who published each alternate and what its report calls the substance', () => {
      const cas = mockFoundResult.cas_number;
      const nite = {
        ...mockFoundResult,
        other_classifications: [
          {
            ...mockFoundResult.other_classifications[0],
            source: null,
            report_count: null,
            source_name: 'NITE-CMC',
            report_name: 'Ethanol - FY2019 (Revised classification)',
          },
        ],
      };
      render(
        <ResultsTable
          {...defaultProps}
          results={[nite]}
          expandedOtherClassifications={{ [cas]: true }}
        />
      );

      expect(
        screen.getByTestId(`other-classification-source-${cas}-1`),
      ).toHaveTextContent(/^results\.sourceNite$/);
      expect(
        screen.getByTestId(`other-classification-report-name-${cas}-1`),
      ).toHaveTextContent('results.reportName');
    });

    it('compares against the selected alternate once the user changed the primary', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          expandedOtherClassifications={{
            [mockFoundResult.cas_number]: true,
          }}
          getEffectiveClassification={createMockGetEffective({
            ...mockFoundResult.other_classifications[0],
            isCustom: true,
            customIndex: 1,
          })}
        />
      );

      const cas = mockFoundResult.cas_number;
      // The default classification is now listed as the alternative, with its
      // own source and report count.
      expect(
        screen.queryByTestId(`other-classification-option-${cas}-1`),
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId(`other-classification-diff-added-${cas}-0`),
      ).toHaveAttribute('title', 'H225 高度易燃液體和蒸氣\nH319 造成嚴重眼睛刺激');
      expect(
        screen.getByTestId(`other-classification-source-${cas}-0`),
      ).toHaveTextContent('results.sourceEcha · results.reportCountBadge');
    });

    it('saves the chosen classification itself, not only its position', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          expandedOtherClassifications={{
            [mockFoundResult.cas_number]: true,
          }}
        />
      );

      fireEvent.click(screen.getByText('results.setAsPrimary'));

      expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
        mockFoundResult.cas_number,
        1,
        '',
        mockFoundResult.other_classifications[0],
      );
    });

    it('says when a saved choice no longer matches and confirms the shown one in place', () => {
      const cas = mockFoundResult.cas_number;
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={createMockGetEffective({
            staleSelection: true,
            staleNote: 'supplier SDS',
          })}
        />
      );

      const notice = screen.getByTestId(`stale-classification-${cas}`);
      expect(notice).toHaveTextContent('classificationChoice.staleTitle');
      expect(notice).toHaveTextContent('classificationChoice.staleBody');
      expect(notice).toHaveTextContent('classificationChoice.staleNote');
      expect(
        screen.getByTestId(`data-quality-chip-stale-classification-choice-${cas}`),
      ).toBeInTheDocument();
      expect(screen.getByTestId(`classification-state-${cas}`)).toHaveTextContent(
        'results.classificationStateSystemSuggested',
      );
      // One explanation per row, not the notice and the generic guidance.
      expect(
        screen.queryByTestId(`data-quality-next-action-${cas}`),
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId(`stale-classification-${cas}-confirm`));
      expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
        cas,
        0,
        'supplier SDS',
        expect.objectContaining({
          pictograms: mockFoundResult.ghs_pictograms,
          source: mockFoundResult.primary_source,
        }),
      );
    });

    it('asks again for a choice that was saved by position only', () => {
      const cas = mockFoundResult.cas_number;
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={createMockGetEffective({
            ...mockFoundResult.other_classifications[0],
            isCustom: true,
            customIndex: 1,
            staleSelection: true,
            note: 'supplier SDS',
            staleNote: 'supplier SDS',
          })}
        />
      );

      const notice = screen.getByTestId(`stale-classification-${cas}`);
      expect(notice).toHaveTextContent('classificationChoice.positionTitle');
      expect(notice).toHaveTextContent('classificationChoice.staleNote');
      // Not "user-confirmed", and not "system-suggested" either.
      expect(
        screen.queryByTestId(`classification-state-${cas}`),
      ).not.toBeInTheDocument();
      const row = screen.getByTestId(`result-ghs-visual-${cas}`).closest('tr');
      expect(row.innerHTML).not.toContain('results.customMarker');
      expect(row).not.toHaveTextContent('supplier SDS');

      fireEvent.click(screen.getByTestId(`stale-classification-${cas}-confirm`));
      expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
        cas,
        1,
        'supplier SDS',
        mockFoundResult.other_classifications[0],
      );
    });

    it('keeps the earlier note when another classification replaces a lost choice', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          expandedOtherClassifications={{
            [mockFoundResult.cas_number]: true,
          }}
          getEffectiveClassification={createMockGetEffective({
            staleSelection: true,
            staleNote: 'supplier SDS',
          })}
        />
      );

      fireEvent.click(screen.getByText('results.setAsPrimary'));

      expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
        mockFoundResult.cas_number,
        1,
        'supplier SDS',
        mockFoundResult.other_classifications[0],
      );
    });

    it('does not show toggle when result has no other classifications', () => {
      render(<ResultsTable {...defaultProps} results={[mockWarningResult]} />);
      expect(screen.queryByText(/results\.otherClassifications/)).not.toBeInTheDocument();
    });
  });

  describe('Compare button', () => {
    it('renders compare button when 2+ found chemicals with pictograms are selected', () => {
      render(
        <ResultsTable
          {...defaultProps}
          selectedForLabel={[mockFoundResult, mockWarningResult]}
        />
      );
      expect(screen.getByTestId('compare-btn')).toBeInTheDocument();
    });

    it('does not render compare button when fewer than 2 comparable chemicals selected', () => {
      render(
        <ResultsTable
          {...defaultProps}
          selectedForLabel={[mockFoundResult]}
        />
      );
      expect(screen.queryByTestId('compare-btn')).not.toBeInTheDocument();
    });

    it('disables compare button when more than 5 comparable chemicals selected', () => {
      const manyChemicals = Array.from({ length: 6 }, (_, i) => ({
        ...mockFoundResult,
        cas_number: `64-17-${i}`,
      }));
      render(
        <ResultsTable
          {...defaultProps}
          selectedForLabel={manyChemicals}
        />
      );
      const btn = screen.getByTestId('compare-btn');
      expect(btn).toBeDisabled();
    });

    it('clicking compare button calls onOpenComparison', () => {
      const onOpenComparison = jest.fn();
      render(
        <ResultsTable
          {...defaultProps}
          selectedForLabel={[mockFoundResult, mockWarningResult]}
          onOpenComparison={onOpenComparison}
        />
      );
      fireEvent.click(screen.getByTestId('compare-btn'));
      expect(onOpenComparison).toHaveBeenCalled();
    });

    it('does not count chemicals without pictograms as comparable', () => {
      // mockNoHazardResult has empty pictograms — should not count
      render(
        <ResultsTable
          {...defaultProps}
          selectedForLabel={[mockFoundResult, mockNoHazardResult]}
        />
      );
      expect(screen.queryByTestId('compare-btn')).not.toBeInTheDocument();
    });
  });

  describe('Provenance chips (v1.8 M1)', () => {
    it('renders the ECHA source badge when primary_source contains "ECHA"', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} />);
      expect(
        screen.getByTestId(`source-badge-echa-${mockFoundResult.cas_number}`)
      ).toBeInTheDocument();
    });

    it('renders the PubChem source badge when primary_source contains "PubChem"', () => {
      const pubchem = { ...mockFoundResult, primary_source: 'PubChem LCSS' };
      render(<ResultsTable {...defaultProps} results={[pubchem]} />);
      expect(
        screen.getByTestId(`source-badge-pubchem-${pubchem.cas_number}`)
      ).toHaveTextContent('results.sourcePubChem');
    });

    it('renders the report-count badge when primary_report_count is present', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} />);
      expect(screen.getByText('results.reportCountBadge')).toBeInTheDocument();
    });

    it('uses the effective custom classification source and report count in provenance chips', () => {
      const customEffective = createMockGetEffective({
        source: 'PubChem LCSS alternate',
        report_count: '8',
        isCustom: true,
        customIndex: 1,
      });
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={customEffective}
        />
      );

      expect(
        screen.getByTestId(`source-badge-pubchem-${mockFoundResult.cas_number}`)
      ).toHaveTextContent('results.sourcePubChem');
      expect(
        screen.getByTestId(`source-badge-pubchem-${mockFoundResult.cas_number}`)
      ).toHaveAttribute('title', 'PubChem LCSS alternate');
      expect(screen.getByText('results.reportCountBadge')).toBeInTheDocument();
    });

    it('does NOT render the cache badge when cache_hit is false', () => {
      render(<ResultsTable {...defaultProps} results={[mockFoundResult]} />);
      expect(screen.queryByText('results.cacheBadge')).not.toBeInTheDocument();
    });

    it('renders the cache badge when cache_hit is true', () => {
      const cached = { ...mockFoundResult, cache_hit: true };
      render(<ResultsTable {...defaultProps} results={[cached]} />);
      expect(screen.getByText('results.cacheBadge')).toBeInTheDocument();
    });

    it('renders a generic source badge for non-ECHA sources', () => {
      const vendor = { ...mockFoundResult, primary_source: 'Some SDS vendor notification' };
      render(<ResultsTable {...defaultProps} results={[vendor]} />);
      expect(
        screen.queryByTestId(`source-badge-echa-${vendor.cas_number}`)
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId(`source-badge-other-${vendor.cas_number}`)
      ).toHaveTextContent('Some SDS vendor notification');
    });

    it("shows the chosen alternate's own source once the user sets it as primary", () => {
      const cas = mockFoundResult.cas_number;
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={createMockGetEffective({
            ...mockFoundResult.other_classifications[0],
            source: null,
            report_count: null,
            source_name: 'NITE-CMC',
            report_name: 'Ethanol - FY2019 (Revised classification)',
            isCustom: true,
            customIndex: 1,
          })}
        />
      );

      expect(screen.queryByTestId(`source-badge-echa-${cas}`)).not.toBeInTheDocument();
      expect(screen.getByTestId(`source-badge-other-${cas}`)).toHaveTextContent(
        'results.sourceNite',
      );
      expect(screen.getByTestId(`source-badge-other-${cas}`)).toHaveAttribute(
        'title',
        'NITE-CMC — Ethanol - FY2019 (Revised classification)',
      );
      // ECHA's 236 notifications belong to the default report, not this one.
      expect(screen.queryByText('results.reportCountBadge')).not.toBeInTheDocument();
    });

    it('omits all provenance chips when backend did not supply them', () => {
      const bare = {
        ...mockFoundResult,
        primary_source: null,
        primary_report_count: null,
        cache_hit: false,
      };
      render(<ResultsTable {...defaultProps} results={[bare]} />);
      expect(
        screen.queryByTestId(`source-badge-echa-${bare.cas_number}`)
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId(`source-badge-other-${bare.cas_number}`)
      ).not.toBeInTheDocument();
      expect(screen.queryByText('results.reportCountBadge')).not.toBeInTheDocument();
      expect(screen.queryByText('results.cacheBadge')).not.toBeInTheDocument();
    });
  });

  describe('Print all with GHS data shortcut (v1.8 M2 PR-B)', () => {
    // Post-review fix: ResultsTable no longer computes the count
    // itself — App.js derives it from the RAW results array (pre-
    // filter, pre-sort) and passes it down as `printAllWithGhsCount`.
    // These tests now verify the wiring off that prop directly,
    // independently of what's in the visible `results` prop (which
    // is `sortedResults` in production). Filter-independence is
    // verified at App level in `printAllWithGhs.integration.test.js`.

    it('does NOT render the button when printAllWithGhsCount is 0', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[]}
          printAllWithGhsCount={0}
          onPrintAllWithGhs={jest.fn()}
        />
      );
      expect(
        screen.queryByTestId('print-all-with-ghs-btn')
      ).not.toBeInTheDocument();
    });

    it('does NOT render the button when prop is omitted (defaults to 0)', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={createMockGetEffective()}
          onPrintAllWithGhs={jest.fn()}
        />
      );
      expect(
        screen.queryByTestId('print-all-with-ghs-btn')
      ).not.toBeInTheDocument();
    });

    it('renders the button with a count badge when printAllWithGhsCount >= 1', () => {
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={createMockGetEffective()}
          printAllWithGhsCount={3}
          onPrintAllWithGhs={jest.fn()}
        />
      );
      const btn = screen.getByTestId('print-all-with-ghs-btn');
      expect(btn).toBeInTheDocument();
      expect(btn.textContent).toContain('3');
    });

    it('badge count reflects the PROP, not an internal recompute over filtered results', () => {
      // Raw-result count (8) can legitimately exceed the number of
      // rows visible in the table (1). The badge must show 8 — that's
      // the whole point of the post-review fix.
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={createMockGetEffective()}
          printAllWithGhsCount={8}
          onPrintAllWithGhs={jest.fn()}
        />
      );
      expect(
        screen.getByTestId('print-all-with-ghs-btn').textContent
      ).toContain('8');
    });

    it('clicking the button invokes onPrintAllWithGhs exactly once', () => {
      const onPrintAllWithGhs = jest.fn();
      render(
        <ResultsTable
          {...defaultProps}
          results={[mockFoundResult]}
          getEffectiveClassification={createMockGetEffective()}
          printAllWithGhsCount={1}
          onPrintAllWithGhs={onPrintAllWithGhs}
        />
      );
      fireEvent.click(screen.getByTestId('print-all-with-ghs-btn'));
      expect(onPrintAllWithGhs).toHaveBeenCalledTimes(1);
      // React forwards the click SyntheticEvent as the first argument;
      // the handler itself ignores it. We deliberately don't assert
      // on the event object.
    });
  });
});

describe("ResultsTable substance scope note", () => {
  it("marks the 7647-01-0 row as hydrogen chloride (including the gas)", () => {
    const hydrogenChloride = {
      ...mockFoundResult,
      cas_number: "7647-01-0",
      name_en: "Hydrogen chloride",
      name_zh: "氯化氫",
      substance_notes: [
        {
      code: "hydrogen-chloride-includes-gas",
      text_en:
        "This GHS classification is for hydrogen chloride (CAS 7647-01-0), including the gas, so it can show gas-only hazards such as GHS04. Hydrochloric acid solution supplier labels are usually GHS05 and GHS07 (H290, H314, H335). The SDS of the bottle in hand governs.",
      text_zh:
        "此 GHS 分類是氯化氫（CAS 7647-01-0，含氣體）的分類，可能出現 GHS04 等只適用於氣體的危害。鹽酸水溶液的供應商標籤通常是 GHS05、GHS07（H290、H314、H335）。以手上那瓶的安全資料表（SDS）為準。",
      source:
        "Hydrochloric acid solution: CLP Annex VI index 017-002-01-X (H314, H335); H290 from supplier SDS.",
    },
      ],
    };
    render(
      <ResultsTable
        {...defaultProps}
        results={[hydrogenChloride]}
        totalCount={1}
      />
    );
    const note = screen.getByTestId("result-substance-notes-7647-01-0");
    expect(note.textContent).toContain("hydrogen chloride (CAS 7647-01-0), including the gas");
    expect(note.querySelector("[data-substance-note-code]")).toHaveAttribute(
      "data-substance-note-code",
      "hydrogen-chloride-includes-gas"
    );
    // The pictograms from the data are still all shown.
    ["GHS02", "GHS07"].forEach((code) =>
      expect(screen.getAllByTestId(`ghs-img-${code}`).length).toBeGreaterThan(0)
    );
  });

  it("adds no note for ordinary rows", () => {
    render(<ResultsTable {...defaultProps} />);
    expect(screen.queryByTestId(/^result-substance-notes-/)).not.toBeInTheDocument();
  });
});
