export function trackInsertionPoint(
  input: HTMLTextAreaElement,
  signal: AbortSignal,
): (spokenWords: string) => void {
  let position = input.selectionEnd;
  let knownText = input.value;

  input.addEventListener(
    'input',
    () => {
      position = followEdit(position, knownText, input.value);
      knownText = input.value;
    },
    { signal },
  );

  return function insertSpokenWords(spokenWords) {
    const addition = addSpacesAround(
      knownText.slice(0, position),
      spokenWords,
      knownText.slice(position),
    );
    const { selectionStart, selectionEnd } = input;
    input.setRangeText(addition, position, position);
    if (selectionStart === position) {
      input.setSelectionRange(selectionStart + addition.length, selectionEnd + addition.length);
    }
    position += addition.length;
    knownText = input.value;
    if (position === knownText.length) input.scrollTop = input.scrollHeight;
  };
}

function followEdit(position: number, oldText: string, newText: string): number {
  const textAfter = oldText.slice(position);
  if (newText.endsWith(textAfter)) return newText.length - textAfter.length;
  return newText.startsWith(oldText.slice(0, position)) ? position : newText.length;
}

function addSpacesAround(textBefore: string, words: string, textAfter: string): string {
  const needsSpaceBefore = /\S$/.test(textBefore) && !/^[.,!?;:]/.test(words);
  const needsSpaceAfter = /^[^\s.,!?;:]/.test(textAfter);
  return `${needsSpaceBefore ? ' ' : ''}${words}${needsSpaceAfter ? ' ' : ''}`;
}
