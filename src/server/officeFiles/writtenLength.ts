import { failAsTooBig } from './unreadableFile.ts';

const MAX_WRITTEN_CHARACTERS = 10_000_000;

export function createLengthLimit(): (writtenText: string) => void {
  let writtenCharacters = 0;
  return (writtenText) => {
    writtenCharacters += writtenText.length + 1;
    if (writtenCharacters > MAX_WRITTEN_CHARACTERS) failAsTooBig();
  };
}
