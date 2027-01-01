import { reducedIp, unmappedIp } from '@shared/audit/audit-ip-anonymizer.job';

import type { KnownTestAccounts } from '@modules/admin/domain/audience/audience';

const PRIVATE_IPV4 =
  '0.0.0.0/8,10.0.0.0/8,100.64.0.0/10,127.0.0.0/8,169.254.0.0/16,172.16.0.0/12,192.0.0.0/24,' +
  '192.0.2.0/24,192.168.0.0/16,198.18.0.0/15,198.51.100.0/24,203.0.113.0/24,224.0.0.0/3';
const PRIVATE_IPV6 = '::/8,2001:db8::/32,fc00::/7,fe80::/10,ff00::/8';

export const touchesPrivateNetwork = (address: string): string =>
  `${address} && ANY('{${PRIVATE_IPV4},${PRIVATE_IPV6}}'::inet[])`;

const addressAtCreation = (person: string): string => `
  SELECT CASE WHEN first.created_at < NOW() - INTERVAL '13 months'
              THEN ${reducedIp('first.ip')} ELSE first.ip END AS ip
    FROM (SELECT ${unmappedIp('log.ip')} AS ip, log.created_at
            FROM audit_logs log
           WHERE log.actor_id = ${person}.id AND log.ip IS NOT NULL
           ORDER BY log.created_at
           LIMIT 1) first
   WHERE first.created_at < ${person}."createdAt" + INTERVAL '24 hours'
     AND NOT (${touchesPrivateNetwork('first.ip')})`;

export const knownAt = (network: string, address: string, date: string): string => `
  ${network}.network && ${address}
  AND (${network}.retired_at IS NULL OR ${date} < ${network}.retired_at)`;

const closestNetwork = (person: string, address: string): string => `
  SELECT CASE WHEN COUNT(DISTINCT known.audience) > 1 THEN 'to_confirm'
              ELSE MIN(known.audience) END AS audience,
         STRING_AGG(DISTINCT known.name, ', ' ORDER BY known.name) AS name,
         ARRAY_AGG(known.id) AS ids
    FROM (SELECT network.id, network.audience, network.name,
                 RANK() OVER (ORDER BY masklen(network.network) DESC,
                                       (network.source = 'github')) AS rank
            FROM known_networks network
           WHERE ${knownAt('network', address, `${person}."createdAt"`)}) known
   WHERE known.rank = 1`;

const literal = (value = ''): string => `'${value.trim().toLowerCase().replaceAll("'", "''")}'`;

export const peopleWithAudience = ({ automated, storeTester }: KnownTestAccounts): string => `
  SELECT u.id,
         COALESCE(u.audience_choice, rule.audience, closest.audience, 'visitor') AS audience,
         CASE WHEN u.audience_choice IS NOT NULL THEN 'manual'
              WHEN u.role <> 'visitor' THEN 'role'
              WHEN rule.audience IS NOT NULL THEN 'known_account'
              WHEN closest.audience IS NOT NULL THEN 'network'
              WHEN origin.ip IS NULL THEN 'unknown_network'
              ELSE 'no_sign' END AS reason,
         CASE WHEN u.audience_choice IS NULL AND rule.audience IS NULL
              THEN closest.name END AS network,
         CASE WHEN u.audience_choice IS NULL AND rule.audience IS NULL
              THEN closest.ids END AS network_ids
    FROM users u
    CROSS JOIN LATERAL (
      SELECT CASE WHEN u.role <> 'visitor' THEN 'team'
                  WHEN LOWER(u.email) = ${literal(automated)} THEN 'automated'
                  WHEN LOWER(u.email) = ${literal(storeTester)} THEN 'store_tester'
             END AS audience) rule
    LEFT JOIN LATERAL (${addressAtCreation('u')}) origin ON TRUE
    LEFT JOIN LATERAL (${closestNetwork('u', 'origin.ip')}) closest ON TRUE
   WHERE u.deleted_at IS NULL`;

export const visitors = (known: KnownTestAccounts): string => `
  SELECT person.id FROM (${peopleWithAudience(known)}) person WHERE person.audience = 'visitor'`;
