import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';

import {
  makeAuthTokens,
  makeAuthUser,
  makeCreateSessionResponse,
  makeGetSessionResponse,
  makeListSessionsResponse,
  makePostMessageResponse,
} from './factories';

const DAY_SECONDS = 24 * 60 * 60;
export const TRIAL_SECONDS = 30 * DAY_SECONDS;
const TRIAL_QUESTIONS = 3;

type Owner = 'guest' | 'account' | 'nobody';

export interface ServerCall {
  owner: Owner;
  route: string;
  key: string | undefined;
  body: unknown;
}

interface Refusal {
  status: number;
  code: string;
}

const tokenOf = (id: number, isGuest: boolean): string =>
  `e30.${btoa(JSON.stringify({ id, role: 'visitor', ...(isGuest && { guest: true }) }))}.signature`;

export const makeSessionOf = (id: number, isGuest = false) =>
  makeAuthTokens({
    accessToken: tokenOf(id, isGuest),
    refreshToken: `${isGuest ? 'guest' : 'account'}-refresh-${String(id)}`,
    refreshExpiresIn: isGuest ? TRIAL_SECONDS : 14 * DAY_SECONDS,
    user: makeAuthUser({ id, onboardingCompleted: false }),
  });

const LIMIT: Refusal = { status: 403, code: 'GUEST_LIMIT_REACHED' };
export const FULL: Refusal = { status: 403, code: 'GUEST_TRIAL_FULL' };
export const EXPIRED: Refusal = { status: 401, code: 'UNAUTHORIZED' };
export const BROKEN: Refusal = { status: 500, code: 'INTERNAL_ERROR' };
export const MISSING: Refusal = { status: 404, code: 'NOT_FOUND' };

const readBody = (data: unknown): unknown => {
  if (typeof data !== 'string') return data;
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return data;
  }
};

export const createGuestServer = () => {
  const calls: ServerCall[] = [];
  const refusals = new Map<string, Refusal>();
  const held = new Map<string, Promise<void>>();
  let conversations: { id: string; owner: Owner }[] = [];
  let consents: { owner: Owner; scope: string }[] = [];
  let isOnline = true;
  let asked = 0;
  let opened = 0;

  const ask = (owner: Owner) => {
    if (owner === 'guest') {
      if (asked >= TRIAL_QUESTIONS) return LIMIT;
      asked += 1;
    }
    return makePostMessageResponse({
      message: {
        id: `answer-${String(calls.length)}`,
        role: 'assistant',
        text: `Réponse ${String(calls.length)}`,
        createdAt: new Date().toISOString(),
      },
    });
  };

  const openConversation = (owner: Owner) => {
    opened += 1;
    const id = `conversation-${String(opened)}`;
    conversations.push({ id, owner });
    const response = makeCreateSessionResponse();
    return { session: { ...response.session, id } };
  };

  const listOf = (owner: Owner) => {
    const [sample] = makeListSessionsResponse().sessions;
    return makeListSessionsResponse({
      sessions: conversations
        .filter((conversation) => conversation.owner === owner)
        .map(({ id }) => ({ ...sample, id, title: id })) as never,
    });
  };

  const readConversation = (id: string) => {
    const response = makeGetSessionResponse({ messages: [] });
    return { ...response, session: { ...response.session, id, title: id, museumName: null } };
  };

  const eraseConversation = (id: string) => {
    conversations = conversations.filter((conversation) => conversation.id !== id);
    return { sessionId: id, deleted: true };
  };

  const claim = () => {
    conversations = conversations.map(({ id }) => ({ id, owner: 'account' }));
    return { conversations: conversations.length };
  };

  const eraseTrial = () => {
    const kept = conversations.filter(({ owner }) => owner !== 'guest');
    const erased = conversations.length - kept.length;
    conversations = kept;
    return { conversations: erased };
  };

  const answer = (route: string, owner: Owner, body: unknown): unknown => {
    if (route === 'POST /api/auth/guest') return makeSessionOf(7, true);
    if (route === 'POST /api/auth/refresh') {
      const { refreshToken } = body as { refreshToken: string };
      return makeSessionOf(
        refreshToken.startsWith('guest') ? 7 : 8,
        refreshToken.startsWith('guest'),
      );
    }
    if (owner === 'nobody') return EXPIRED;
    if (route === 'POST /api/auth/guest/claim') return claim();
    if (route === 'DELETE /api/auth/guest/conversations') return eraseTrial();
    if (route === 'GET /api/auth/me') return { user: makeAuthUser() };
    if (route === 'GET /api/auth/consent') {
      return {
        consents: consents
          .filter((consent) => consent.owner === owner)
          .map(({ scope }) => ({ scope, revokedAt: null, grantedAt: new Date().toISOString() })),
      };
    }
    if (route === 'POST /api/auth/consent') {
      consents = [...consents, { owner, scope: (body as { scope: string }).scope }];
      return {};
    }
    if (route === 'GET /api/chat/sessions') return listOf(owner);
    if (route === 'POST /api/chat/sessions') return openConversation(owner);
    if (/^POST .*\/(messages|audio|compare)$/.test(route)) return ask(owner);
    const id = route.split('/').at(-1) ?? '';
    if (route.startsWith('GET /api/chat/sessions/')) return readConversation(id);
    if (route.startsWith('DELETE /api/chat/sessions/')) return eraseConversation(id);
    return MISSING;
  };

  const isRefusal = (value: unknown): value is Refusal =>
    typeof value === 'object' && value !== null && 'code' in value && 'status' in value;

  const adapter = async (config: InternalAxiosRequestConfig) => {
    const path = (config.url ?? '').split('?')[0] ?? '';
    const route = `${(config.method ?? 'get').toUpperCase()} ${path}`;
    const headers = AxiosHeaders.from(config.headers);
    const token = String(headers.get('Authorization') ?? '');
    const owner: Owner =
      token === '' ? 'nobody' : token.includes(tokenOf(7, true)) ? 'guest' : 'account';
    if (!isOnline) throw new AxiosError('Network Error', 'ERR_NETWORK', config);

    const body = readBody(config.data);
    const key = headers.get('Idempotency-Key');
    calls.push({ owner, route, key: key ? String(key) : undefined, body });
    await held.get(route);
    const data = refusals.get(route) ?? answer(route, owner, body);
    const status = isRefusal(data) ? data.status : 200;
    const response = {
      data: isRefusal(data) ? { error: { code: data.code, message: data.code } } : data,
      status,
      statusText: '',
      headers: {},
      config,
    };
    if (status < 400) return response;
    throw new AxiosError(String(status), undefined, config, null, response);
  };

  return {
    adapter,
    calls: (route: string): ServerCall[] => calls.filter((call) => call.route === route),
    questions: (): ServerCall[] =>
      calls.filter(({ route }) => /^POST .*\/(messages|audio|compare)$/.test(route)),
    conversationsOf: (owner: Owner): string[] =>
      conversations.filter((conversation) => conversation.owner === owner).map(({ id }) => id),
    grantedBy: (owner: Owner): string[] =>
      consents.filter((consent) => consent.owner === owner).map(({ scope }) => scope),
    refuse: (route: string, refusal: Refusal | null): void => {
      if (refusal) refusals.set(route, refusal);
      else refusals.delete(route);
    },
    hold: (route: string): (() => void) => {
      let release: () => void = () => undefined;
      held.set(
        route,
        new Promise((resolve) => {
          release = () => {
            held.delete(route);
            resolve();
          };
        }),
      );
      return () => {
        release();
      };
    },
    setOnline: (next: boolean): void => {
      isOnline = next;
    },
  };
};
