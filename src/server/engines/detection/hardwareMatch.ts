import { isAtLeast } from '../../versions.ts';
import type { HardwareNeed } from '../engine.ts';
import type { Computer, NvidiaCard } from './computer.ts';

export function findMetNeed(needs: HardwareNeed[], computer: Computer): HardwareNeed | null {
  return needs.find((need) => isMet(need, computer)) ?? null;
}

export function isForSpecialHardware({ minAppleChip, nvidia }: HardwareNeed): boolean {
  return minAppleChip !== undefined || nvidia !== undefined;
}

function isMet(need: HardwareNeed, computer: Computer): boolean {
  const { platform, arch, minSystemVersion, minAppleChip, nvidia } = need;
  return (
    platform === computer.platform &&
    arch === computer.arch &&
    (!minSystemVersion || isAtLeast(computer.systemVersion, minSystemVersion)) &&
    (!minAppleChip || (computer.appleChip ?? 0) >= minAppleChip) &&
    (!nvidia || computer.nvidiaCards.some((card) => hasNvidiaNeed(card, nvidia)))
  );
}

function hasNvidiaNeed(card: NvidiaCard, need: NonNullable<HardwareNeed['nvidia']>): boolean {
  return (
    isAtLeast(card.computeCapability, need.minComputeCapability) &&
    isAtLeast(card.driverVersion, need.minDriverVersion)
  );
}
