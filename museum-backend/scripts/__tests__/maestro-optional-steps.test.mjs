import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from '@jest/globals';
import { commandsOf } from './helpers/maestro-commands.mjs';
import { flowNames, readFlow } from './helpers/maestro-flows.mjs';

const SYSTEM_WINDOWS = [
  'Ouvrir|Open',
  'Plus tard|Not Now',
  'Allow|OK|Autoriser',
  'test-artwork.jpg',
  '15%,30%',
  'Add|Choose|Ajouter|Choisir|Done|OK',
];

const stepsIn = (commands, conditions = []) =>
  commands.flatMap((command) => {
    if (typeof command === 'string') return [];
    const [name, options] = Object.entries(command)[0];
    if (options?.commands) return stepsIn(options.commands, [...conditions, options.when]);
    const selector = options?.visible ?? options?.notVisible ?? options;
    return [
      {
        name,
        target: selector?.id ?? selector?.text ?? selector?.point ?? selector?.file ?? selector,
        isOptional: options?.optional === true || selector?.optional === true,
        conditions,
      },
    ];
  });

const steps = flowNames().flatMap((flow) =>
  stepsIn(commandsOf(flow)).map((step) => ({ flow, ...step })),
);

const describeStep = ({ flow, name, target }) => `${flow} · ${name} · ${target}`;

const seeds = readFileSync(
  resolve(process.cwd(), '..', 'museum-frontend/scripts/maestro-seed-accounts.sh'),
  'utf8',
);

describe('PAR-1 · a flow checks its results', () => {
  it('leaves optional only the answers to a window of the system', () => {
    const optional = steps.filter(({ isOptional }) => isOptional);

    expect(optional.length).toBeGreaterThan(0);
    expect(
      optional.filter(({ target }) => !SYSTEM_WINDOWS.includes(target)).map(describeStep),
    ).toEqual([]);
  });

  it.each([
    ['magic-link-verify-email.yaml', 'verify-email-success'],
    ['magic-link-reset-password.yaml', 'reset-password-success'],
    ['magic-link-confirm-email-change.yaml', 'confirm-email-change-success'],
    ['connectivity-offline-banner.yaml', 'offline-banner'],
    ['net-chat-edge.yaml', 'offline-banner'],
    ['net-offline-queue-resync.yaml', 'chat-bubble-assistant'],
    ['net-image-upload-edge.yaml', 'chat-bubble-assistant'],
    ['net-auth-geo-edge.yaml', 'museum-card'],
    ['modal-chat-image-fullscreen.yaml', 'image-fullscreen-modal-next'],
  ])('%s requires %s', (flow, target) => {
    const checks = steps.filter((step) => step.flow === flow && step.target === target);

    expect(checks.length).toBeGreaterThan(0);
    expect(
      checks.filter(
        ({ isOptional, conditions }) => isOptional || conditions.some((when) => when?.visible),
      ),
    ).toEqual([]);
  });

  it('answers the consent window once the chat opens, only when it shows, then requires the chat', () => {
    const [opened, accept] = stepsIn(commandsOf('helpers/accept-ai.yaml'));
    const chat = stepsIn(commandsOf('helpers/chat-entry.yaml')).find(
      ({ target }) => target === 'chat-input',
    );

    expect(opened).toMatchObject({
      name: 'extendedWaitUntil',
      target: 'museum-start-chat|museums-walk-button',
      isOptional: false,
      conditions: [],
    });
    expect(accept.target).toBe('Accepter tout|Accept all');
    expect(accept.conditions.some((when) => when?.visible)).toBe(true);
    expect(chat).toMatchObject({ isOptional: false, conditions: [] });
    expect(
      steps
        .filter(
          ({ flow, target, conditions }) =>
            flow !== 'helpers/accept-ai.yaml' &&
            target === accept.target &&
            conditions.some((when) => when?.visible),
        )
        .map(describeStep),
    ).toEqual([]);
  });

  it('never answers the biometric window of the app in place of the iPhone password window', () => {
    const answers = steps.filter(
      ({ name, target }) => name === 'tapOn' && target === 'Plus tard|Not Now',
    );

    expect(answers.length).toBeGreaterThan(0);
    expect(
      answers
        .filter(
          ({ conditions }) =>
            !conditions.some((when) => when?.notVisible?.id === 'biometric-setup-skip'),
        )
        .map(describeStep),
    ).toEqual([]);
  });

  it('answers the iPhone password window on an iPhone only', () => {
    expect(
      steps
        .filter(
          ({ target, conditions }) =>
            target === 'Plus tard|Not Now' && !conditions.some((when) => when?.platform === 'iOS'),
        )
        .map(describeStep),
    ).toEqual([]);
  });

  it('answers the biometric window of the app when it shows, before requiring home', () => {
    const signIn = stepsIn(commandsOf('helpers/sign-in.yaml'));
    const later = signIn.findIndex(({ target }) => target === 'biometric-setup-skip');
    const home = signIn.findIndex(({ target }) => /^Que regardez-vous/.test(target));

    expect(signIn[later]?.conditions).toContainEqual({ visible: { id: 'biometric-setup-skip' } });
    expect(signIn[later + 1]).toMatchObject({
      target: 'dismiss-save-password.yaml',
      conditions: [{ visible: { id: 'biometric-setup-skip' } }],
    });
    expect(home).toBeGreaterThan(later + 1);
  });

  it('prepares the token of each page that a link opens', () => {
    const links = flowNames().flatMap((flow) =>
      [...readFlow(flow).matchAll(/\(stack\)\/([\w-]+)\?token=([\w-]+)/g)].map(
        ([, page, token]) => `${page}=${token}`,
      ),
    );

    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((link) => !seeds.includes(link))).toEqual([]);
  });
});
