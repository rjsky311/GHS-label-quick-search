import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DetailModal from '../DetailModal';
import {
  mockFoundResult,
  mockNoHazardResult,
  createMockGetEffective,
} from '../../__fixtures__/testData';

// Mock GHSImage
jest.mock('../GHSImage', () => {
  return function MockGHSImage(props) {
    return <span data-testid={`ghs-img-${props.code}`}>{props.code}</span>;
  };
});

// Mock ClassificationComparisonTable
jest.mock('../ClassificationComparisonTable', () => {
  return function MockComparisonTable(props) {
    return (
      <div data-testid="comparison-table" data-mode={props.mode}>
        {props.columns.map((col, i) => (
          <div
            key={i}
            data-testid={`comparison-col-${i}`}
            data-source={col.classification?.source || ''}
            data-report-count={col.classification?.report_count || ''}
          >
            {col.label}
            {col.classification?.signal_word_zh && (
              <span data-testid={`comparison-signal-${i}`}>{col.classification.signal_word_zh}</span>
            )}
            {(col.classification?.pictograms || []).map((p) => (
              <span key={p.code} data-testid={`ghs-img-${p.code}`}>{p.code}</span>
            ))}
          </div>
        ))}
        {props.selectedIndex != null && (
          <span data-testid="comparison-selected">{props.selectedIndex}</span>
        )}
      </div>
    );
  };
});

// Mock sdsLinks
jest.mock('@/utils/sdsLinks', () => ({
  getReferenceLinks: jest.fn((result) => {
    const links = [];
    if (result?.cid) {
      links.push({
        label: "PubChem Safety & Hazards",
        url: `https://pubchem.example.com/${result.cid}`,
        linkType: "sds",
        source: "pubchem",
      });
    }
    if (result?.cas_number) {
      links.push({
        label: "ECHA Substance Search",
        url: `https://echa.example.com/${result.cas_number}`,
        linkType: "regulatory",
        source: "echa",
      });
    }
    return links;
  }),
}));

// Mock sonner toast
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const defaultProps = {
  result: mockFoundResult,
  onClose: jest.fn(),
  onToggleFavorite: jest.fn(),
  isFavorited: jest.fn(() => false),
  getEffectiveClassification: createMockGetEffective(),
  customGHSSettings: {},
  onSetCustomClassification: jest.fn(),
  hasCustomClassification: jest.fn(() => false),
  onClearCustomClassification: jest.fn(),
  onPrintLabel: jest.fn(),
};

// Re-import mocked modules to restore implementations after clearAllMocks
const sdsLinks = require('@/utils/sdsLinks');
const { toast } = require('sonner');

beforeEach(() => {
  jest.clearAllMocks();
  // Reset function props after clearAllMocks
  defaultProps.isFavorited = jest.fn(() => false);
  defaultProps.getEffectiveClassification = createMockGetEffective();
  defaultProps.hasCustomClassification = jest.fn(() => false);
  // Restore sdsLinks mock implementations
  sdsLinks.getReferenceLinks.mockImplementation((result) => {
    const links = [];
    if (result?.cid) {
      links.push({
        label: "PubChem Safety & Hazards",
        url: `https://pubchem.example.com/${result.cid}`,
        linkType: "sds",
        source: "pubchem",
      });
    }
    if (result?.cas_number) {
      links.push({
        label: "ECHA Substance Search",
        url: `https://echa.example.com/${result.cas_number}`,
        linkType: "regulatory",
        source: "echa",
      });
    }
    return links;
  });

  // Mock clipboard API
  Object.assign(navigator, {
    clipboard: {
      writeText: jest.fn().mockResolvedValue(undefined),
    },
  });
});

describe('DetailModal', () => {
  describe('Rendering', () => {
    it('renders dialog with role="dialog" and aria-modal', () => {
      render(<DetailModal {...defaultProps} />);
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveAttribute('aria-modal', 'true');
    });

    it('uses notebook surfaces for the modal shell and trust cards', () => {
      render(<DetailModal {...defaultProps} />);

      const dialog = screen.getByTestId('detail-modal');
      expect(dialog).toHaveClass('modal-viewport-overlay');

      const panel = screen.getByTestId('detail-modal-panel');
      expect(panel).toHaveClass(
        'notebook-surface',
        'modal-viewport-panel',
        'max-h-[calc(100dvh-2rem)]',
        'overflow-hidden',
      );
      expect(panel.className).not.toContain('bg-white');

      expect(screen.getByTestId('detail-modal-header')).toHaveClass('notebook-panel');
      expect(screen.getByTestId('detail-modal-body')).toHaveClass(
        'modal-viewport-body',
        'min-h-0',
        'flex-1',
        'overflow-y-auto',
      );
      expect(screen.getByTestId('detail-trust-strip')).toHaveClass('notebook-panel');
      expect(screen.getByTestId('detail-trust-source')).toHaveClass('notebook-status-card');
      expect(screen.getByTestId('detail-trust-classification')).toHaveClass('notebook-status-card');
    });

    it('keeps the trust summary readable with a mobile-first grid', () => {
      render(<DetailModal {...defaultProps} />);

      expect(screen.getByTestId('detail-trust-grid')).toHaveClass(
        'grid-cols-1',
        'sm:grid-cols-2',
        'lg:grid-cols-4',
      );
    });

    it('renders English name as title', () => {
      render(<DetailModal {...defaultProps} />);
      expect(screen.getByText('Ethanol')).toBeInTheDocument();
    });

    it('renders Chinese name when present', () => {
      render(<DetailModal {...defaultProps} />);
      expect(screen.getByText('乙醇')).toBeInTheDocument();
    });

    it('shows a contextual correction link when a trusted Chinese name is missing', () => {
      const missingChineseName = {
        ...mockFoundResult,
        name_en: 'Allyl Alcohol',
        name_zh: 'Allyl Alcohol',
        name: 'Allyl Alcohol',
        cas_number: '107-18-6',
      };

      render(<DetailModal {...defaultProps} result={missingChineseName} />);

      expect(screen.getByTestId('detail-missing-chinese-name-note')).toBeInTheDocument();
      const reportLink = screen.getByTestId('detail-report-missing-chinese-name-link');
      const url = new URL(reportLink.getAttribute('href'));
      expect(url.searchParams.get('template')).toBe('data-correction.yml');
      expect(url.searchParams.get('labels')).toBe('data-correction');
      expect(url.searchParams.get('title')).toBe('Missing trusted Chinese name: 107-18-6');
      expect(url.searchParams.get('body')).toContain('- CAS: 107-18-6');
      expect(url.searchParams.get('body')).toContain('- English name: Allyl Alcohol');
    });

    it('opens the in-app correction dialog handler from the missing-name note', () => {
      const onOpenDataCorrection = jest.fn();
      const missingChineseName = {
        ...mockFoundResult,
        name_en: 'Allyl Alcohol',
        name_zh: 'Allyl Alcohol',
        name: 'Allyl Alcohol',
        cas_number: '107-18-6',
      };

      render(
        <DetailModal
          {...defaultProps}
          result={missingChineseName}
          onOpenDataCorrection={onOpenDataCorrection}
        />,
      );

      const reportLink = screen.getByTestId('detail-report-missing-chinese-name-link');
      expect(reportLink.getAttribute('href')).toContain('data-correction.yml');
      fireEvent.click(reportLink);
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

    it('renders CAS number', () => {
      render(<DetailModal {...defaultProps} />);
      expect(screen.getByText(/64-17-5/)).toBeInTheDocument();
    });

    it('renders signal word with locale-aware Danger styling', () => {
      // Use single-classification result so standalone signal word section shows
      const singleClassResult = {
        ...mockFoundResult,
        has_multiple_classifications: false,
        other_classifications: [],
      };
      render(
        <DetailModal {...defaultProps} result={singleClassResult} />
      );
      const dangerElements = screen.getAllByText('Danger');
      expect(dangerElements.length).toBeGreaterThanOrEqual(1);
    });

    it('renders GHS pictograms via mocked GHSImage', () => {
      // Use single-classification result so simple pictogram display shows
      const singleClassResult = {
        ...mockFoundResult,
        has_multiple_classifications: false,
        other_classifications: [],
      };
      render(
        <DetailModal {...defaultProps} result={singleClassResult} />
      );
      // Default classification has GHS02 and GHS07
      expect(screen.getAllByTestId(/ghs-img-GHS/).length).toBeGreaterThanOrEqual(2);
    });

    it('renders hazard statements with code and Chinese text', () => {
      render(<DetailModal {...defaultProps} />);
      expect(screen.getByText('H225')).toBeInTheDocument();
      expect(screen.getByText('高度易燃液體和蒸氣')).toBeInTheDocument();
    });

    it('uses notebook cards for hazard and precautionary statement rows', () => {
      render(<DetailModal {...defaultProps} />);

      expect(screen.getByTestId('detail-hazard-statement-H225')).toHaveClass(
        'notebook-status-card'
      );
      expect(screen.getByTestId('detail-precautionary-statement-P210')).toHaveClass(
        'notebook-status-card'
      );
    });

    it('renders PubChem SDS link when cid is present', () => {
      render(<DetailModal {...defaultProps} />);
      // Link text is split by SVG icon, so search for the link by href
      const links = screen.getAllByRole('link');
      const pubchemSDS = links.find((l) => l.href.includes('pubchem.example.com'));
      expect(pubchemSDS).toBeTruthy();
    });

    it('renders ECHA search link when cas_number is present', () => {
      render(<DetailModal {...defaultProps} />);
      const links = screen.getAllByRole('link');
      const echaLink = links.find((l) => l.href.includes('echa.example.com'));
      expect(echaLink).toBeTruthy();
    });

    it('labels reference links as verification aids', () => {
      render(<DetailModal {...defaultProps} />);
      expect(screen.getByTestId('detail-reference-verification-hint')).toHaveTextContent(
        'detail.referenceVerificationHint'
      );
      expect(screen.getByTestId('detail-reference-link-sds')).toHaveTextContent(
        'detail.referenceTypeSds'
      );
      expect(screen.getByTestId('detail-reference-link-sds')).toHaveAttribute(
        'data-link-type',
        'sds'
      );
      expect(screen.getByTestId('detail-reference-link-sds')).toHaveAttribute(
        'data-reference-source',
        'pubchem'
      );
      expect(screen.getByTestId('detail-reference-link-sds')).toHaveAttribute(
        'data-reference-url-scheme',
        'https'
      );
      expect(screen.getByTestId('detail-reference-source-sds')).toHaveTextContent(
        'detail.referenceSourcePubChem'
      );
      expect(screen.getByTestId('detail-reference-link-regulatory')).toHaveTextContent(
        'detail.referenceTypeRegulatory'
      );
      expect(screen.getByTestId('detail-reference-source-regulatory')).toHaveTextContent(
        'detail.referenceSourceEcha'
      );
    });

    it('uses notebook action styling for reference links and footer actions', () => {
      render(
        <DetailModal
          {...defaultProps}
          onPrepareSolution={jest.fn()}
        />
      );

      expect(screen.getByTestId('detail-reference-link-sds')).toHaveClass(
        'notebook-inline-action'
      );
      expect(screen.getByTestId('detail-print-label-btn')).toHaveClass(
        'notebook-control',
        'notebook-control-primary'
      );
      expect(screen.getByTestId('detail-print-label-btn').className).not.toContain(
        'bg-blue-700'
      );
      expect(screen.getByTestId('prepare-solution-btn')).toHaveClass(
        'notebook-control',
        'notebook-control-secondary'
      );
      expect(screen.getByTestId('detail-pubchem-link')).toHaveClass(
        'notebook-control',
        'notebook-control-secondary'
      );
      expect(screen.getByTestId('detail-action-bar')).toHaveClass('notebook-note');
    });

    it('renders print label button', () => {
      render(<DetailModal {...defaultProps} />);
      expect(screen.getByTestId('detail-print-label-btn')).toHaveTextContent(
        'detail.printLabel',
      );
    });

    it('disables printing when the detail result has no GHS hazard content', () => {
      const onPrintLabel = jest.fn();
      render(
        <DetailModal
          {...defaultProps}
          result={mockNoHazardResult}
          onPrintLabel={onPrintLabel}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      const printButton = screen.getByTestId('detail-print-label-btn');
      expect(printButton).toBeDisabled();
      fireEvent.click(printButton);
      expect(onPrintLabel).not.toHaveBeenCalled();
    });

    it('renders PubChem compound link when cid exists', () => {
      render(<DetailModal {...defaultProps} />);
      expect(screen.getByText('detail.viewPubChem')).toBeInTheDocument();
    });

    it('renders the trust summary strip before the detailed sections', () => {
      render(<DetailModal {...defaultProps} />);

      expect(screen.getByTestId('detail-trust-strip')).toBeInTheDocument();
      expect(screen.getByTestId('detail-trust-source')).toHaveTextContent('detail.trustSource');
      expect(screen.getByTestId('detail-trust-source')).toHaveTextContent('results.sourceEcha');
      expect(screen.getByTestId('detail-trust-classification')).toHaveTextContent('detail.trustReportCount');
      expect(screen.getByTestId('detail-trust-references')).toHaveTextContent('detail.trustReferenceCount');
      expect(screen.getByTestId('detail-trust-retrieved')).toHaveAttribute(
        'title',
        '2026-04-16T11:55:00Z'
      );
    });
  });

  describe('Closing behavior', () => {
    it('clicking overlay calls onClose', () => {
      const onClose = jest.fn();
      render(<DetailModal {...defaultProps} onClose={onClose} />);
      fireEvent.click(screen.getByRole('dialog'));
      expect(onClose).toHaveBeenCalled();
    });

    it('clicking inner dialog content does NOT call onClose', () => {
      const onClose = jest.fn();
      render(<DetailModal {...defaultProps} onClose={onClose} />);
      // Click the inner content (title area) which has stopPropagation
      const title = screen.getByText('Ethanol');
      fireEvent.click(title);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('pressing Escape key calls onClose', () => {
      const onClose = jest.fn();
      render(<DetailModal {...defaultProps} onClose={onClose} />);
      const closeButton = screen.getByTestId('close-modal-btn');
      closeButton.focus();
      fireEvent.keyDown(closeButton, { key: 'Escape' });
      expect(onClose).toHaveBeenCalled();
    });

    it('traps Tab navigation inside the detail modal', () => {
      render(<DetailModal {...defaultProps} />);
      const firstFocusable = screen.getByTitle(/detail\.copyCAS/);
      const links = screen.getAllByRole('link');
      const lastFocusable = links[links.length - 1];

      lastFocusable.focus();
      fireEvent.keyDown(lastFocusable, { key: 'Tab' });
      expect(firstFocusable).toHaveFocus();

      fireEvent.keyDown(firstFocusable, { key: 'Tab', shiftKey: true });
      expect(lastFocusable).toHaveFocus();
    });

    it('clicking close button (X) calls onClose', () => {
      const onClose = jest.fn();
      render(<DetailModal {...defaultProps} onClose={onClose} />);
      fireEvent.click(screen.getByTestId('close-modal-btn'));
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('User interactions', () => {
    it('clicking copy CAS button calls clipboard.writeText', async () => {
      render(<DetailModal {...defaultProps} />);
      // Find the copy button by its title attribute
      const copyBtn = screen.getByTitle(/detail\.copyCAS/);
      fireEvent.click(copyBtn);
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('64-17-5');
    });

    it('successful copy shows toast.success', async () => {
      render(<DetailModal {...defaultProps} />);
      const copyBtn = screen.getByTitle(/detail\.copyCAS/);
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(toast.success).toHaveBeenCalled();
      });
    });

    it('clicking favorite button calls onToggleFavorite with result', () => {
      const onToggleFavorite = jest.fn();
      render(<DetailModal {...defaultProps} onToggleFavorite={onToggleFavorite} />);
      // Find star button by its title
      const favBtn = screen.getByTitle('favorites.addFavorite');
      fireEvent.click(favBtn);
      expect(onToggleFavorite).toHaveBeenCalledWith(mockFoundResult);
    });

    it('clicking print label button calls onPrintLabel with result', () => {
      const onPrintLabel = jest.fn();
      render(<DetailModal {...defaultProps} onPrintLabel={onPrintLabel} />);
      fireEvent.click(screen.getByText('detail.printLabel'));
      expect(onPrintLabel).toHaveBeenCalledWith(mockFoundResult);
    });
  });

  describe('Multiple classifications', () => {
    it('shows custom settings section when has_multiple_classifications is true', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      expect(screen.getByText('detail.customSettings')).toBeInTheDocument();
    });

    it('passes the primary source and report count to the default comparison column', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);

      // Without these the comparison showed "source not labelled" and "no
      // report count" for the default classification.
      expect(screen.getByTestId('comparison-col-0')).toHaveAttribute(
        'data-source',
        mockFoundResult.primary_source,
      );
      expect(screen.getByTestId('comparison-col-0')).toHaveAttribute(
        'data-report-count',
        mockFoundResult.primary_report_count,
      );
    });

    it('saves a note on the default classification with its primary source', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);

      fireEvent.change(screen.getByPlaceholderText('detail.customNotePlaceholder'), {
        target: { value: 'Checked against SDS' },
      });

      expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
        mockFoundResult.cas_number,
        0,
        'Checked against SDS',
        expect.objectContaining({
          source: mockFoundResult.primary_source,
          report_count: mockFoundResult.primary_report_count,
        }),
      );
    });

    describe('when the saved choice no longer matches PubChem', () => {
      const staleProps = {
        customGHSSettings: {
          [mockFoundResult.cas_number]: {
            selectedIndex: 1,
            note: 'supplier SDS',
            classificationFingerprint: 'ghs-classification.v1:{}',
          },
        },
      };
      const staleEffective = () =>
        createMockGetEffective({
          staleSelection: true,
          staleNote: 'supplier SDS',
        });

      it('says so and confirms the shown classification in place', () => {
        render(
          <DetailModal
            {...defaultProps}
            {...staleProps}
            getEffectiveClassification={staleEffective()}
          />,
        );

        // Nothing in the comparison is marked as the current choice.
        expect(
          screen.queryByTestId('comparison-selected'),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByText('detail.customSettingsHint'),
        ).not.toBeInTheDocument();
        const notice = screen.getByTestId('detail-stale-classification');
        expect(notice).toHaveTextContent('classificationChoice.staleTitle');
        expect(notice).toHaveTextContent('classificationChoice.staleNote');
        fireEvent.click(screen.getByTestId('detail-stale-classification-confirm'));
        expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
          mockFoundResult.cas_number,
          0,
          'supplier SDS',
          expect.objectContaining({ source: mockFoundResult.primary_source }),
        );
      });

      it('does not confirm the default when only the note is edited', () => {
        render(
          <DetailModal
            {...defaultProps}
            {...staleProps}
            getEffectiveClassification={staleEffective()}
          />,
        );

        fireEvent.change(
          screen.getByPlaceholderText('detail.customNotePlaceholder'),
          { target: { value: 'supplier SDS, 2026' } },
        );

        expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
          mockFoundResult.cas_number,
          1,
          'supplier SDS, 2026',
        );
      });

      it.each([
        [
          'saved by position only',
          { selectedIndex: 1, note: '' },
          { isCustom: true, customIndex: 1 },
          1,
        ],
        [
          'saved without a position',
          { classificationFingerprint: 'ghs-classification.v1:{}', note: '' },
          {},
          undefined,
        ],
      ])(
        'does not confirm a choice %s when only the note is edited',
        (_label, saved, effective, savedIndex) => {
          render(
            <DetailModal
              {...defaultProps}
              customGHSSettings={{ [mockFoundResult.cas_number]: saved }}
              getEffectiveClassification={createMockGetEffective({
                staleSelection: true,
                ...effective,
              })}
            />,
          );

          fireEvent.change(
            screen.getByPlaceholderText('detail.customNotePlaceholder'),
            { target: { value: 'checked' } },
          );

          expect(defaultProps.onSetCustomClassification).toHaveBeenCalledWith(
            mockFoundResult.cas_number,
            savedIndex,
            'checked',
          );
        },
      );

      it('does not call a position-only choice the user\'s selection', () => {
        render(
          <DetailModal
            {...defaultProps}
            customGHSSettings={{
              [mockFoundResult.cas_number]: { selectedIndex: 1 },
            }}
            getEffectiveClassification={createMockGetEffective({
              isCustom: true,
              customIndex: 1,
              staleSelection: true,
            })}
          />,
        );

        expect(screen.getByTestId('detail-trust-classification')).toHaveTextContent(
          'dataQuality.issue.staleClassificationChoice',
        );
        expect(
          screen.queryByText('detail.customHazardNote'),
        ).not.toBeInTheDocument();
      });

      it('can be settled when only one classification is left', () => {
        render(
          <DetailModal
            {...defaultProps}
            {...staleProps}
            result={{
              ...mockFoundResult,
              has_multiple_classifications: false,
              other_classifications: [],
            }}
            getEffectiveClassification={staleEffective()}
          />,
        );

        expect(
          screen.getByTestId('detail-stale-classification'),
        ).toHaveTextContent('classificationChoice.staleBodySingle');
        expect(
          screen.getByTestId('detail-stale-classification-confirm'),
        ).toBeInTheDocument();
      });
    });

    it('does not show custom settings section when has_multiple_classifications is false', () => {
      const singleClassResult = {
        ...mockFoundResult,
        has_multiple_classifications: false,
        other_classifications: [],
      };
      render(<DetailModal {...defaultProps} result={singleClassResult} />);
      expect(screen.queryByText('detail.customSettings')).not.toBeInTheDocument();
    });

    it('shows classification count when multiple classifications exist', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      // "detail.classificationCount" should be shown
      expect(screen.getByText(/detail\.classificationCount/)).toBeInTheDocument();
    });

    it('warns that alternate classifications must stay source-verified', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      const note = screen.getByTestId('detail-source-conflict-note');
      expect(note).toHaveTextContent('detail.sourceConflictTitle');
      expect(note).toHaveTextContent('detail.sourceConflictHint');
      const reportLink = screen.getByTestId('detail-report-source-conflict-link');
      const url = new URL(reportLink.getAttribute('href'));
      expect(reportLink).toHaveTextContent('detail.reportSourceConflictCta');
      expect(url.searchParams.get('title')).toBe(
        'Source conflict: 64-17-5',
      );
    });

    it('shows restore default button when hasCustomClassification returns true', () => {
      render(
        <DetailModal
          {...defaultProps}
          hasCustomClassification={jest.fn(() => true)}
        />
      );
      expect(screen.getByText('detail.restoreDefault')).toBeInTheDocument();
    });

    it('clicking restore default calls onClearCustomClassification', () => {
      const onClear = jest.fn();
      render(
        <DetailModal
          {...defaultProps}
          hasCustomClassification={jest.fn(() => true)}
          onClearCustomClassification={onClear}
        />
      );
      fireEvent.click(screen.getByText('detail.restoreDefault'));
      expect(onClear).toHaveBeenCalledWith('64-17-5');
    });

    it('renders ClassificationComparisonTable in same-chemical mode when multiple classifications', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      const table = screen.getByTestId('comparison-table');
      expect(table).toBeInTheDocument();
      expect(table).toHaveAttribute('data-mode', 'same-chemical');
    });

    it('does not render comparison table for single classification', () => {
      const singleClassResult = {
        ...mockFoundResult,
        has_multiple_classifications: false,
        other_classifications: [],
      };
      render(<DetailModal {...defaultProps} result={singleClassResult} />);
      expect(screen.queryByTestId('comparison-table')).not.toBeInTheDocument();
    });

    it('hides standalone signal word when multiple classifications exist', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      // The standalone signal word section uses detail.signalWord as label
      expect(screen.queryByText('detail.signalWord')).not.toBeInTheDocument();
    });

    it('uses wider modal (max-w-3xl) for multiple classifications', () => {
      const { container } = render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      // The inner content div should have max-w-3xl
      const innerDiv = container.querySelector('.max-w-3xl');
      expect(innerDiv).toBeInTheDocument();
    });
  });

  describe('Edge cases', () => {
    it('handles result with no ghs_pictograms (empty array)', () => {
      render(
        <DetailModal
          {...defaultProps}
          result={mockNoHazardResult}
          getEffectiveClassification={createMockGetEffective()}
        />
      );
      expect(screen.getByText('Water')).toBeInTheDocument();
    });
  });

  describe('Precautionary Statements', () => {
    it('renders P-codes section with code and Chinese text', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      // The section header (i18n mock returns key as-is)
      expect(screen.getByText('detail.precautionaryStatements')).toBeInTheDocument();
      // P-code values from the fixture
      expect(screen.getByText('P210')).toBeInTheDocument();
      expect(screen.getByText('P301+P310')).toBeInTheDocument();
    });

    it('does not render P-codes section when precautionary_statements is empty', () => {
      render(<DetailModal {...defaultProps} result={mockNoHazardResult} />);
      expect(screen.queryByText('detail.precautionaryStatements')).not.toBeInTheDocument();
    });

    it('renders combined P-codes intact (not split)', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      // P301+P310 should appear as one code, not as P301 and P310 separately
      expect(screen.getByText('P301+P310')).toBeInTheDocument();
    });
  });

  describe('Data Provenance (v1.8 M1)', () => {
    it('renders the provenance section header when source or retrieved_at present', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      // i18n mock returns keys verbatim
      expect(screen.getByText('detail.provenance')).toBeInTheDocument();
    });

    it('shows the primary source string from the backend', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      expect(screen.getByText('ECHA C&L Notifications Summary')).toBeInTheDocument();
    });

    it('uses the effective custom classification source in trust and provenance surfaces', () => {
      render(
        <DetailModal
          {...defaultProps}
          result={mockFoundResult}
          getEffectiveClassification={createMockGetEffective({
            source: 'PubChem LCSS alternate',
            report_count: '8',
            isCustom: true,
            customIndex: 1,
          })}
        />
      );

      expect(screen.getByTestId('detail-trust-source')).toHaveTextContent(
        'results.sourcePubChem'
      );
      expect(screen.getByText('PubChem LCSS alternate')).toBeInTheDocument();
      expect(screen.queryByText('ECHA C&L Notifications Summary')).not.toBeInTheDocument();
    });

    it("shows a chosen NITE report's own provenance, not the default ECHA count", () => {
      render(
        <DetailModal
          {...defaultProps}
          result={mockFoundResult}
          getEffectiveClassification={createMockGetEffective({
            source: null,
            report_count: null,
            source_name: 'NITE-CMC',
            report_name: 'Ethanol - FY2019 (Revised classification)',
            isCustom: true,
            customIndex: 1,
          })}
        />
      );

      expect(screen.getByTestId('detail-trust-source')).toHaveTextContent(
        'results.sourceNite'
      );
      expect(
        screen.getByText('NITE-CMC — Ethanol - FY2019 (Revised classification)')
      ).toBeInTheDocument();
      expect(screen.queryByText('ECHA C&L Notifications Summary')).not.toBeInTheDocument();
      expect(screen.queryByTestId('provenance-report-count')).not.toBeInTheDocument();
    });

    it('renders the report count badge with count interpolated', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      const badge = screen.getByTestId('provenance-report-count');
      // i18n mock returns the key, so count does not interpolate — just verify
      // the badge element rendered and carries a tooltip with the count.
      expect(badge).toBeInTheDocument();
      expect(badge.getAttribute('title')).toContain('detail.provenanceReportCountTooltip');
    });

    it('renders the retrieved-at relative time with an absolute tooltip', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      const retrieved = screen.getByTestId('provenance-retrieved-at');
      // Tooltip falls back to the raw ISO-8601 timestamp so the full
      // value is always accessible for users who need precision.
      expect(retrieved.getAttribute('title')).toBe('2026-04-16T11:55:00Z');
    });

    it('does NOT render the cache badge when cache_hit is false', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      expect(screen.queryByTestId('provenance-cache-badge')).not.toBeInTheDocument();
    });

    it('renders the cache badge when cache_hit is true', () => {
      const cachedResult = { ...mockFoundResult, cache_hit: true };
      render(<DetailModal {...defaultProps} result={cachedResult} />);
      expect(screen.getByTestId('provenance-cache-badge')).toBeInTheDocument();
    });

    it('omits the entire provenance section when backend did not supply it', () => {
      const noProvenance = {
        ...mockFoundResult,
        primary_source: null,
        primary_report_count: null,
        retrieved_at: null,
        cache_hit: false,
      };
      render(<DetailModal {...defaultProps} result={noProvenance} />);
      expect(screen.queryByText('detail.provenance')).not.toBeInTheDocument();
    });

    it('renders provenance even when only retrieved_at is present (no source)', () => {
      const onlyTimestamp = {
        ...mockFoundResult,
        primary_source: null,
        primary_report_count: null,
        retrieved_at: '2026-04-16T11:55:00Z',
      };
      render(<DetailModal {...defaultProps} result={onlyTimestamp} />);
      expect(screen.getByText('detail.provenance')).toBeInTheDocument();
      expect(screen.getByTestId('provenance-retrieved-at')).toBeInTheDocument();
    });
  });

  describe('Authoritative-source disclaimer (v1.8 M1 PR-C)', () => {
    it('renders the disclaimer when result.found is true', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      expect(
        screen.getByTestId('authoritative-source-note-detail')
      ).toBeInTheDocument();
    });

    it('does NOT render the disclaimer for not-found results', () => {
      const notFound = { cas_number: '999-99-9', found: false, error: 'unknown' };
      render(<DetailModal {...defaultProps} result={notFound} />);
      expect(
        screen.queryByTestId('authoritative-source-note-detail')
      ).not.toBeInTheDocument();
    });
  });

  describe('No GHS data banner + cache tooltip (v1.8 M2 PR-A)', () => {
    it('renders the no-GHS banner when effective classification is empty', () => {
      // Override getEffectiveClassification to return empty everything
      const overrideEffective = jest.fn(() => ({
        pictograms: [],
        hazard_statements: [],
        precautionary_statements: [],
        signal_word: null,
        isCustom: false,
        customIndex: 0,
      }));
      render(
        <DetailModal
          {...defaultProps}
          result={{ ...mockFoundResult, ghs_pictograms: [], hazard_statements: [], precautionary_statements: [], signal_word: null, other_classifications: [] }}
          getEffectiveClassification={overrideEffective}
        />
      );
      expect(screen.getByTestId('detail-no-ghs-data-banner')).toBeInTheDocument();
      const reportLink = screen.getByTestId('detail-report-ghs-gap-link');
      const url = new URL(reportLink.getAttribute('href'));
      expect(reportLink).toHaveTextContent('detail.reportDataGapCta');
      expect(url.searchParams.get('title')).toBe('No GHS data: 64-17-5');
    });

    it('does NOT render the no-GHS banner when any GHS signal is present', () => {
      render(<DetailModal {...defaultProps} result={mockFoundResult} />);
      expect(
        screen.queryByTestId('detail-no-ghs-data-banner')
      ).not.toBeInTheDocument();
    });

    it('renders a text-only GHS note when effective data has H-codes but no pictograms', () => {
      const textOnlyGhs = {
        ...mockNoHazardResult,
        cas_number: '100-00-1',
        hazard_statements: [{ code: 'H302', text_zh: 'x' }],
        signal_word: 'Warning',
        signal_word_zh: '警告',
      };

      render(
        <DetailModal
          {...defaultProps}
          result={textOnlyGhs}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(screen.queryByTestId('detail-no-ghs-data-banner')).not.toBeInTheDocument();
      expect(
        screen.getByTestId('detail-ghs-text-no-pictograms-banner')
      ).toBeInTheDocument();
      expect(screen.getByText('detail.ghsDataNoPictograms')).toBeInTheDocument();
      expect(screen.getByText('detail.ghsDataNoPictogramsHint')).toBeInTheDocument();
      const reportLink = screen.getByTestId('detail-report-pictogram-gap-link');
      const url = new URL(reportLink.getAttribute('href'));
      expect(reportLink).toHaveTextContent('detail.reportDataGapCta');
      expect(url.searchParams.get('title')).toBe('GHS pictogram gap: 100-00-1');
    });

    it('keeps the classification comparison visible when the primary has no pictograms but alternates have data', () => {
      const mixedClassifications = {
        ...mockNoHazardResult,
        cas_number: '200-00-2',
        hazard_statements: [{ code: 'H302', text_zh: 'x' }],
        signal_word: 'Warning',
        other_classifications: [
          {
            pictograms: [{ code: 'GHS07' }],
            hazard_statements: [{ code: 'H315', text_zh: 'x' }],
            signal_word: 'Warning',
          },
        ],
        has_multiple_classifications: true,
      };

      render(
        <DetailModal
          {...defaultProps}
          result={mixedClassifications}
          getEffectiveClassification={createMockGetEffective()}
        />
      );

      expect(screen.getByTestId('detail-ghs-text-no-pictograms-banner')).toBeInTheDocument();
      expect(screen.getByTestId('comparison-table')).toBeInTheDocument();
      expect(screen.getByTestId('comparison-col-0')).toHaveTextContent('detail.defaultClass');
      expect(screen.getByTestId('comparison-col-1')).toHaveTextContent('detail.classN');
    });

    it('cache badge uses the with-age key when retrieved_at is present', () => {
      const cached = {
        ...mockFoundResult,
        cache_hit: true,
        retrieved_at: '2026-04-16T11:55:00Z',
      };
      render(<DetailModal {...defaultProps} result={cached} />);
      const badge = screen.getByTestId('provenance-cache-badge');
      // i18n mock returns keys verbatim — assert the key the component chose.
      expect(badge.getAttribute('title')).toBe(
        'detail.provenanceCacheTooltipWithAge'
      );
    });

    // NOTE: the static-fallback ("retrieved_at absent") branch is not
    // reachable from DetailModal because the cache badge lives INSIDE
    // the `{result.retrieved_at && (...)}` wrapper — no timestamp means
    // the whole retrieval row is hidden. That's a correct UI rule (don't
    // show "Retrieved: …" without a time). The static fallback code path
    // still runs in production for defensive programming but cannot
    // realistically fire here.
    //
    // The static-fallback key selection IS covered in ResultsTable.test.js
    // where cache chip visibility is NOT nested under retrieved_at.
  });

  // ── Debt cleanup: `suppressed` prop (stacked-modal a11y) ─────
  //
  // When PrepareSolutionModal stacks on top of DetailModal the app
  // passes `suppressed={true}`. This should:
  //   1. drop `aria-modal` so screen readers announce only the
  //      topmost modal as the active dialog
  //   2. set `aria-hidden="true"` as a fallback for older AT
  //   3. set the `inert` attribute so modern browsers block focus +
  //      pointer interaction inside this layer
  //   4. suppress the Escape handler so pressing Esc inside the
  //      stacked modal doesn't *also* fire this modal's onClose
  //   5. suppress the backdrop-click close handler for the same reason
  describe("suppressed prop (stacked-modal a11y)", () => {
    it("is NOT suppressed by default — aria-modal=true, no inert, no aria-hidden", () => {
      render(<DetailModal {...defaultProps} />);
      const backdrop = screen.getByTestId("detail-modal");
      expect(backdrop).toHaveAttribute("aria-modal", "true");
      expect(backdrop).not.toHaveAttribute("aria-hidden");
      expect(backdrop).not.toHaveAttribute("inert");
    });

    it("when suppressed, drops aria-modal, sets aria-hidden + inert", () => {
      render(<DetailModal {...defaultProps} suppressed />);
      const backdrop = screen.getByTestId("detail-modal");
      expect(backdrop).not.toHaveAttribute("aria-modal");
      expect(backdrop).toHaveAttribute("aria-hidden", "true");
      expect(backdrop).toHaveAttribute("inert");
    });

    it("when suppressed, backdrop click does NOT fire onClose", () => {
      const onClose = jest.fn();
      render(
        <DetailModal {...defaultProps} onClose={onClose} suppressed />
      );
      fireEvent.click(screen.getByTestId("detail-modal"));
      expect(onClose).not.toHaveBeenCalled();
    });

    it("when suppressed, Escape does NOT fire onClose (listener gated)", () => {
      const onClose = jest.fn();
      render(
        <DetailModal {...defaultProps} onClose={onClose} suppressed />
      );
      fireEvent.keyDown(document, { key: "Escape" });
      expect(onClose).not.toHaveBeenCalled();
    });

    it("when suppressed, Tab does NOT trap focus back into DetailModal", () => {
      render(
        <>
          <button data-testid="top-layer-control">Top layer</button>
          <DetailModal {...defaultProps} suppressed />
        </>
      );
      const topLayerControl = screen.getByTestId("top-layer-control");
      topLayerControl.focus();
      fireEvent.keyDown(document, { key: "Tab" });
      expect(topLayerControl).toHaveFocus();
    });

    it("when not suppressed, Escape still fires onClose (no regression on Tier 1 behaviour)", () => {
      const onClose = jest.fn();
      render(<DetailModal {...defaultProps} onClose={onClose} />);
      const closeButton = screen.getByTestId("close-modal-btn");
      closeButton.focus();
      fireEvent.keyDown(closeButton, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});

describe("DetailModal substance scope note", () => {
  it("shows which substance the classification covers for 7647-01-0", () => {
    render(
      <DetailModal
        {...defaultProps}
        result={{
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
        }}
      />
    );
    const note = screen.getByTestId("detail-substance-notes");
    expect(note).toHaveAttribute("role", "note");
    expect(note.textContent).toContain("substanceNote.title");
    expect(note.textContent).toContain("hydrogen chloride (CAS 7647-01-0), including the gas");
    expect(note.textContent).toContain("GHS05 and GHS07 (H290, H314, H335)");
  });

  it("shows nothing for a result without notes", () => {
    render(<DetailModal {...defaultProps} />);
    expect(screen.queryByTestId("detail-substance-notes")).not.toBeInTheDocument();
  });
});
