import { type GoalView, readAgentState } from '../../shared/goalView.ts';
import { createElement } from '../dom.ts';
import { createAnswerText } from './answerText.ts';

const author = createElement('p', { className: 'author' });
const answer = createElement('div', { className: 'document-text' });
const message = createElement(
  'article',
  { className: 'message', ariaLive: 'off', data: { side: 'model' } },
  author,
  answer,
);

export function showLiveMessage(
  container: HTMLElement,
  chat: GoalView,
  answerSoFar: string | undefined,
): void {
  if (chat.stage !== 'working') return message.remove();
  const [run] = chat.openRuns;
  author.dataset.modelId = run?.modelId ?? chat.soloWork?.chatModelId ?? '';
  const parts = answerSoFar
    ? [...createAnswerText(answerSoFar).children]
    : [createWaitingLine(run ? readAgentState(chat, run.agentId).detail : 'Thinking')];
  changeDifferentParts(answer, parts);
  if (message !== container.lastElementChild) container.append(message);
}

function createWaitingLine(text: string): HTMLElement {
  return createElement('p', {
    className: 'waiting-line status-mark',
    data: { urgency: 'working' },
    textContent: text,
  });
}

function changeDifferentParts(container: HTMLElement, newParts: Element[]): void {
  const oldParts = [...container.children];
  for (const [index, part] of newParts.entries()) {
    const oldPart = oldParts[index];
    if (!oldPart) container.append(part);
    else if (!oldPart.isEqualNode(part)) oldPart.replaceWith(part);
  }
  for (const part of oldParts.slice(newParts.length)) part.remove();
}
