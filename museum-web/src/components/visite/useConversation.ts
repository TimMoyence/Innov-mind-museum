import { useEffect, useRef, useState } from 'react';

import type { Answer } from '@/content/answers';

import type { Reply } from './Composeur';

export type Opening = 'photo' | 'voice' | 'typed' | 'compare';

export interface Exchange {
  id: number;
  question?: string;
  level?: Answer['level'];
  photo?: boolean;
  compared?: boolean;
  live?: boolean;
  answer?: Pick<Answer, 'text' | 'sources'> & Partial<Answer>;
}

const VIEWFINDER_MS = 1_500;
const VOICE_MS = 1_500;
const DRAFT_MS = 350;
const TYPING_MS = 750;
const TYPING_STEPS = 15;
const THINKING_MS = 1_000;

const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const useConversation = () => {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [stage, setStage] = useState<Opening | null>(null);
  const [typed, setTyped] = useState('');
  const turn = useRef(0);
  const ids = useRef(0);

  useEffect(
    () => () => {
      turn.current = -1;
    },
    [],
  );

  const settle = () => {
    turn.current += 1;
    setStage(null);
    setTyped('');
    setExchanges((all) => all.filter(({ answer, compared, live }) => answer ?? compared ?? live));
    return turn.current;
  };

  const append = (exchange: Omit<Exchange, 'id'>): number => {
    ids.current += 1;
    const id = ids.current;
    setExchanges((all) => [
      ...all.filter(
        ({ question, level, compared }) =>
          !(exchange.compared !== undefined && compared !== undefined) &&
          !(exchange.level && level) &&
          (exchange.live ?? (question === undefined || question !== exchange.question)),
      ),
      { ...exchange, id },
    ]);
    return id;
  };

  const complete = (id: number, part: Partial<Exchange>) => {
    setExchanges((all) =>
      all.map((exchange) => (exchange.id === id ? { ...exchange, ...part } : exchange)),
    );
  };

  const type = async (question: string, wait: (ms: number) => Promise<boolean>) => {
    setStage('typed');
    for (let step = 1; step <= TYPING_STEPS; step += 1) {
      setTyped(question.slice(0, Math.ceil((question.length * step) / TYPING_STEPS)));
      if (!(await wait(TYPING_MS / TYPING_STEPS))) return false;
    }
    return wait(DRAFT_MS);
  };

  const ask = async (answer: Answer, opening?: Opening) => {
    const { question, level } = answer;
    const mine = settle();
    const photo = opening === 'photo';
    if (isStill()) {
      append({ question, level, photo, answer });
      return;
    }
    const wait = async (ms: number) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return turn.current === mine;
    };
    if (photo || opening === 'voice') {
      setStage(opening);
      if (!(await wait(photo ? VIEWFINDER_MS : VOICE_MS))) return;
    }
    if ((photo || opening === 'typed') && !(await type(question, wait))) return;
    setStage(null);
    setTyped('');
    const id = append({ question, level, photo });
    if (await wait(THINKING_MS)) complete(id, { answer });
  };

  const compare = async () => {
    const mine = settle();
    const id = append({ compared: isStill() });
    if (isStill()) return;
    await new Promise((resolve) => setTimeout(resolve, THINKING_MS));
    if (turn.current === mine) complete(id, { compared: true });
  };

  const converse = async (question: string, reply: Promise<Reply>): Promise<Reply> => {
    settle();
    const id = append({ question, live: true });
    try {
      const answer = await reply;
      setExchanges((all) =>
        all.filter((exchange) => exchange.id === id || exchange.question !== question),
      );
      complete(id, { answer });
      return answer;
    } catch (error) {
      setExchanges((all) => all.filter((exchange) => exchange.id !== id));
      throw error;
    }
  };

  return { exchanges, stage, typed, ask, compare, converse, settle };
};
