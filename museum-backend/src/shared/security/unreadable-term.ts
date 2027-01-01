import { createHash } from 'node:crypto';

export const unreadableTerm = (term: string): string =>
  createHash('sha256').update(term.toLowerCase().trim()).digest('hex');
