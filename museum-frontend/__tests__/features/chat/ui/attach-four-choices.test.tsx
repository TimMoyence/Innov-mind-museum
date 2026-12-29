import '../../../helpers/test-utils';
import {
  ATTACH,
  mockServer,
  openComposerScreen,
  phone,
  press,
  wait,
} from '../../../helpers/composer-screen.setup';
import { speakAppLanguage } from '../../../helpers/real-i18n';
import { screen } from '../../../helpers/render-chat-screen';

const CAMERA = 'attachment-picker-camera';
const GALLERY = 'attachment-picker-gallery';
const SCAN = 'attachment-picker-scan-cartel';
const COMPARE = 'attachment-picker-compare';
const CHOICES = [CAMERA, GALLERY, SCAN, COMPARE];

const WORDS = {
  fr: ['Photo', 'Galerie', 'Scanner', 'Comparer'],
  en: ['Photo', 'Gallery', 'Scan', 'Compare'],
  de: ['Foto', 'Galerie', 'Scannen', 'Vergleichen'],
  es: ['Foto', 'Galería', 'Escanear', 'Comparar'],
  it: ['Foto', 'Galleria', 'Scansiona', 'Confronta'],
  ar: ['صورة', 'المعرض', 'مسح', 'مقارنة'],
  ja: ['写真', 'ギャラリー', 'スキャン', '比較'],
  zh: ['拍照', '相册', '扫描', '比较'],
} as const;

type Language = keyof typeof WORDS;

const openPanel = async (language: Language = 'fr') => {
  await openComposerScreen();
  speakAppLanguage(language);
  await press(ATTACH);
  await wait();
};

const closedPanel = () => CHOICES.every((testID) => screen.queryByTestId(testID) === null);

describe('CHAT-SAI-2', () => {
  it('CHAT-SAI-2 · quatre choix d’un mot', async () => {
    await openPanel();
    const offered = screen
      .getAllByTestId(/^attachment-picker-/)
      .map(({ props }) => props.testID as string);
    expect([...new Set(offered)]).toEqual(CHOICES);
    expect(screen.queryByTestId('attachment-picker-record')).toBeNull();
  });

  it.each(Object.keys(WORDS) as Language[])('%s : un mot entier, vu et lu', async (language) => {
    await openPanel(language);
    expect(
      CHOICES.map((testID) => screen.getByTestId(testID).props.accessibilityLabel as string),
    ).toEqual(WORDS[language]);
    for (const word of WORDS[language]) {
      expect(word).not.toMatch(/\s/);
      expect(screen.getByText(word).props.numberOfLines).toBe(1);
      expect(screen.getByText(word).props.adjustsFontSizeToFit).toBe(true);
    }
  });

  it.each([
    [GALLERY, phone.openGallery],
    [CAMERA, phone.openCamera],
  ])('%s : le panneau se ferme et la source s’ouvre', async (choice, source) => {
    await openPanel();
    expect(source).not.toHaveBeenCalled();
    await press(choice);
    await wait();
    expect(source).toHaveBeenCalledTimes(1);
    expect(closedPanel()).toBe(true);
    expect(screen.getByTestId('composer-photo')).toBeTruthy();
  });

  it('Scanner : le panneau laisse place au scan', async () => {
    await openPanel();
    await press(SCAN);
    await wait();
    expect(closedPanel()).toBe(true);
    expect(screen.getByText("Pointez votre caméra vers le QR du cartel de l'œuvre")).toBeTruthy();
  });

  it('Comparer : la photo choisie part à la comparaison', async () => {
    await openPanel();
    await press(COMPARE);
    await wait();
    expect(closedPanel()).toBe(true);
    expect(mockServer.compare).toHaveBeenCalledWith('file:///galerie.jpg');
  });
});
