export type AttachedFile = { id: string; name: string; characterCount: number };

export const MAX_FILES_AT_ONCE = 10;
export const MAX_FILE_BYTES = 20_000_000;
export const MAX_ATTACHED_CHARACTERS = 300_000;

export function findAttachProblem(attached: AttachedFile[], added: AttachedFile[]): string | null {
  if (added.length === 0) return null;
  if (added.length > MAX_FILES_AT_ONCE) {
    return `You can attach ${MAX_FILES_AT_ONCE} files at once.`;
  }
  const characterCount = [...attached, ...added].reduce(
    (total, file) => total + file.characterCount,
    0,
  );
  return characterCount > MAX_ATTACHED_CHARACTERS ? describeTooMuchText(characterCount) : null;
}

export function describeTooMuchText(characterCount: number): string {
  return `That is ${formatCount(characterCount)} characters of text, and ${formatCount(MAX_ATTACHED_CHARACTERS)} is the most for all files together. Attach only the part you need.`;
}

export function describeFileLength({ characterCount }: AttachedFile): string {
  return `${formatCount(characterCount)} characters`;
}

function formatCount(count: number): string {
  return count.toLocaleString('en-US');
}
