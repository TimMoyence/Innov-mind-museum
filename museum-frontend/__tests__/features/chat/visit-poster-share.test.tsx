import '../../helpers/test-utils';
import { Alert, PixelRatio, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { makeAssistantMessage, makeChatUiMessage } from '../../helpers/factories';
import { nonNull } from '../../helpers/nonNull';
import { speakAppLanguage } from '../../helpers/real-i18n';
import {
  buildVisitSummary,
  type ChatUiMessage,
} from '@/features/chat/application/chatSessionLogic.pure';
import { VisitSummarySheetContent } from '@/features/chat/ui/VisitSummarySheetContent';

const mockCapture = jest.fn<Promise<string>, [unknown, unknown]>();
const mockShare = jest.fn<Promise<void>, [string, unknown]>();
jest.mock('react-native-view-shot', () => ({
  captureRef: (view: unknown, options: unknown) => mockCapture(view, options),
}));
jest.mock('expo-sharing', () => ({
  shareAsync: (uri: string, options: unknown) => mockShare(uri, options),
}));

const SHARE = 'Partager';
let minute = 0;
const at = () => new Date(Date.UTC(2026, 11, 28, 14, (minute += 1))).toISOString();

const visited = (title: string, photo?: string): ChatUiMessage[] => [
  makeChatUiMessage({
    text: `Que voit-on ici, ${title} ?`,
    createdAt: at(),
    image: photo ? { url: photo, expiresAt: '' } : null,
  }),
  makeAssistantMessage({ createdAt: at(), metadata: { detectedArtwork: { title } } }),
];

const open = (messages: ChatUiMessage[]) => {
  speakAppLanguage('fr');
  render(
    <VisitSummarySheetContent summary={buildVisitSummary(messages, null)} close={jest.fn()} />,
  );
};

const press = async (index = 0) => {
  await act(async () => {
    fireEvent.press(nonNull(screen.getAllByRole('button', { name: SHARE })[index]));
  });
};

const load = () => {
  fireEvent(screen.getByTestId('visit-poster-photo'), 'load');
};

const headlines = () =>
  screen
    .getAllByTestId('visit-poster-headline')
    .map(({ props }) => (props as { children: string }).children);

describe("SOU-2 · l'affiche se partage depuis le résumé", () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const platform = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    minute = 0;
    mockCapture.mockResolvedValue('/tmp/affiche.png');
    mockShare.mockResolvedValue(undefined);
  });

  afterEach(() => {
    Platform.OS = platform;
    jest.restoreAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('offers one poster per artwork, the last one seen first', async () => {
    open([...visited('A'), ...visited('B'), ...visited('C'), ...visited('A')]);
    await press();

    expect(headlines()).toEqual([
      'Que voit-on ici, A ?',
      'Que voit-on ici, C ?',
      'Que voit-on ici, B ?',
    ]);
  });

  it('has nothing to share without an artwork', () => {
    open([makeChatUiMessage({ text: 'Bonjour ?' })]);

    expect(screen.queryByRole('button', { name: SHARE })).toBeNull();
  });

  it.each([
    ['ios', 3, 360, 450],
    ['ios', 2, 540, 675],
    ['android', 3, 1080, 1350],
  ] as const)(
    'hands a 1080 × 1350 PNG over on %s, density %i',
    async (os, density, width, height) => {
      Platform.OS = os;
      jest.spyOn(PixelRatio, 'get').mockReturnValue(density);
      open(visited('A'));
      await press();
      await press();

      expect(mockCapture).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ format: 'png', width, height }),
      );
      expect(mockShare).toHaveBeenCalledWith(
        'file:///tmp/affiche.png',
        expect.objectContaining({ mimeType: 'image/png', UTI: 'public.png' }),
      );
    },
  );

  it('shares the poster under the finger, not another one', async () => {
    open([...visited('A'), ...visited('B')]);
    await press();
    await press(1);
    await press(0);

    const posters = mockCapture.mock.calls.map(([view]) => view);
    expect(posters).toHaveLength(2);
    expect(posters[0]).not.toBe(posters[1]);
  });

  it('waits for the photo', async () => {
    open(visited('A', 'file:///photo.jpg'));
    await press();
    await press();
    expect(mockCapture).not.toHaveBeenCalled();

    load();
    await press();
    expect(mockCapture).toHaveBeenCalledTimes(1);
  });

  it('shares the title when the photo has expired', async () => {
    open(visited('A', 'https://expired.test/photo.jpg'));
    await press();
    fireEvent(screen.getByTestId('visit-poster-photo'), 'error');
    expect(screen.queryByTestId('visit-poster-photo')).toBeNull();
    await press();

    expect(mockShare).toHaveBeenCalledTimes(1);
  });

  it('says nothing when the visitor closes the share sheet', async () => {
    open(visited('A'));
    await press();
    await press();

    expect(mockShare).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: SHARE })).toBeEnabled();
  });

  it('says so when the image cannot be made, and lets the visitor try again', async () => {
    const said = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockCapture.mockRejectedValueOnce(new Error('no space left'));
    open(visited('A'));
    await press();
    await press();
    expect(said).toHaveBeenCalledTimes(1);
    expect(mockShare).not.toHaveBeenCalled();

    await press();
    expect(mockShare).toHaveBeenCalledTimes(1);
  });
});
