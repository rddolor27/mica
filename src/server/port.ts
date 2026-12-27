const STANDARD_PORT = 4700;

export function findPort(): number {
  return Number(process.env.PORT ?? STANDARD_PORT);
}
