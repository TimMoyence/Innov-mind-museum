import { maskPersonalData } from '@shared/pii/mask-personal-data';

describe('maskPersonalData in the scripts the app speaks', () => {
  it.each([
    ['Arabic digits', 'هل رقمي ٠٦١٢٣٤٥٦٧٨؟', '[PHONE]'],
    ['Persian digits', 'رقم ۰۶۱۲۳۴۵۶۷۸', '[PHONE]'],
    ['Arabic digits glued to a word', 'اتصل ب٠٦١٢٣٤٥٦٧٨', '[PHONE]'],
    ['full-width digits', '私の番号は０９０－１２３４－５６７８ですか？', '[PHONE]'],
    ['digits inside Japanese', '私の番号は09012345678です。', '[PHONE]'],
    ['digits inside Chinese', '我的电话是13812345678，请记住', '[PHONE]'],
    ['a full-width email', 'marie＠example.com に書けますか？', '[EMAIL]'],
    ['an email inside Japanese', '私はmarie@example.comです', '[EMAIL]'],
    ['a phone after a Chinese label', '电话:138-1234-5678', '[PHONE]'],
    ['a phone after a full-width colon', '电话：138-1234-5678？', '[PHONE]'],
    ['a phone after an Arabic label', 'هاتف:0612345678', '[PHONE]'],
    ['a card after a Chinese label', '卡号:4111111111111111', '[CARD]'],
    ['an IBAN after a Japanese label', '口座:FR7630006000011234567890189', '[IBAN]'],
    ['Japanese long marks', '電話は090ー1234ー5678ですか？', '[PHONE]'],
    ['minus signs', '０９０−１２３４−５６７８', '[PHONE]'],
    ['en dashes', 'Mon numéro 06–12–34–56–78 ?', '[PHONE]'],
    ['curly quotes', '“13812345678”吗', '[PHONE]'],
    ['direction marks', 'رقمي \u202D0612345678\u202C', '[PHONE]'],
    ['an area code in brackets', '電話は(03)1234-5678です', '[PHONE]'],
    ['an ideographic full stop in an email', 'marie@example。com です', '[EMAIL]'],
    ['ideographic full stops all along a domain', 'marie@mail。example。com です', '[EMAIL]'],
    ['an area code in the middle', '電話は03(1234)5678です', '[PHONE]'],
    ['a zero in brackets', 'Call +33(0)612345678', '[PHONE]'],
    ['half-width long marks', '090ｰ1234ｰ5678', '[PHONE]'],
    ['a quoted number after a label', 'Tel:"0612345678"', '[PHONE]'],
    ['a card inside Chinese', '卡号4111 1111 1111 1111吗？', '[CARD]'],
    ['an IBAN inside Japanese', '口座はFR7630006000011234567890189です', '[IBAN]'],
  ])('masks %s', (_case, input, label) => {
    const { text, count } = maskPersonalData(input);

    expect(count).toBe(1);
    expect(text).toContain(label);
    expect(text).not.toMatch(/[\p{Nd}@＠]/u);
  });

  it.each([
    ['an email', 'メールはmarie@example.com。2枚目の絵は？', '[EMAIL]', 'marie'],
    ['a phone', '電話は09012345678。2枚目の絵は？', '[PHONE]', '0901'],
  ])('masks %s when the next sentence starts with a digit', (_case, input, label, secret) => {
    const { text, count } = maskPersonalData(input);

    expect(count).toBe(1);
    expect(text).toContain(label);
    expect(text).not.toContain(secret);
  });

  it.each([
    ['My number is (415) 555-2671, who painted it?', '2671'],
    ['Call +1 (415) 555-2671', '2671'],
    ['Call 1 (415) 555-2671', '2671'],
    ['Tel: (03) 1234-5678', '5678'],
    ['Ring (020) 1946 0958 please', '0958'],
    ['Meine Nummer ist 030 1234567', '1234567'],
    ['Meine Nummer ist (030) 1234567', '1234567'],
    ['Numéro 20 12 34 56 78', '56'],
    ['Card 1111 1111 1111 1111', '1111'],
    ['我的电话是13812345678 1889', '5678'],
    ['Ma carte 4111111111111111 1889', '1111'],
  ])('masks the whole number in « %s »', (input, secret) => {
    const { text, count } = maskPersonalData(input);

    expect(count).toBe(1);
    expect(text).not.toContain(secret);
  });

  it.each([
    '１４３４年に描かれましたか？',
    '这幅画是1434年画的吗？',
    'هل رُسمت سنة ١٤٣٤؟',
    'モナ・リザは1503～1506年ですか',
    'La guerre de 1914–1918 ?',
    '“Guernica”是1937年画的吗？',
    '1914ー1918年の戦争？',
    '作品：モナ・リザ、1503年。',
    'Vinci (1452–1519) ?',
    '作品番号：1960.17.2ですか？',
    'Inv. 1960.17.2 ?',
    '我2026-12-31参观',
    'Visite le 2026-12-31 ?',
    '1889–1890–1891 ?',
    '1889 1890 1891 ?',
    'Salle (12) 1503 1506 ?',
    'Monet (1840-1926) 1872 ?',
    'Peint en 1872 1874 (12) ?',
    'Dimensions 116 (46) 89 (35) cm ?',
    '1889(1890)',
    '《モナ・リザ》は1503。1506年？',
  ])('leaves « %s » as it was written', (input) => {
    expect(maskPersonalData(input)).toEqual({ text: input, count: 0 });
  });
});
