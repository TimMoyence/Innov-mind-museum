import {
  isNetworkRange,
  notPublic,
  parseNetwork,
} from '@modules/admin/domain/audience/network-range';
import ADDRESSES from 'tests/fixtures/addresses.json';

const codeOf = (network: unknown): unknown => {
  try {
    return parseNetwork(network);
  } catch (error) {
    return (error as { code: string }).code;
  }
};

describe('la lecture d’un réseau saisi', () => {
  it.each([
    [ADDRESSES.home, `${ADDRESSES.home}/32`],
    [` ${ADDRESSES.homeRange} `, ADDRESSES.homeRange],
    [ADDRESSES.homeMapped, `${ADDRESSES.home}/32`],
    [`${ADDRESSES.homeMapped}/120`, `${ADDRESSES.home}/24`],
    [ADDRESSES.homeIpv6, `${ADDRESSES.homeIpv6}/64`],
    [`${ADDRESSES.home}/8`, `${ADDRESSES.home}/8`],
    [`${ADDRESSES.home}/7`, 'NETWORK_TOO_WIDE'],
    [`${ADDRESSES.home}/33`, 'NETWORK_INVALID'],
    [`${ADDRESSES.home}/`, 'NETWORK_INVALID'],
    [`${ADDRESSES.homeMapped}/95`, 'NETWORK_INVALID'],
    ['', 'NETWORK_INVALID'],
    [undefined, 'NETWORK_INVALID'],
  ])('%j donne %s', (written, expected) => {
    expect(codeOf(written)).toBe(expected);
  });

  it.each([
    [ADDRESSES.githubRange, true],
    [ADDRESSES.githubIpv6Range, true],
    ['300.1.1.1/8', false],
    [7, false],
    [null, false],
  ])('%j est une plage : %s', (written, expected) => {
    expect(isNetworkRange(written)).toBe(expected);
  });

  it('une adresse non publique est un refus de saisie', () => {
    expect(notPublic()).toMatchObject({ statusCode: 400, code: 'NETWORK_NOT_PUBLIC' });
  });
});
