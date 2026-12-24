export function isAtLeast(version: string, minimum: string): boolean {
  const parts = version.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const minimumParts = minimum.split('.').map(Number);
  const firstDifference = minimumParts.findIndex((part, index) => (parts[index] ?? 0) !== part);
  return (
    firstDifference === -1 ||
    (parts[firstDifference] ?? 0) > (minimumParts[firstDifference] ?? 0)
  );
}
