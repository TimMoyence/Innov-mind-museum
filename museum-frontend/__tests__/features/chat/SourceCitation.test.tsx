import { render, screen, fireEvent } from '@testing-library/react-native';

import '../../helpers/test-utils';
import { makeCitationSource } from '../../helpers/factories';

import { SourceCitation } from '@/features/chat/ui/SourceCitation';

const open = () => {
  fireEvent.press(screen.getByTestId('source-citation-marker'));
};

describe('SourceCitation', () => {
  const onLinkPress = jest.fn(() => false);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing without a source', () => {
    const { toJSON } = render(<SourceCitation sources={[]} onLinkPress={onLinkPress} />);
    expect(toJSON()).toBeNull();
  });

  it('exposes the marker as a labelled button', () => {
    render(<SourceCitation sources={[makeCitationSource()]} onLinkPress={onLinkPress} />);
    expect(screen.getByRole('button', { name: 'chat.sources.count' })).toBeTruthy();
  });

  it('opens the bottom-sheet showing title + quote when the marker is tapped', () => {
    const source = makeCitationSource({
      title: 'Mona Lisa — Wikidata',
      quote: 'The Mona Lisa is a half-length portrait painting by Leonardo da Vinci.',
    });
    render(<SourceCitation sources={[source]} onLinkPress={onLinkPress} />);
    expect(screen.queryByText('Mona Lisa — Wikidata')).toBeNull();

    open();

    expect(screen.getByText('Mona Lisa — Wikidata')).toBeTruthy();
    expect(
      screen.getByText('The Mona Lisa is a half-length portrait painting by Leonardo da Vinci.'),
    ).toBeTruthy();
  });

  it('hands the URL to the link handler and closes the sheet', () => {
    const source = makeCitationSource({ url: 'https://www.wikidata.org/wiki/Q12418' });
    render(<SourceCitation sources={[source]} onLinkPress={onLinkPress} />);

    open();
    fireEvent.press(screen.getByTestId('source-citation-open-url'));

    expect(onLinkPress).toHaveBeenCalledWith('https://www.wikidata.org/wiki/Q12418');
    expect(screen.queryByTestId('source-citation-close')).toBeNull();
  });

  it('still opens when the quote is an empty string', () => {
    const source = makeCitationSource({ title: 'Source without quote', quote: '' });
    render(<SourceCitation sources={[source]} onLinkPress={onLinkPress} />);

    open();

    expect(screen.getByText('Source without quote')).toBeTruthy();
  });
});
