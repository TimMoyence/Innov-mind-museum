import * as Sentry from '@sentry/react-native';

export const settleWrite = async (
  write: Promise<unknown>,
  flow: string,
  tags: Record<string, string> = {},
): Promise<Error | null> => {
  try {
    await write;
    return null;
  } catch (error: unknown) {
    Sentry.captureException(error, { tags: { ...tags, flow } });
    return error instanceof Error ? error : new Error(String(error));
  }
};

type Forget = (isSameVisitor: boolean) => void;

const forgetters = new Set<Forget>();
let session = { isLastOfVisitor: false };
let visitor = {};

export const watchSession = (): (() => boolean) => {
  const started = session;
  return () => started === session;
};

export const watchVisitor = (): (() => 'same visitor' | 'session ended' | 'visitor left') => {
  const started = { visitor, session };
  return () => {
    if (started.visitor === visitor) return 'same visitor';
    return started.session.isLastOfVisitor ? 'session ended' : 'visitor left';
  };
};

export const onAccountChange = (forget: Forget): (() => void) => {
  forgetters.add(forget);
  return () => {
    forgetters.delete(forget);
  };
};

export const forgetAcceptedPreferences = (isSameVisitor = false): void => {
  session.isLastOfVisitor = !isSameVisitor;
  session = { isLastOfVisitor: false };
  if (!isSameVisitor) visitor = {};
  for (const forget of forgetters) forget(isSameVisitor);
};

export const accountPreference = <T>(save: (value: T) => Promise<Error | null>) => {
  let accepted: { value: T } | null = null;
  let latest: { value: T } | null = null;
  onAccountChange(() => {
    accepted = null;
  });

  return {
    accept: (value: T): void => {
      accepted = { value };
    },
    write: async (value: T, current: T, apply: (value: T) => void): Promise<Error | null> => {
      accepted ??= { value: current };
      const mine = { value };
      latest = mine;
      const isSameSession = watchSession();
      apply(value);
      const refusal = await save(value);
      if (!isSameSession()) return refusal;
      if (!refusal) accepted = mine;
      if (latest === mine) apply(refusal ? accepted.value : value);
      return refusal;
    },
  };
};
