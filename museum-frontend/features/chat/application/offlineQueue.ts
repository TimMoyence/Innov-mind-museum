import { generateRequestId } from '../../../shared/infrastructure/requestId';

export interface QueuedMessage {
  id: string;
  sessionId: string;
  text?: string;
  imageUri?: string;
  createdAt: number;
}

export interface QueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const STORAGE_KEY = 'musaium.offline.queue';

interface OfflineQueueOptions {
  storage?: QueueStorage | null;
  maxQueueSize?: number;
  maxAgeMs?: number;
  onEvict?: ((messages: QueuedMessage[]) => void) | null;
}

const DEFAULT_MAX_QUEUE_SIZE = 50;
const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export class OfflineQueue {
  private queue: QueuedMessage[] = [];
  private snapshot: readonly QueuedMessage[] = [];
  private isCleared = false;
  private listeners = new Set<() => void>();
  private storage: QueueStorage | null;
  private maxQueueSize: number;
  private maxAgeMs: number;
  private onEvict: ((messages: QueuedMessage[]) => void) | null;

  constructor({
    storage = null,
    maxQueueSize = DEFAULT_MAX_QUEUE_SIZE,
    maxAgeMs = DEFAULT_MAX_AGE_MS,
    onEvict = null,
  }: OfflineQueueOptions = {}) {
    this.storage = storage;
    this.maxQueueSize = maxQueueSize;
    this.maxAgeMs = maxAgeMs;
    this.onEvict = onEvict;
  }

  async hydrate(): Promise<void> {
    if (!this.storage) return;
    try {
      const raw = await this.storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (this.isCleared) {
          this.onEvict?.(parsed as QueuedMessage[]);
        } else if (Array.isArray(parsed)) {
          this.queue = parsed as QueuedMessage[];
          this.prune();
          this.notify();
          void this.persist();
        }
      }
    } catch {}
  }

  enqueue(message: Omit<QueuedMessage, 'id' | 'createdAt'>): QueuedMessage | null {
    if (this.queue.length >= this.maxQueueSize) {
      return null;
    }

    const entry: QueuedMessage = {
      ...message,
      id: `offline-${generateRequestId()}`,
      createdAt: Date.now(),
    };
    this.queue.push(entry);
    this.notify();
    void this.persist();
    return entry;
  }

  dequeue(): QueuedMessage | undefined {
    const item = this.queue.shift();
    if (item) {
      this.notify();
      void this.persist();
    }
    return item;
  }

  peek(): QueuedMessage | undefined {
    return this.queue[0];
  }

  remove(id: string): void {
    this.queue = this.queue.filter((m) => m.id !== id);
    this.notify();
    void this.persist();
  }

  clear(): void {
    this.isCleared = true;
    const evicted = this.queue;
    this.queue = [];
    this.notify();
    void this.persist();
    this.onEvict?.(evicted);
  }

  prune(): void {
    const now = Date.now();
    const kept: QueuedMessage[] = [];
    const evicted: QueuedMessage[] = [];
    for (const m of this.queue) {
      if (now - m.createdAt < this.maxAgeMs) {
        kept.push(m);
      } else {
        evicted.push(m);
      }
    }
    if (evicted.length > 0) {
      this.queue = kept;
      this.notify();
      void this.persist();
      this.onEvict?.(evicted);
    }
  }

  getAll(): readonly QueuedMessage[] {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.snapshot = [...this.queue];
    this.listeners.forEach((l) => {
      l();
    });
  }

  private async persist(): Promise<void> {
    if (!this.storage) return;
    try {
      await this.storage.setItem(STORAGE_KEY, JSON.stringify(this.queue));
    } catch {}
  }
}
