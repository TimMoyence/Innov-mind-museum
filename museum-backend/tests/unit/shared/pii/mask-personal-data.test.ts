import { maskPersonalData } from '@shared/pii/mask-personal-data';

describe('maskPersonalData', () => {
  describe('email detection', () => {
    it('replaces a standard email', () => {
      const result = maskPersonalData('Contact me at john@example.com please');
      expect(result.text).toBe('Contact me at [EMAIL] please');
      expect(result.count).toBe(1);
    });

    it('replaces multiple emails', () => {
      const result = maskPersonalData('john@a.com and jane@b.org');
      expect(result.text).toBe('[EMAIL] and [EMAIL]');
      expect(result.count).toBe(2);
    });

    it('handles emails with dots and plus signs', () => {
      const result = maskPersonalData('user.name+tag@sub.domain.co.uk');
      expect(result.text).toBe('[EMAIL]');
      expect(result.count).toBe(1);
    });
  });

  describe('phone detection', () => {
    it('replaces international format +33', () => {
      const result = maskPersonalData('Call +33 6 12 34 56 78');
      expect(result.text).toBe('Call [PHONE]');
      expect(result.count).toBe(1);
    });

    it('replaces US format +1-555-123-4567', () => {
      const result = maskPersonalData('My number is +1-555-123-4567.');
      expect(result.text).toContain('[PHONE]');
      expect(result.count).toBe(1);
    });

    it('replaces local French format 06 12 34 56 78', () => {
      const result = maskPersonalData('Appelez-moi au 06 12 34 56 78');
      expect(result.text).toContain('[PHONE]');
      expect(result.count).toBe(1);
    });

    it('does not replace short numbers (< 7 digits)', () => {
      const result = maskPersonalData('Room 42 in 1874');
      expect(result.text).toBe('Room 42 in 1874');
      expect(result.count).toBe(0);
    });
  });

  describe('dates, opening hours and counts', () => {
    it.each([
      'Di-So 10.00-18.00',
      'Di-So 09.30 - 18.00',
      'Lu-Ve 10.00-12.00 14.00-18.00',
      'Lu-Ve 10.00 - 12.00 14.00-18.00',
      'Monet, du 12.03.2027 au 14.06.2027',
      'Monet 12.03.2027-14.06.2027',
      'Monet 12-03-2027 14-06-2027',
      'Open until 12-31-2027',
      'Plus de 1 200 000 objets',
      '1.200.000 Objekte',
      'Monet 12.03-14.06.2027',
      'Ouvert 01.05-30.09',
      'Monet 12.03.27-14.06.27',
      'Vernissage 12.03.2027 18.30 Uhr',
      '2027.03.12-2027.06.14',
    ])('leaves « %s » as it was written', (input) => {
      expect(maskPersonalData(input)).toEqual({ text: input, count: 0 });
    });

    it.each([
      ['138-1234-5678', '[PHONE]'],
      ['06.12.34.56.78', '[PHONE]'],
      [['12', '34', '15', '22'].join('.'), '[PHONE]'],
      ['12.34 15.22', '[PHONE]'],
      ['10.00-18.00 06 12 34 56 78', '[CARD]'],
      ['+33 1 200 000', '[PHONE]'],
      ['1 415 555 2671', '[PHONE]'],
      ['061 200 000', '[PHONE]'],
      ['tel 5 123 456', 'tel [PHONE]'],
      ['2 345 678.', '[PHONE].'],
      ['01.02.03 04.05', '[PHONE]'],
      ['06.12-15.22 18', '[PHONE]'],
    ])('still masks « %s »', (input, masked) => {
      expect(maskPersonalData(input).text).toBe(masked);
    });
  });

  describe('mixed and edge cases', () => {
    it('replaces both email and phone in same text', () => {
      const result = maskPersonalData('Email: user@test.com, Tel: +33 6 12 34 56 78');
      expect(result.text).toContain('[EMAIL]');
      expect(result.text).toContain('[PHONE]');
      expect(result.count).toBe(2);
    });

    it('returns text unchanged when no PII found', () => {
      const text = 'Tell me about Water Lilies by Monet, painted in 1906';
      const result = maskPersonalData(text);
      expect(result.text).toBe(text);
      expect(result.count).toBe(0);
    });

    it('handles empty string', () => {
      const result = maskPersonalData('');
      expect(result.text).toBe('');
      expect(result.count).toBe(0);
    });

    it('does not false-positive on art-related years', () => {
      const text = 'The painting from 1874 by Monet is in Room 12';
      const result = maskPersonalData(text);
      expect(result.text).toBe(text);
      expect(result.count).toBe(0);
    });
  });
});
