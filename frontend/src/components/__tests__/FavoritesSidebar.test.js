import { render, screen, fireEvent } from '@testing-library/react';
import FavoritesSidebar from '../FavoritesSidebar';

// GHSImage makes real <img> requests — stub it out.
jest.mock('@/components/GHSImage', () => {
  return function MockGHSImage({ code }) {
    return <span data-testid={`ghs-img-${code}`}>{code}</span>;
  };
});

const makeFav = (overrides = {}) => ({
  cas_number: '64-17-5',
  name_en: 'Ethanol',
  name_zh: '乙醇',
  ghs_pictograms: [
    { code: 'GHS02', name_zh: '易燃' },
  ],
  ...overrides,
});

const defaultProps = {
  favorites: [],
  onClose: jest.fn(),
  onClearFavorites: jest.fn(),
  onToggleFavorite: jest.fn(),
  onViewDetail: jest.fn(),
  onPrintLabel: jest.fn(),
};

describe('FavoritesSidebar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders with role=dialog and aria-modal=true', () => {
    render(<FavoritesSidebar {...defaultProps} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  it('shows empty state when favorites list is empty', () => {
    render(<FavoritesSidebar {...defaultProps} favorites={[]} />);
    // i18n mock returns keys verbatim
    expect(screen.getByText('favorites.empty')).toBeInTheDocument();
    expect(screen.getByText('favorites.emptyHint')).toBeInTheDocument();
  });

  it('renders each favorite with its CAS number and English name', () => {
    const favs = [
      makeFav({ cas_number: '64-17-5', name_en: 'Ethanol' }),
      makeFav({ cas_number: '67-56-1', name_en: 'Methanol' }),
    ];
    render(<FavoritesSidebar {...defaultProps} favorites={favs} />);
    expect(screen.getByText('64-17-5')).toBeInTheDocument();
    expect(screen.getByText('67-56-1')).toBeInTheDocument();
    expect(screen.getByText('Ethanol')).toBeInTheDocument();
    expect(screen.getByText('Methanol')).toBeInTheDocument();
  });

  it('does not render English-only placeholders as Chinese favorite names', () => {
    render(
      <FavoritesSidebar
        {...defaultProps}
        favorites={[
          makeFav({
            name_en: 'Allyl Alcohol',
            name_zh: 'Allyl Alcohol',
          }),
        ]}
      />
    );

    expect(screen.getByText('Allyl Alcohol')).toBeInTheDocument();
    expect(screen.getAllByText('Allyl Alcohol')).toHaveLength(1);
  });

  it('renders favorite pictograms with the shared tile strip', () => {
    render(<FavoritesSidebar {...defaultProps} favorites={[makeFav()]} />);

    expect(screen.getByTestId('ghs-pictogram-strip')).toHaveAttribute(
      'data-size',
      'sm',
    );
    expect(screen.getByTestId('ghs-img-GHS02')).toBeInTheDocument();
  });

  it('clicking the backdrop calls onClose', () => {
    const onClose = jest.fn();
    render(<FavoritesSidebar {...defaultProps} onClose={onClose} />);
    // The outer div is the backdrop (role="dialog")
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking inside the panel does not call onClose', () => {
    const onClose = jest.fn();
    render(<FavoritesSidebar {...defaultProps} onClose={onClose} favorites={[makeFav()]} />);
    // Click an element inside the panel — the panel's stopPropagation
    // should prevent the backdrop handler from firing.
    fireEvent.click(screen.getByText('Ethanol'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Escape key calls onClose (via focus trap hook)', () => {
    const onClose = jest.fn();
    render(<FavoritesSidebar {...defaultProps} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('moves initial focus into the panel on open', () => {
    render(<FavoritesSidebar {...defaultProps} favorites={[makeFav()]} />);
    // Focus should be on one of the buttons inside the panel, NOT on
    // document.body.
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement.tagName).toBe('BUTTON');
  });

  it('shows the clear-all button only when favorites is non-empty', () => {
    const { rerender } = render(<FavoritesSidebar {...defaultProps} favorites={[]} />);
    expect(screen.queryByTestId('clear-favorites-btn')).not.toBeInTheDocument();

    rerender(<FavoritesSidebar {...defaultProps} favorites={[makeFav()]} />);
    expect(screen.getByTestId('clear-favorites-btn')).toBeInTheDocument();
  });

  it('clear-all button calls onClearFavorites', () => {
    const onClearFavorites = jest.fn();
    render(
      <FavoritesSidebar
        {...defaultProps}
        favorites={[makeFav()]}
        onClearFavorites={onClearFavorites}
      />
    );
    fireEvent.click(screen.getByTestId('clear-favorites-btn'));
    expect(onClearFavorites).toHaveBeenCalledTimes(1);
  });

  it('detail button invokes onViewDetail with the item', () => {
    const onViewDetail = jest.fn();
    const fav = makeFav();
    render(
      <FavoritesSidebar {...defaultProps} favorites={[fav]} onViewDetail={onViewDetail} />
    );
    fireEvent.click(screen.getByText('favorites.detail'));
    expect(onViewDetail).toHaveBeenCalledWith(fav);
  });

  it('marks only the favorite being looked up as loading', () => {
    const onViewDetail = jest.fn();
    render(
      <FavoritesSidebar
        {...defaultProps}
        favorites={[makeFav(), makeFav({ cas_number: '67-56-1', name_en: 'Methanol' })]}
        onViewDetail={onViewDetail}
        detailLoadingCas="64-17-5"
      />
    );

    const loading = screen.getByTestId('favorite-detail-btn-64-17-5');
    expect(loading).toHaveTextContent('favorites.detailLoading');
    expect(loading).toBeDisabled();
    fireEvent.click(loading);
    expect(onViewDetail).not.toHaveBeenCalled();

    const other = screen.getByTestId('favorite-detail-btn-67-56-1');
    expect(other).toHaveTextContent('favorites.detail');
    expect(other).toBeEnabled();
  });

  it('disables detail for favorites without a usable CAS number', () => {
    const onViewDetail = jest.fn();
    render(
      <FavoritesSidebar
        {...defaultProps}
        favorites={[makeFav({ cas_number: '' })]}
        onViewDetail={onViewDetail}
      />
    );

    const detailButton = screen.getByText('favorites.detail');
    expect(detailButton).toBeDisabled();
    expect(detailButton).toHaveAttribute('title', 'favorites.detailMissingCas');
    fireEvent.click(detailButton);
    expect(onViewDetail).not.toHaveBeenCalled();
  });

  it('print button invokes onPrintLabel with the item', () => {
    const onPrintLabel = jest.fn();
    const fav = makeFav();
    render(
      <FavoritesSidebar {...defaultProps} favorites={[fav]} onPrintLabel={onPrintLabel} />
    );
    fireEvent.click(screen.getByText('favorites.printLabel'));
    expect(onPrintLabel).toHaveBeenCalledWith(fav);
  });

  it('allows print for identity-only favorites with a usable CAS so App can rehydrate', () => {
    const onPrintLabel = jest.fn();
    const fav = makeFav({
      ghs_pictograms: [],
      hazard_statements: [],
      precautionary_statements: [],
      signal_word: null,
    });
    render(
      <FavoritesSidebar {...defaultProps} favorites={[fav]} onPrintLabel={onPrintLabel} />
    );

    const printButton = screen.getByText('favorites.printLabel');
    expect(printButton).not.toBeDisabled();
    fireEvent.click(printButton);
    expect(onPrintLabel).toHaveBeenCalledWith(fav);
  });

  it('disables print for favorites without a usable CAS number', () => {
    const onPrintLabel = jest.fn();
    const fav = makeFav({
      cas_number: '   ',
      ghs_pictograms: [{ code: 'GHS02', name_zh: '易燃' }],
      hazard_statements: [{ code: 'H225', text_en: 'Highly flammable.' }],
    });
    render(
      <FavoritesSidebar {...defaultProps} favorites={[fav]} onPrintLabel={onPrintLabel} />
    );

    const printButton = screen.getByText('favorites.printLabel');
    expect(printButton).toBeDisabled();
    expect(printButton).toHaveAttribute('title', 'label.favoritePrintMissingCas');
    fireEvent.click(printButton);
    expect(onPrintLabel).not.toHaveBeenCalled();
  });

  it('star toggle button invokes onToggleFavorite with the item', () => {
    const onToggleFavorite = jest.fn();
    const fav = makeFav();
    render(
      <FavoritesSidebar {...defaultProps} favorites={[fav]} onToggleFavorite={onToggleFavorite} />
    );
    // The star (remove from favorites) button has title from i18n
    fireEvent.click(screen.getByTitle('favorites.removeFavorite'));
    expect(onToggleFavorite).toHaveBeenCalledWith(fav);
  });
});
