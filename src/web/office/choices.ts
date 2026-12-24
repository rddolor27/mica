export function turnIntoNumber(text: string): number {
  let result = 0;
  for (const character of text) {
    result = (result * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003;
  }
  return result;
}

export function pick<T>(items: readonly T[], number: number): T {
  return items[number % items.length] as T;
}
