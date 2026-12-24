export class UnreadableFile extends Error {}

const DAMAGED = 'is damaged, so it cannot be opened.';

export function failAsDamaged(): never {
  throw new UnreadableFile(DAMAGED);
}

export function readOrFail<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof UnreadableFile) throw error;
    if (error instanceof Error && 'code' in error && error.code === 'ERR_BUFFER_TOO_LARGE') {
      return failAsTooBig();
    }
    return failAsDamaged();
  }
}

export function failAsTooBig(): never {
  throw new UnreadableFile('is too big once it is unpacked, so it was not opened.');
}
