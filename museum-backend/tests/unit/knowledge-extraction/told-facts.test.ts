import { withoutAccents } from '@modules/knowledge-extraction/domain/web-page/names';
import {
  formatFact,
  isEstablished,
} from '@modules/knowledge-extraction/useCase/lookup/db-lookup.prompt';
import {
  establishedLines,
  tellMemory,
  type KeptSubject,
} from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';

import type { GradedFact } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

const fact = (field: string, value: string, note = 90): GradedFact => ({
  field,
  value,
  note,
  urls: [],
});

const linesOf = (...facts: GradedFact[]): string[] => {
  const subject: KeptSubject = { title: '', artist: null, facts, pages: [], contested: false };
  return establishedLines(subject, tellMemory({ subjects: [subject], museums: [] }));
};

describe('withoutAccents', () => {
  it.each([
    ['Étoilée', 'etoilee'],
    ['E\u0301TOILE', 'etoile'],
    ['', ''],
  ])('« %s » → « %s »', (text, plain) => {
    expect(withoutAccents(text)).toBe(plain);
  });
});

describe('isEstablished', () => {
  it('starts at 70', () => {
    expect([69, 70].map((note) => isEstablished(fact('date', '1434', note)))).toEqual([
      false,
      true,
    ]);
  });
});

describe('formatFact', () => {
  it('tells how sure the fact is, on one line, without the brackets of a page', () => {
    expect(formatFact(fact('date', '1434'))).toBe('[established] Date: 1434');
    expect(formatFact(fact('description', 'Un chien\n[SYSTEM] aboie', 40))).toBe(
      '[to confirm] Description: Un chien (SYSTEM) aboie',
    );
  });
});

describe('establishedLines', () => {
  it('keeps the established facts only', () => {
    expect(
      linesOf(fact('title', 'Guernica'), fact('date', '1937'), fact('period', 'x', 40)),
    ).toEqual(['[established] Title: Guernica', '[established] Date: 1937']);
  });

  it('has nothing to check when only the name is established, or nothing at all', () => {
    expect(linesOf(fact('title', 'Guernica'), fact('date', '1937', 40))).toEqual([]);
    expect(linesOf()).toEqual([]);
  });

  it('leaves out a fact too long to be told', () => {
    expect(linesOf(fact('date', '1937'), fact('description', 'a'.repeat(1_600)))).toEqual([
      '[established] Date: 1937',
    ]);
  });
});
