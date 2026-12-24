import { BlockList, isIP } from 'node:net';

type Family = 'ipv4' | 'ipv6';

const CLOSED_NETWORKS: Record<Family, [address: string, prefixLength: number][]> = {
  ipv4: [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['224.0.0.0', 3],
  ],
  ipv6: [
    ['::', 96],
    ['::ffff:0:0', 96],
    ['64:ff9b::', 96],
    ['64:ff9b:1::', 48],
    ['2001::', 32],
    ['2002::', 16],
    ['fc00::', 7],
    ['fe80::', 10],
    ['fec0::', 10],
    ['ff00::', 8],
  ],
};

const closedNetworks = { ipv4: listNetworks('ipv4'), ipv6: listNetworks('ipv6') };

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 0) return false;
  const family = version === 4 ? 'ipv4' : 'ipv6';
  return !closedNetworks[family].check(address, family);
}

export function isLoopbackHost(hostname: string): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

function listNetworks(family: Family): BlockList {
  const networks = new BlockList();
  for (const [address, prefixLength] of CLOSED_NETWORKS[family]) {
    networks.addSubnet(address, prefixLength, family);
  }
  return networks;
}
