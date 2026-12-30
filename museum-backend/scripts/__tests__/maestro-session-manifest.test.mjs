import { describe, it, expect } from '@jest/globals';
import { entryOf } from './helpers/maestro-commands.mjs';
import { readFlow } from './helpers/maestro-flows.mjs';
import { runRealShard } from './helpers/maestro-runner.mjs';

const { shards } = JSON.parse(readFlow('shards.json'));
const ENTRIES = ['helpers/signed-in.yaml', 'helpers/chat-entry.yaml'];
const ALWAYS_ISOLATED = [
  'modal-paywall-quota-upsell.yaml',
  'net-auth-geo-edge.yaml',
  'chat-flow.yaml',
  'chat-cartel-deeplink.yaml',
  'chat-history-pagination.yaml',
  'museum-chat-flow.yaml',
  'consent-location-grant.yaml',
  'settings-locale-switch.yaml',
  'settings-audio-description.yaml',
];

const isConnected = (flow) => ENTRIES.includes(entryOf(flow));

const playShard = (shard) =>
  runRealShard(shard).map((call) => ({ ...call, connected: isConnected(call.flow) }));

const freshConnected = (calls) =>
  calls.filter(({ connected, resumes }) => connected && !resumes).map(({ flow }) => flow);

describe('SESSION-MAESTRO-2', () => {
  it("SESSION-MAESTRO-2 · chaque groupe n'ouvre la session commune qu'une fois", () => {
    const withSession = shards.map(({ name }) => name).filter((name) => name !== 'auth');
    expect(withSession).toEqual(expect.arrayContaining(['chat', 'museum', 'settings', 'netshape']));

    for (const shard of [...withSession, 'netshapeSmoke']) {
      const calls = playShard(shard);
      const firstIsolated = calls.findIndex(({ connected }) => !connected);
      const tail = firstIsolated === -1 ? [] : calls.slice(firstIsolated);

      expect({ shard, fresh: freshConnected(calls) }).toEqual({ shard, fresh: [calls[0].flow] });
      expect({ shard, late: tail.filter(({ connected }) => connected) }).toEqual({
        shard,
        late: [],
      });
      expect(tail.filter(({ resumes }) => resumes)).toEqual([]);
    }

    expect(playShard('netshape')[0].flow).toBe('net-offline-queue-resync.yaml');
    expect(playShard('netshapeSmoke').map(({ flow }) => flow)).toEqual([
      'net-offline-queue-resync.yaml',
      'net-chat-edge.yaml',
    ]);

    for (const shard of ['auth', 'smoke']) {
      expect(playShard(shard).filter(({ connected }) => connected)).toEqual([]);
    }

    expect(freshConnected(playShard('all'))).toHaveLength(withSession.length);
    expect(ALWAYS_ISOLATED.filter(isConnected)).toEqual([]);
  });
});
