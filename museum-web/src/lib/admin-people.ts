import { createContext, useContext } from 'react';

import { allOf, type AdminPersonDTO, type Audience, type AudienceChoice } from '@/lib/admin-types';
import { displayName } from '@/lib/display-name';
import type { Dictionary } from '@/lib/i18n';

type PeopleDict = Dictionary['admin']['people'];

export const AUDIENCE_CHOICES = allOf<AudienceChoice>({
  visitor: true,
  team: true,
  store_tester: true,
  automated: true,
});

export const AUDIENCES: readonly Audience[] = [...AUDIENCE_CHOICES, 'to_confirm'];

export const AUDIENCE_BADGE_CLASSES: Readonly<Record<Audience, string>> = {
  visitor: 'bg-green-100 text-green-800',
  team: 'bg-blue-100 text-blue-800',
  store_tester: 'bg-purple-100 text-purple-800',
  automated: 'bg-gray-100 text-gray-700',
  to_confirm: 'bg-amber-100 text-amber-900',
};

export const personName = (
  { id, guest, email, ...names }: AdminPersonDTO,
  dict: PeopleDict,
): string =>
  guest ? dict.guest.replace('{id}', String(id)) : displayName({ ...names, email: email ?? '' });

export const questionCount = (count: number, dict: PeopleDict): string => {
  if (count === 0) return dict.noQuestion;
  return count === 1 ? dict.oneQuestion : dict.manyQuestions.replace('{count}', String(count));
};

export const audienceReason = (
  { role, audience: { reason } }: AdminPersonDTO,
  dict: PeopleDict,
): string => {
  if (reason.kind === 'role' && role !== 'visitor') return dict.roleReasons[role];
  if (reason.kind === 'network' && reason.network !== null) {
    return dict.namedNetwork.replace('{name}', reason.network);
  }
  return dict.reasons[reason.kind];
};

export const PeopleRefresh = createContext<() => void>(() => undefined);

export const usePeopleRefresh = (): (() => void) => useContext(PeopleRefresh);
