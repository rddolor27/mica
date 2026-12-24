const LATEST_UNIX_TIME = 8_640_000_000_000;

export function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function readRoundedPercent(value: unknown): number | null {
  return isPositiveNumber(value) || value === 0 ? Math.round(value) : null;
}

export function readUnixTime(value: unknown): string | null {
  return isPositiveNumber(value) && value <= LATEST_UNIX_TIME
    ? new Date(value * 1000).toISOString()
    : null;
}
