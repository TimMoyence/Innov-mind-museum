import { useSyncExternalStore } from 'react';

interface Notebook {
  seen: string[];
  questions: { artworkId: string; question: string }[];
}

const KEY = 'musaium.carnet';
const EMPTY: Notebook = { seen: [], questions: [] };
const listeners = new Set<() => void>();
let cache: { raw: string | null; notebook: Notebook } = { raw: null, notebook: EMPTY };

let unsaved: string | null = null;

const load = (): string | null => {
  try {
    return unsaved ?? sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};

const read = (): Notebook => {
  const raw = load();
  if (raw === cache.raw) return cache.notebook;
  let notebook = EMPTY;
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<Notebook> | null;
    if (Array.isArray(saved?.seen) && Array.isArray(saved.questions)) {
      notebook = { seen: saved.seen, questions: saved.questions };
    }
  } catch {
    notebook = EMPTY;
  }
  cache = { raw, notebook };
  return notebook;
};

const write = (notebook: Notebook) => {
  const raw = JSON.stringify(notebook);
  try {
    sessionStorage.setItem(KEY, raw);
    unsaved = null;
  } catch {
    unsaved = raw;
  }
  for (const notify of listeners) notify();
};

export const recordSeen = (artworkId: string) => {
  const { seen, questions } = read();
  if (!seen.includes(artworkId)) write({ seen: [...seen, artworkId], questions });
};

export const recordQuestion = (artworkId: string, question: string) => {
  recordSeen(artworkId);
  const { seen, questions } = read();
  if (questions.some((kept) => kept.artworkId === artworkId && kept.question === question)) return;
  write({ seen, questions: [...questions, { artworkId, question }] });
};

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

export const useNotebook = (): Notebook => useSyncExternalStore(subscribe, read, () => EMPTY);
