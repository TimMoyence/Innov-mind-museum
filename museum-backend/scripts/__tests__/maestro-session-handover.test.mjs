import { describe, it, expect } from '@jest/globals';
import {
  CONNECTED,
  CONNECTED_BY_CHAT,
  ISOLATED,
  runFakeShards,
} from './helpers/maestro-runner.mjs';

const sessionsOf = (flows, options = {}) =>
  runFakeShards({ shards: { groupe: flows }, shard: 'groupe', ...options }).map(
    ({ flow, resumes }) => `${flow} ${resumes ? 'reprend' : 'zéro'}`,
  );

const twoConnected = { 'a.yaml': CONNECTED, 'b.yaml': CONNECTED_BY_CHAT };

describe('SESSION-MAESTRO-1', () => {
  it("SESSION-MAESTRO-1 · la session passe d'un parcours connecté réussi au suivant, jamais d'un isolé ni d'un échec", () => {
    expect(sessionsOf(twoConnected)).toEqual(['a.yaml zéro', 'b.yaml reprend']);

    expect(sessionsOf(twoConnected, { failures: { 'a.yaml': 1 } })).toEqual([
      'a.yaml zéro',
      'a.yaml zéro',
      'b.yaml reprend',
    ]);

    expect(sessionsOf({ 'a.yaml': CONNECTED, 'p.yaml': ISOLATED, 'b.yaml': CONNECTED })).toEqual([
      'a.yaml zéro',
      'p.yaml zéro',
      'b.yaml zéro',
    ]);

    expect(sessionsOf(twoConnected, { failures: { 'b.yaml': 1 } })).toEqual([
      'a.yaml zéro',
      'b.yaml reprend',
      'b.yaml zéro',
    ]);

    expect(sessionsOf(twoConnected, { failures: { 'a.yaml': 2 } })).toEqual([
      'a.yaml zéro',
      'a.yaml zéro',
      'b.yaml zéro',
    ]);

    expect(sessionsOf(twoConnected, { failures: { 'a.yaml': 1 }, attempts: 1 })).toEqual([
      'a.yaml zéro',
      'b.yaml zéro',
    ]);

    const all = runFakeShards({
      shards: {
        premier: { 'a.yaml': CONNECTED, 'p.yaml': ISOLATED },
        second: { 'b.yaml': CONNECTED, 'c.yaml': CONNECTED },
      },
      shard: 'all',
    });
    expect(all.filter(({ resumes }) => resumes).map(({ flow }) => flow)).toEqual(['c.yaml']);
  });
});
