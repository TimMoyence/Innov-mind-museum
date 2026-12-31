import { randomSource } from '@shared/utils/random';

import { Semaphore } from './semaphore';

type SectionRunStatus = 'success' | 'timeout' | 'error';

export interface SectionTask<TValue> {
  name: string;
  timeoutMs: number;
  payloadBytes: number;
  run: (signal: AbortSignal) => Promise<TValue>;
}

interface SectionRunSuccess<TValue> {
  name: string;
  status: 'success';
  value: TValue;
  attempts: number;
  latencyMs: number;
  timeoutMs: number;
  payloadBytes: number;
}

interface SectionRunFailure {
  name: string;
  status: 'timeout' | 'error';
  error: string;
  attempts: number;
  latencyMs: number;
  timeoutMs: number;
  payloadBytes: number;
}

export type SectionRunResult<TValue> = SectionRunSuccess<TValue> | SectionRunFailure;

interface SectionStartEvent {
  name: string;
  attempt: number;
  timeoutMs: number;
  payloadBytes: number;
  requestId?: string;
}

interface SectionSuccessEvent extends SectionStartEvent {
  latencyMs: number;
}

interface SectionRetryEvent extends SectionStartEvent {
  latencyMs: number;
  error: string;
}

interface SectionFailureEvent extends SectionStartEvent {
  latencyMs: number;
  error: string;
}

export interface SectionRunnerHooks {
  onStart?: (event: SectionStartEvent) => void;
  onSuccess?: (event: SectionSuccessEvent) => void;
  onRetry?: (event: SectionRetryEvent) => void;
  onTimeout?: (event: SectionFailureEvent) => void;
  onError?: (event: SectionFailureEvent) => void;
}

interface SectionRunnerOptions {
  maxConcurrent: number;
  retries: number;
  retryBaseDelayMs: number;
  totalBudgetMs: number;
  requestId?: string;
  hooks?: SectionRunnerHooks;
  shouldRetry?: (error: unknown, status: SectionRunStatus) => boolean;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultNow = (): number => Date.now();
const defaultSleep = async (ms: number): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

const toErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  return String(error);
};

const isTimeoutError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }

  const text = `${error.name} ${error.message}`.toLowerCase();
  return text.includes('timeout') || text.includes('timed out') || text.includes('abort');
};

const jitteredDelay = (baseMs: number, attempt: number, remainingBudgetMs: number): number => {
  if (remainingBudgetMs <= 0) {
    return 0;
  }
  const exponential = baseMs * Math.pow(2, Math.max(0, attempt - 1));
  const jitter = Math.floor(randomSource.unit() * Math.max(1, baseMs));
  return Math.min(exponential + jitter, Math.max(0, remainingBudgetMs - 1));
};

const toFailure = (
  event: SectionStartEvent,
  status: SectionRunFailure['status'],
  error: string,
  latencyMs: number,
): SectionRunFailure => ({
  name: event.name,
  status,
  error,
  attempts: event.attempt,
  latencyMs,
  timeoutMs: event.timeoutMs,
  payloadBytes: event.payloadBytes,
});

const createTimeoutRace = (
  effectiveTimeoutMs: number,
): { controller: AbortController; timeoutId: NodeJS.Timeout; timeoutPromise: Promise<never> } => {
  const controller = new AbortController();
  let timeoutId!: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort(new Error(`LLM timeout after ${String(effectiveTimeoutMs)}ms`));
      reject(new Error(`LLM timeout after ${String(effectiveTimeoutMs)}ms`));
    }, effectiveTimeoutMs);
  });
  return { controller, timeoutId, timeoutPromise };
};

const failureStatus = (controller: AbortController, error: unknown): SectionRunFailure['status'] =>
  controller.signal.aborted || isTimeoutError(error) ? 'timeout' : 'error';

const notifyFailure = (
  hooks: SectionRunnerHooks,
  status: SectionRunFailure['status'],
  failure: SectionFailureEvent,
): void => {
  if (status === 'timeout') hooks.onTimeout?.(failure);
  else hooks.onError?.(failure);
};

const sleepWithBackoff = async (
  sleepFn: (ms: number) => Promise<void>,
  baseMs: number,
  attempt: number,
  remainingBudgetMs: number,
): Promise<void> => {
  const delayMs = jitteredDelay(Math.max(1, baseMs), attempt, remainingBudgetMs);
  if (delayMs > 0) {
    await sleepFn(delayMs);
  }
};

const executeTask = async <TValue>(
  task: SectionTask<TValue>,
  options: SectionRunnerOptions & Required<Pick<SectionRunnerOptions, 'hooks' | 'now' | 'sleep'>>,
  deadlineMs: number,
): Promise<SectionRunResult<TValue>> => {
  const { hooks, now, sleep } = options;

  for (let attempt = 1; ; attempt += 1) {
    const { name, payloadBytes } = task;
    const planned: SectionStartEvent = {
      name,
      attempt,
      timeoutMs: task.timeoutMs,
      payloadBytes,
      requestId: options.requestId,
    };
    const remainingBudget = deadlineMs - now();
    if (remainingBudget <= 0) {
      return toFailure(
        planned,
        'timeout',
        'Total LLM budget exhausted before section execution',
        0,
      );
    }
    const timeoutMs = Math.max(1, Math.min(task.timeoutMs, remainingBudget));
    const start = { ...planned, timeoutMs };
    const startedAt = now();

    hooks.onStart?.(start);
    const { controller, timeoutId, timeoutPromise } = createTimeoutRace(timeoutMs);

    try {
      const value = await Promise.race([task.run(controller.signal), timeoutPromise]);
      clearTimeout(timeoutId);
      const latencyMs = now() - startedAt;
      hooks.onSuccess?.({ ...start, latencyMs });
      return {
        name,
        status: 'success',
        value,
        attempts: attempt,
        latencyMs,
        timeoutMs,
        payloadBytes,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      const status = failureStatus(controller, error);
      const failure = { ...start, latencyMs: now() - startedAt, error: toErrorMessage(error) };
      const willRetry = attempt <= options.retries && options.shouldRetry?.(error, status);

      notifyFailure(hooks, status, failure);
      if (!willRetry) return toFailure(start, status, failure.error, failure.latencyMs);

      hooks.onRetry?.(failure);
      await sleepWithBackoff(sleep, options.retryBaseDelayMs, attempt, deadlineMs - now());
    }
  }
};

export const runSectionTasks = async <TValue>(
  tasks: SectionTask<TValue>[],
  options: SectionRunnerOptions,
): Promise<SectionRunResult<TValue>[]> => {
  if (!tasks.length) {
    return [];
  }

  const { hooks = {}, now = defaultNow, sleep = defaultSleep } = options;
  const resolved = { ...options, hooks, now, sleep };
  const deadlineMs = now() + Math.max(1, options.totalBudgetMs);
  const limiter = new Semaphore(Math.max(1, options.maxConcurrent));

  const scheduled = tasks.map((task) => limiter.use(() => executeTask(task, resolved, deadlineMs)));

  const settled = await Promise.allSettled(scheduled);

  return settled.map((entry, index) => {
    if (entry.status === 'fulfilled') {
      return entry.value;
    }

    return {
      name: tasks[index].name,
      status: 'error',
      error: toErrorMessage(entry.reason),
      attempts: 1,
      latencyMs: 0,
      timeoutMs: tasks[index].timeoutMs,
      payloadBytes: tasks[index].payloadBytes,
    };
  });
};
