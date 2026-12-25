export const KEY_HELP = 'Enter sends, Shift + Enter makes a new line.';

export function sendOnEnter(input: HTMLTextAreaElement, send: () => void): void {
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send();
  });
}
