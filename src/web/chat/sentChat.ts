import type { ChatMessage, SourceChat } from '../../shared/events.ts';
import { countOf, createElement } from '../dom.ts';
import { createAnswerText } from './answerText.ts';

export function createSentChat({ title, messages }: SourceChat): HTMLElement {
  return createElement(
    'details',
    { className: 'sent-file' },
    createElement(
      'summary',
      { title: 'See the chat that the team reads' },
      createElement('span', { className: 'file-name', textContent: `Chat: ${title}` }),
      createElement('span', { className: 'quiet', textContent: countOf(messages.length, 'message') }),
    ),
    createElement('div', { className: 'chat-copy', tabIndex: 0 }, ...messages.flatMap(createMessage)),
  );
}

function createMessage({ writer, text }: ChatMessage): HTMLElement[] {
  return writer === 'owner'
    ? [createWriterName('You'), createElement('p', { textContent: text })]
    : [createWriterName('The model'), createAnswerText(text)];
}

function createWriterName(name: string): HTMLElement {
  return createElement('p', { className: 'quiet', textContent: name });
}
