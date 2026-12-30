import { describe, it, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { commandsOf, entryOf, playFlow } from './helpers/maestro-commands.mjs';
import { MAESTRO_DIR, flowNames, readFlow } from './helpers/maestro-flows.mjs';

const ENTRY = 'helpers/signed-in.yaml';
const CHAT_ENTRY = 'helpers/chat-entry.yaml';
const SHARED_ACCOUNT = 'e2e-test-login@test.musaium.dev';
const BANNER = 'analytics-consent-banner';
const DISMISS_PASSWORD = 'helpers/dismiss-save-password.yaml';
const LOGIN_SCREEN = ['Welcome back', 'Bon retour', 'email-input', 'password-input', 'auth-submit'];

const homeTitle = (locale) =>
  JSON.parse(
    readFileSync(resolve(MAESTRO_DIR, `../shared/locales/${locale}/translation.json`), 'utf8'),
  ).empty.chat.title;

const homeOf = (commands) => {
  const home = commands.at(-1).extendedWaitUntil.visible.text;
  expect(LOGIN_SCREEN.some((element) => new RegExp(`^(${home})$`).test(element))).toBe(false);
  for (const title of ['fr', 'en'].map(homeTitle)) {
    expect(title).toMatch(new RegExp(`^(${home})$`));
  }
  return homeTitle('fr');
};

const phone = ({ home, reopensOn, banner = true }) => {
  let screen = [];
  return {
    platform: 'Android',
    screen: () => screen,
    apply: (name, target) => {
      if (name === 'launchApp' && target.clearState) {
        screen = banner
          ? [...LOGIN_SCREEN, BANNER, 'analytics-consent-decline']
          : [...LOGIN_SCREEN];
      } else if (name === 'launchApp') {
        screen = reopensOn === 'home' ? [home] : [...LOGIN_SCREEN];
      } else if (target === 'auth-submit') {
        screen = [home];
      }
    },
  };
};

const open = (env, device) => {
  const home = homeOf(commandsOf(ENTRY));
  const played = playFlow(ENTRY, { env, device: phone({ home, ...device }) });
  return {
    names: played.map(({ name }) => name),
    targets: played.map(({ target }) => target),
    launches: played.filter(({ name }) => name === 'launchApp').map(({ target }) => target),
    last: played.at(-1).target,
    home,
  };
};

describe('SESSION-MAESTRO-3', () => {
  it("SESSION-MAESTRO-3 · l'entrée commune repart de zéro ou reprend la session selon la consigne", () => {
    expect(flowNames()).toContain(ENTRY);

    for (const env of [{}, { SESSION_OPEN: 'false' }]) {
      const fresh = open(env, { reopensOn: 'home' });
      expect(fresh.launches).toEqual([{ clearState: true }]);
      expect(fresh.names.indexOf('setAirplaneMode')).toBe(0);
      expect(fresh.targets[0]).toBe('disabled');
      expect(fresh.targets).toEqual(
        expect.arrayContaining([BANNER, SHARED_ACCOUNT, 'auth-submit', DISMISS_PASSWORD]),
      );
      expect(fresh.home).toMatch(new RegExp(`^(${fresh.last})$`));
      expect(() => open(env, { reopensOn: 'home', banner: false })).toThrow(BANNER);
    }

    const resumed = open({ SESSION_OPEN: 'true' }, { reopensOn: 'home' });
    expect(resumed.launches).toEqual([{ clearState: false }]);
    expect(resumed.names).not.toContain('inputText');
    expect(resumed.names).not.toContain('tapOn');
    expect(resumed.targets).not.toContain(DISMISS_PASSWORD);
    expect(resumed.home).toMatch(new RegExp(`^(${resumed.last})$`));

    const signedOut = open({ SESSION_OPEN: 'true' }, { reopensOn: 'login' });
    expect(signedOut.launches).toEqual([{ clearState: false }]);
    expect(signedOut.targets).toEqual(expect.arrayContaining([SHARED_ACCOUNT, 'auth-submit']));
    expect(signedOut.targets).not.toContain(BANNER);
    expect(signedOut.home).toMatch(new RegExp(`^(${signedOut.last})$`));

    expect(entryOf(CHAT_ENTRY)).toBe('signed-in.yaml');
    const connected = flowNames().filter((flow) => [ENTRY, CHAT_ENTRY].includes(entryOf(flow)));
    expect(connected).toEqual(
      expect.arrayContaining(['museum-search-geo.yaml', 'settings-flow.yaml', 'chat-compare.yaml']),
    );
    for (const flow of [...connected, CHAT_ENTRY]) {
      expect({ flow, own: /launchApp|clearState|password-input/.test(readFlow(flow)) }).toEqual({
        flow,
        own: false,
      });
      expect(readFlow(flow)).not.toContain(SHARED_ACCOUNT);
    }

    expect(commandsOf('net-auth-geo-edge.yaml')[0]).toEqual({ setAirplaneMode: 'disabled' });
    for (const flow of ['museum-search-geo.yaml', 'museum-picker-flow.yaml']) {
      expect(commandsOf(flow)[0]).toEqual({
        setLocation: { latitude: '44.8378', longitude: '-0.5792' },
      });
      expect(entryOf(flow)).toBe(ENTRY);
    }
    const optional = flowNames().flatMap((flow) => readFlow(flow).match(/optional: true/g) ?? []);
    expect(optional.length).toBeLessThanOrEqual(99);
  });
});
