import '../../helpers/test-utils';
import { AccessibilityInfo, Platform } from 'react-native';

import {
  MIC,
  SEND,
  VOICE_CANCEL,
  mockAccount,
  mockServer,
  offlineError,
  openComposerScreen,
  press,
  readSottoVoce,
  settingIsOn,
  speaker,
  speechOf,
  type,
  wait,
} from '../../helpers/composer-screen.setup';
import { makeApiMessage, makePostMessageResponse } from '../../helpers/factories';
import { fireEvent, screen } from '../../helpers/render-chat-screen';
import { bootstrapProfile } from '@/shared/infrastructure/bootstrapProfile';
import {
  __resetDataModeForTests,
  setCurrentDataMode,
} from '@/shared/infrastructure/dataMode/currentDataMode';

const READ_ALOUD = 'Lecture à voix haute';
const TEXT = 'Il date de 1822.';
const DESCRIPTION = 'Un pont de pierre rose à dix-sept arches.';

const history = ['ancienne-1', 'ancienne-2'].map((id, index) =>
  makeApiMessage({
    id,
    role: 'assistant',
    text: TEXT,
    createdAt: `2026-01-01T10:0${String(index)}:00.000Z`,
  }),
);

const replyWith = (id: string, text = TEXT, metadata = {}) => {
  mockServer.sendMessageSmart.mockResolvedValue(
    makePostMessageResponse({
      message: { id, role: 'assistant', text, createdAt: new Date().toISOString() },
      metadata,
    }),
  );
};

const ask = async () => {
  type('Quel âge a ce pont ?');
  await press(SEND);
  await wait();
};

const tapLast = async (label: string) => {
  const button = screen.getAllByLabelText(label).at(-1);
  if (!button) throw new Error(label);
  fireEvent.press(button);
  await wait(0);
};

const toggleInMenu = async () => {
  await press('chat-menu-button');
  await wait();
  await tapLast(READ_ALOUD);
  await wait();
};

const readAccount = async (audioDescriptionMode: boolean) => {
  mockAccount.read.mockResolvedValue({ user: { audioDescriptionMode } });
  await bootstrapProfile();
  await wait();
};

const holdSpeech = () => {
  const releases = new Map<string, () => void>();
  mockServer.synthesizeSpeech.mockImplementation(
    (id: string) =>
      new Promise((resolve) => {
        releases.set(id, () => {
          resolve(speechOf(id));
        });
      }),
  );
  return async (id: string) => {
    const release = releases.get(id);
    if (!release) throw new Error(`${id} was never requested`);
    release();
    await wait(0);
  };
};

beforeEach(() => {
  __resetDataModeForTests();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('CHAT-ENT-2 · le réglage décide', () => {
  it('CHAT-ENT-2 · éteint : rien n’est lu seul, Écouter lit', async () => {
    await openComposerScreen();
    replyWith('a');
    await ask();
    expect(speaker.started()).toEqual([]);

    await tapLast('Écouter');
    expect(speaker.playing()).toEqual(['a']);
  });

  it('CHAT-ENT-2 · allumé : la réponse à une question écrite est lue, un toucher l’arrête', async () => {
    await openComposerScreen({ isReadAloud: true });
    replyWith('a');
    await ask();
    expect(speaker.playing()).toEqual(['a']);

    await tapLast('Lecture...');
    expect(speaker.playing()).toEqual([]);
    expect(speaker.started()).toEqual(['a']);
  });

  it('CHAT-ENT-2 · ancienne conversation rouverte : rien n’est lu', async () => {
    await openComposerScreen({ isReadAloud: true, messages: history });
    expect(screen.getAllByText(TEXT)).toHaveLength(2);
    expect(speaker.started()).toEqual([]);
    replyWith('a');
    await ask();
    expect(speaker.started()).toEqual(['a']);
  });

  it('CHAT-ENT-2 · « ··· » modifie le réglage du compte', async () => {
    await openComposerScreen();
    await toggleInMenu();
    expect(mockAccount.save.mock.calls).toEqual([[{ audioDescriptionMode: true }]]);
    expect(settingIsOn()).toBe(true);
    replyWith('a');
    await ask();
    expect(speaker.playing()).toEqual(['a']);

    await tapLast(READ_ALOUD);
    await wait();
    expect(mockAccount.save).toHaveBeenLastCalledWith({ audioDescriptionMode: false });
    expect(settingIsOn()).toBe(false);
    expect(speaker.playing()).toEqual([]);
  });

  it('CHAT-ENT-2 · un refus du serveur se voit dans le menu', async () => {
    await openComposerScreen();
    mockAccount.save.mockRejectedValue(offlineError());
    await toggleInMenu();
    expect(screen.getByLabelText(READ_ALOUD)).not.toBeChecked();
    expect(screen.getByText(/^Échec de la sauvegarde/)).toBeTruthy();
  });
});

describe('CHAT-ENT-2 · question posée hors ligne', () => {
  const question = makeApiMessage({ id: 'q', role: 'user', text: 'Quel âge a ce pont ?' });
  const answers = ['a', 'b'].map((id) => makeApiMessage({ id, role: 'assistant', text: TEXT }));

  it('CHAT-ENT-2 · au retour du réseau, seule la dernière réponse est lue, une fois', async () => {
    const { setOnline } = await openComposerScreen({ isReadAloud: true, isOnline: false });
    await ask();
    await ask();
    for (const message of answers) mockServer.postMessage.mockResolvedValueOnce({ message });
    mockServer.getSession.mockResolvedValue({
      session: { title: 'Bordeaux', museumName: null, museumMode: true },
      messages: [question, ...answers],
    });
    await setOnline(true);
    expect(screen.getAllByText(TEXT)).toHaveLength(2);
    expect(speaker.started()).toEqual(['b']);
    expect(speaker.playing()).toEqual(['b']);
  });
});

describe('CHAT-ENT-2 · reprise du sotto-voce', () => {
  it('CHAT-ENT-2 · activé : rien n’est lu, le compte est éteint puis la clé effacée', async () => {
    await openComposerScreen({ isReadAloud: true, sottoVoce: 'true' });
    expect(settingIsOn()).toBe(false);
    await readAccount(true);

    expect(mockAccount.save.mock.calls).toEqual([[{ audioDescriptionMode: false }]]);
    expect(await readSottoVoce()).toBeNull();
    replyWith('a');
    await ask();
    expect(speaker.started()).toEqual([]);
    expect(settingIsOn()).toBe(false);
  });

  it('CHAT-ENT-2 · hors ligne : rien n’est lu et la clé reste', async () => {
    await openComposerScreen({ isReadAloud: true, sottoVoce: 'true' });
    mockAccount.save.mockRejectedValue(offlineError());
    await readAccount(true);

    expect(settingIsOn()).toBe(false);
    expect(await readSottoVoce()).toBe('true');
    replyWith('a');
    await ask();
    expect(speaker.started()).toEqual([]);
  });

  it('CHAT-ENT-2 · compte déjà éteint : la clé s’efface sans rien écrire', async () => {
    await openComposerScreen({ sottoVoce: 'true' });
    await readAccount(false);
    expect(await readSottoVoce()).toBeNull();
    expect(mockAccount.save).not.toHaveBeenCalled();
  });

  it.each([undefined, 'false'] as const)(
    'CHAT-ENT-2 · sotto-voce %s : la lecture automatique reste allumée',
    async (sottoVoce) => {
      await openComposerScreen({ isReadAloud: true, sottoVoce });
      await readAccount(true);
      expect(mockAccount.save).not.toHaveBeenCalled();
      replyWith('a');
      await ask();
      expect(speaker.playing()).toEqual(['a']);
    },
  );

  it('CHAT-ENT-2 · allumer le réglage efface la clé', async () => {
    await openComposerScreen({ isReadAloud: true, sottoVoce: 'true' });
    await toggleInMenu();
    expect(mockAccount.save.mock.calls).toEqual([[{ audioDescriptionMode: true }]]);
    expect(await readSottoVoce()).toBeNull();
    replyWith('a');
    await ask();
    expect(speaker.playing()).toEqual(['a']);
  });
});

describe('CHAT-ENT-2 · une seule voix', () => {
  it('CHAT-ENT-2 · deux réponses demandées de suite : la seconde seule', async () => {
    await openComposerScreen({ messages: history });
    const receive = holdSpeech();
    for (const button of screen.getAllByLabelText('Écouter')) {
      fireEvent.press(button);
      await wait(0);
    }
    await receive('ancienne-2');
    await receive('ancienne-1');
    expect(speaker.started()).toEqual(['ancienne-2']);
  });

  it('CHAT-ENT-2 · le micro arrête la lecture', async () => {
    await openComposerScreen({ isReadAloud: true });
    replyWith('a');
    await ask();
    expect(speaker.playing()).toEqual(['a']);
    await press(MIC);
    expect(speaker.playing()).toEqual([]);
    await wait();
    expect(screen.getByText('Je vous écoute')).toBeTruthy();
  });

  it('CHAT-ENT-2 · le micro arrête une voix en chargement', async () => {
    await openComposerScreen({ isReadAloud: true });
    const receive = holdSpeech();
    replyWith('a');
    await ask();
    await press(MIC);
    await wait();
    await receive('a');
    expect(speaker.started()).toEqual([]);
  });

  it('CHAT-ENT-2 · une réponse reçue pendant l’enregistrement n’est pas lue', async () => {
    let answer: (value: unknown) => void = () => undefined;
    await openComposerScreen({ isReadAloud: true });
    await press(MIC);
    await wait();
    expect(screen.getByText('Je vous écoute')).toBeTruthy();
    mockServer.sendMessageSmart.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    type('Quel âge a ce pont ?');
    await press(SEND);
    answer(
      makePostMessageResponse({
        message: {
          id: 'a',
          role: 'assistant',
          text: TEXT,
          createdAt: new Date().toISOString(),
        },
      }),
    );
    await wait();
    expect(screen.getByText(TEXT, { includeHiddenElements: true })).toBeTruthy();
    expect(speaker.started()).toEqual([]);

    await press(VOICE_CANCEL);
    replyWith('b');
    await ask();
    expect(speaker.playing()).toEqual(['b']);
  });

  it('CHAT-ENT-2 · éteindre pendant le chargement : jamais de voix ensuite', async () => {
    await openComposerScreen({ isReadAloud: true });
    const receive = holdSpeech();
    replyWith('a');
    await ask();
    await toggleInMenu();
    await receive('a');
    expect(speaker.started()).toEqual([]);
  });

  it('CHAT-ENT-2 · historique chargé après la réponse : lue une seule fois', async () => {
    const { finishLoading } = await openComposerScreen({ isReadAloud: true, isSessionSlow: true });
    mockServer.getSession.mockResolvedValue({
      session: { title: 'Bordeaux', museumName: null, museumMode: true },
      messages: [...history, makeApiMessage({ id: 'a', role: 'assistant', text: TEXT })],
    });
    replyWith('a');
    await ask();
    await finishLoading();
    expect(screen.getAllByText(TEXT).length).toBeGreaterThan(0);
    expect(speaker.started()).toEqual(['a']);
    expect(speaker.playing()).toEqual(['a']);
  });

  it('CHAT-ENT-2 · une réponse sans texte est décrite par le même lecteur', async () => {
    await openComposerScreen({ isReadAloud: true });
    replyWith('a', '', { imageDescription: DESCRIPTION });
    await ask();
    expect(speaker.playing()).toEqual([`phone: ${DESCRIPTION}`]);

    await tapLast('Lecture...');
    expect(speaker.playing()).toEqual([]);
    await tapLast('Écouter');
    expect(speaker.playing()).toEqual([`phone: ${DESCRIPTION}`]);
    replyWith('b');
    await ask();
    expect(speaker.playing()).toEqual(['b']);
  });

  it('CHAT-ENT-2 · quitter le chat arrête la voix', async () => {
    const { leave } = await openComposerScreen({ isReadAloud: true });
    replyWith('a');
    await ask();
    expect(speaker.playing()).toEqual(['a']);
    leave();
    expect(speaker.playing()).toEqual([]);
  });
});

describe('CHAT-ENT-2 · avec un lecteur d’écran', () => {
  const answered = (announce: jest.SpyInstance) =>
    announce.mock.calls.filter(([message]) => message === TEXT).length;

  it.each(['ios', 'android'] as const)(
    'CHAT-ENT-2 · %s : une seule voix, qui passe au lecteur d’écran en panne ou en données réduites',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os);
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => undefined);
      await openComposerScreen({ isReadAloud: true });
      replyWith('a');
      await ask();
      expect(speaker.playing()).toEqual(['a']);
      expect(answered(announce)).toBe(0);
      expect(screen.getByTestId('answer-text').props.accessibilityLiveRegion).toBe('none');

      mockServer.synthesizeSpeech.mockRejectedValue(new Error('501'));
      replyWith('b');
      await ask();
      expect(answered(announce)).toBe(1);

      mockServer.synthesizeSpeech.mockResolvedValue(speechOf('d'));
      speaker.breakFiles();
      replyWith('d');
      await ask();
      await wait(3_000);
      expect(answered(announce)).toBe(2);

      setCurrentDataMode('low');
      replyWith('c');
      await ask();
      expect(answered(announce)).toBe(3);
      expect(speaker.started()).toEqual(['a']);
    },
  );
});
