import { OfflineQueue } from '@/features/chat/application/offlineQueue';
import type { QueueStorage } from '@/features/chat/application/offlineQueue';

describe('OfflineQueue', () => {
  let queue: OfflineQueue;

  beforeEach(() => {
    queue = new OfflineQueue();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('enqueue adds an element with unique id, and createdAt', () => {
    const entry = queue.enqueue({ sessionId: 's1', text: 'hello' });
    expect(entry).not.toBeNull();

    expect(entry?.id.startsWith('offline-')).toBe(true);
    expect(typeof entry?.createdAt).toBe('number');
    expect(entry?.sessionId).toBe('s1');
    expect(entry?.text).toBe('hello');
  });

  it('enqueue generates unique ids for each entry', () => {
    const a = queue.enqueue({ sessionId: 's1', text: 'a' });
    const b = queue.enqueue({ sessionId: 's1', text: 'b' });
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a?.id).not.toBe(b?.id);
  });

  it('dequeue returns the first element (FIFO) and removes it', () => {
    queue.enqueue({ sessionId: 's1', text: 'first' });
    queue.enqueue({ sessionId: 's1', text: 'second' });

    const item = queue.dequeue();
    expect(item?.text).toBe('first');
    expect(queue.getAll().length).toBe(1);
  });

  it('dequeue on empty queue returns undefined', () => {
    const item = queue.dequeue();
    expect(item).toBeUndefined();
  });

  it('peek returns the first element without removing it', () => {
    queue.enqueue({ sessionId: 's1', text: 'peeked' });

    const item = queue.peek();
    expect(item?.text).toBe('peeked');
    expect(queue.getAll().length).toBe(1);
  });

  it('peek on empty queue returns undefined', () => {
    expect(queue.peek()).toBeUndefined();
  });

  it('remove removes an element by id', () => {
    const entry = queue.enqueue({ sessionId: 's1', text: 'to-remove' });
    expect(entry).not.toBeNull();
    queue.enqueue({ sessionId: 's1', text: 'stays' });

    queue.remove(entry?.id ?? '');

    expect(queue.getAll().length).toBe(1);
    expect(queue.peek()?.text).toBe('stays');
  });

  it('remove on non-existent id does not throw', () => {
    queue.enqueue({ sessionId: 's1', text: 'a' });
    queue.remove('non-existent-id');
    expect(queue.getAll().length).toBe(1);
  });

  it('subscribe: listener is notified after enqueue', () => {
    let callCount = 0;
    queue.subscribe(() => {
      callCount++;
    });

    queue.enqueue({ sessionId: 's1', text: 'a' });
    expect(callCount).toBe(1);

    queue.enqueue({ sessionId: 's1', text: 'b' });
    expect(callCount).toBe(2);
  });

  it('subscribe: listener is notified after dequeue', () => {
    queue.enqueue({ sessionId: 's1', text: 'a' });

    let callCount = 0;
    queue.subscribe(() => {
      callCount++;
    });

    queue.dequeue();
    expect(callCount).toBe(1);
  });

  it('subscribe: listener is notified after remove', () => {
    const entry = queue.enqueue({ sessionId: 's1', text: 'a' });
    expect(entry).not.toBeNull();

    let callCount = 0;
    queue.subscribe(() => {
      callCount++;
    });

    queue.remove(entry?.id ?? '');
    expect(callCount).toBe(1);
  });

  it('subscribe returns an unsubscribe function', () => {
    let callCount = 0;
    const unsub = queue.subscribe(() => {
      callCount++;
    });

    queue.enqueue({ sessionId: 's1', text: 'a' });
    expect(callCount).toBe(1);

    unsub();
    queue.enqueue({ sessionId: 's1', text: 'b' });
    expect(callCount).toBe(1);
  });

  it('getAll returns a snapshot of the queue', () => {
    queue.enqueue({ sessionId: 's1', text: 'a' });
    queue.enqueue({ sessionId: 's1', text: 'b' });

    const all = queue.getAll();
    expect(all.length).toBe(2);
    expect(all[0]?.text).toBe('a');
    expect(all[1]?.text).toBe('b');
  });

  it('getAll snapshot is not affected by subsequent mutations', () => {
    queue.enqueue({ sessionId: 's1', text: 'a' });
    const snapshot = queue.getAll();

    queue.enqueue({ sessionId: 's1', text: 'b' });
    expect(snapshot.length).toBe(1);
  });

  describe('maxQueueSize', () => {
    it('enqueue returns null when queue is full', () => {
      const smallQueue = new OfflineQueue({ maxQueueSize: 3 });

      const a = smallQueue.enqueue({ sessionId: 's1', text: 'a' });
      const b = smallQueue.enqueue({ sessionId: 's1', text: 'b' });
      const c = smallQueue.enqueue({ sessionId: 's1', text: 'c' });

      expect(a).not.toBeNull();
      expect(b).not.toBeNull();
      expect(c).not.toBeNull();
      expect(smallQueue.getAll().length).toBe(3);

      const d = smallQueue.enqueue({ sessionId: 's1', text: 'd' });
      expect(d).toBeNull();
      expect(smallQueue.getAll().length).toBe(3);
    });

    it('enqueue succeeds again after dequeue frees a slot', () => {
      const smallQueue = new OfflineQueue({ maxQueueSize: 2 });

      smallQueue.enqueue({ sessionId: 's1', text: 'a' });
      smallQueue.enqueue({ sessionId: 's1', text: 'b' });

      expect(smallQueue.enqueue({ sessionId: 's1', text: 'c' })).toBeNull();

      smallQueue.dequeue();
      const result = smallQueue.enqueue({ sessionId: 's1', text: 'c' });
      expect(result).not.toBeNull();
      expect(smallQueue.getAll().length).toBe(2);
    });

    it('defaults to 50 when maxQueueSize is not specified', () => {
      const defaultQueue = new OfflineQueue();
      for (let i = 0; i < 50; i++) {
        expect(defaultQueue.enqueue({ sessionId: 's1', text: `msg-${i}` })).not.toBeNull();
      }
      expect(defaultQueue.enqueue({ sessionId: 's1', text: 'overflow' })).toBeNull();
    });
  });

  describe('maxAgeMs / hydrate eviction', () => {
    it('hydrate filters out messages older than maxAgeMs', async () => {
      const now = Date.now();
      const stored = JSON.stringify([
        { id: 'old-1', sessionId: 's1', text: 'old', createdAt: now - 90_000 },
        { id: 'fresh-1', sessionId: 's1', text: 'fresh', createdAt: now - 10_000 },
      ]);

      const storage: QueueStorage = {
        getItem: () => Promise.resolve(stored),
        setItem: () => Promise.resolve(),
      };

      const q = new OfflineQueue({ storage, maxAgeMs: 60_000 });
      await q.hydrate();

      expect(q.getAll().length).toBe(1);
      expect(q.peek()?.id).toBe('fresh-1');
    });

    it('hydrate keeps all messages when none are expired', async () => {
      const now = Date.now();
      const stored = JSON.stringify([
        { id: 'a', sessionId: 's1', text: 'a', createdAt: now - 1_000 },
        { id: 'b', sessionId: 's1', text: 'b', createdAt: now - 2_000 },
      ]);

      const storage: QueueStorage = {
        getItem: () => Promise.resolve(stored),
        setItem: () => Promise.resolve(),
      };

      const q = new OfflineQueue({ storage, maxAgeMs: 60_000 });
      await q.hydrate();

      expect(q.getAll().length).toBe(2);
    });

    it('hydrate calls onEvict with expired messages', async () => {
      const now = Date.now();
      const stored = JSON.stringify([
        {
          id: 'old-1',
          sessionId: 's1',
          text: 'old',
          imageUri: 'file:///tmp/img.jpg',
          createdAt: now - 90_000,
        },
        { id: 'fresh-1', sessionId: 's1', text: 'fresh', createdAt: now - 10_000 },
      ]);

      const storage: QueueStorage = {
        getItem: () => Promise.resolve(stored),
        setItem: () => Promise.resolve(),
      };

      const evicted: { id: string; imageUri?: string }[] = [];
      const q = new OfflineQueue({
        storage,
        maxAgeMs: 60_000,
        onEvict: (msgs) => {
          evicted.push(...msgs);
        },
      });
      await q.hydrate();

      expect(evicted.length).toBe(1);
      expect(evicted[0]?.id).toBe('old-1');
      expect(evicted[0]?.imageUri).toBe('file:///tmp/img.jpg');
    });

    it('hydrate does not call onEvict when nothing is expired', async () => {
      const now = Date.now();
      const stored = JSON.stringify([
        { id: 'a', sessionId: 's1', text: 'a', createdAt: now - 1_000 },
      ]);

      const storage: QueueStorage = {
        getItem: () => Promise.resolve(stored),
        setItem: () => Promise.resolve(),
      };

      let evictCalled = false;
      const q = new OfflineQueue({
        storage,
        maxAgeMs: 60_000,
        onEvict: () => {
          evictCalled = true;
        },
      });
      await q.hydrate();

      expect(evictCalled).toBe(false);
    });
  });

  describe('prune', () => {
    it('removes messages older than maxAgeMs', () => {
      const q = new OfflineQueue({ maxQueueSize: 100, maxAgeMs: 60_000 });

      const entry = q.enqueue({ sessionId: 's1', text: 'recent' });
      expect(entry).not.toBeNull();

      const shortLived = new OfflineQueue({ maxQueueSize: 100, maxAgeMs: 1 });
      shortLived.enqueue({ sessionId: 's1', text: 'will-expire' });

      jest.useFakeTimers({ now: Date.now() });
      jest.advanceTimersByTime(5);

      shortLived.prune();
      expect(shortLived.getAll().length).toBe(0);
    });

    it('prune does not remove fresh messages', () => {
      const q = new OfflineQueue({ maxQueueSize: 100, maxAgeMs: 60_000 });
      q.enqueue({ sessionId: 's1', text: 'fresh' });

      q.prune();
      expect(q.getAll().length).toBe(1);
    });

    it('prune notifies listeners when messages are removed', () => {
      const q = new OfflineQueue({ maxQueueSize: 100, maxAgeMs: 1 });
      q.enqueue({ sessionId: 's1', text: 'a' });

      jest.useFakeTimers({ now: Date.now() });
      jest.advanceTimersByTime(5);

      let notified = false;
      q.subscribe(() => {
        notified = true;
      });

      q.prune();
      expect(notified).toBe(true);
    });

    it('prune does not notify if nothing was removed', () => {
      const q = new OfflineQueue({ maxQueueSize: 100, maxAgeMs: 60_000 });
      q.enqueue({ sessionId: 's1', text: 'a' });

      let notified = false;
      q.subscribe(() => {
        notified = true;
      });

      q.prune();
      expect(notified).toBe(false);
    });

    it('prune calls onEvict with expired messages', () => {
      const evicted: { id: string; imageUri?: string }[] = [];
      const q = new OfflineQueue({
        maxQueueSize: 100,
        maxAgeMs: 1,
        onEvict: (msgs) => {
          evicted.push(...msgs);
        },
      });
      q.enqueue({ sessionId: 's1', text: 'will-expire', imageUri: 'file:///tmp/photo.jpg' });

      jest.useFakeTimers({ now: Date.now() });
      jest.advanceTimersByTime(5);

      q.prune();
      expect(evicted.length).toBe(1);
      expect(evicted[0]?.imageUri).toBe('file:///tmp/photo.jpg');
    });

    it('prune does not call onEvict if nothing was pruned', () => {
      let evictCalled = false;
      const q = new OfflineQueue({
        maxQueueSize: 100,
        maxAgeMs: 60_000,
        onEvict: () => {
          evictCalled = true;
        },
      });
      q.enqueue({ sessionId: 's1', text: 'fresh' });

      q.prune();
      expect(evictCalled).toBe(false);
    });
  });

  describe('hydrate with corrupted data', () => {
    it('starts fresh when storage contains invalid JSON', async () => {
      const storage: QueueStorage = {
        getItem: () => Promise.resolve('not valid json {{{'),
        setItem: () => Promise.resolve(),
      };

      const q = new OfflineQueue({ storage });
      await q.hydrate();

      expect(q.getAll().length).toBe(0);
    });

    it('starts fresh when storage rejects', async () => {
      const storage: QueueStorage = {
        getItem: () => Promise.reject(new Error('storage failure')),
        setItem: () => Promise.resolve(),
      };

      const q = new OfflineQueue({ storage });
      await q.hydrate();

      expect(q.getAll().length).toBe(0);
    });

    it('does nothing when storage returns null', async () => {
      const storage: QueueStorage = {
        getItem: () => Promise.resolve(null),
        setItem: () => Promise.resolve(),
      };

      const q = new OfflineQueue({ storage });
      await q.hydrate();

      expect(q.getAll().length).toBe(0);
    });

    it('does nothing when no storage is configured', async () => {
      const q = new OfflineQueue();
      await q.hydrate();

      expect(q.getAll().length).toBe(0);
    });
  });

  describe('persist error handling', () => {
    it('queue remains in memory when storage.setItem fails', () => {
      const storage: QueueStorage = {
        getItem: () => Promise.resolve(null),
        setItem: () => Promise.reject(new Error('write failed')),
      };

      const q = new OfflineQueue({ storage });
      const entry = q.enqueue({ sessionId: 's1', text: 'persist-fail' });

      expect(entry).not.toBeNull();
      expect(q.getAll().length).toBe(1);
    });
  });

  describe('hydrate non-array data', () => {
    it('ignores non-array parsed data', async () => {
      const storage: QueueStorage = {
        getItem: () => Promise.resolve('"just a string"'),
        setItem: () => Promise.resolve(),
      };

      const q = new OfflineQueue({ storage });
      await q.hydrate();

      expect(q.getAll().length).toBe(0);
    });
  });
});
