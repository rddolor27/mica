import { type GoalView, hasStoppedByItself, isAtSpendingLimit } from '../../shared/goalView.ts';
import { chooseModel as saveModel, resumeGoal, sendMessage, startChat, stopGoal } from '../commands.ts';
import { createElement, findElement } from '../dom.ts';
import { createFileTray } from '../files/fileTray.ts';
import { createMicrophone } from '../microphone/microphone.ts';
import { createModelField, describeMissingModel } from '../modelField.ts';
import type { Reply } from '../requests.ts';
import { KEY_HELP, sendOnEnter } from '../sendOnEnter.ts';
import { START_HASHES } from '../sections.ts';
import { createSkillMenu } from '../skills/skillMenu.ts';

const NEW_CHAT = '';

export type ChatForm = {
  show(chat: GoalView | undefined, lastModelId: string | null): void;
  hide(): void;
  focus(): void;
};

export function createChatForm(openChat: (chatId: string) => void): ChatForm {
  const area = findElement('chat-area');
  const unsentTexts = new Map<string, string>();
  let shownChat: GoalView | undefined;
  let lastChatModelId: string | null = null;
  let newChatModelId: string | null = null;
  let isBusy = false;

  const heading = createElement('label', {
    htmlFor: 'chat-text',
    textContent: 'What do you want to ask?',
  });
  const waysToGetHelp = createWaysToGetHelp();
  const input = createElement('textarea', { id: 'chat-text', rows: 1, ariaLabel: 'Your message' });
  const microphone = createMicrophone(input);
  const fileTray = createFileTray(showProblem);
  const skillMenu = createSkillMenu(input);
  const modelField = createModelField(chooseModel);
  const sendButton = createElement('button', {
    type: 'submit',
    className: 'button button-main',
    textContent: 'Send',
  });
  const stopButton = createButton('Stop', stopGoal);
  stopButton.classList.add('stop-answer');
  const retryText = createElement('p', {});
  const retryButton = createButton('Try again', resumeGoal);
  const retryBar = createElement('div', { className: 'work-bar' }, retryText, retryButton);
  const problem = createElement('p', { className: 'form-problem', role: 'alert' });
  const form = createElement(
    'form',
    {},
    heading,
    retryBar,
    createElement(
      'div',
      { className: 'composer' },
      input,
      fileTray.list,
      fileTray.button,
      microphone.element,
      skillMenu.list,
      skillMenu.button,
      modelField.element,
      sendButton,
      stopButton,
    ),
    problem,
    waysToGetHelp,
  );
  area.append(form);

  sendOnEnter(input, sendText);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendText();
  });

  return { show, hide, focus: () => input.focus() };

  function show(chat: GoalView | undefined, lastModelId: string | null): void {
    area.hidden = false;
    lastChatModelId = lastModelId;
    if (chat?.id !== shownChat?.id) {
      stopListening();
      unsentTexts.set(shownChat?.id ?? NEW_CHAT, input.value);
      input.value = unsentTexts.get(chat?.id ?? NEW_CHAT) ?? '';
      showProblem('');
    }
    fileTray.show(chat?.id ?? NEW_CHAT, chat?.files ?? []);
    shownChat = chat;
    showState();
  }

  function hide(): void {
    if (area.hidden) return;
    stopListening();
    area.hidden = true;
  }

  function stopListening(): void {
    if (!microphone.keepUnfinishedWords()) microphone.endListening();
  }

  function showState(): void {
    const isAnswering = shownChat?.stage === 'working';
    area.dataset.stage = shownChat ? 'chat' : 'newIdea';
    for (const part of [heading, waysToGetHelp]) part.hidden = shownChat !== undefined;
    retryBar.hidden = shownChat?.stage !== 'paused';
    retryText.textContent = shownChat ? describeRetry(shownChat) : '';
    sendButton.hidden = isAnswering;
    stopButton.hidden = !isAnswering;
    for (const button of [sendButton, stopButton, retryButton]) button.disabled = isBusy;
    input.placeholder = describeInput(isAnswering);
    modelField.show(
      shownChat ? (shownChat.soloWork?.modelId ?? null) : (newChatModelId ?? lastChatModelId),
      isAnswering || isBusy,
    );
  }

  function describeInput(isAnswering: boolean): string {
    if (isAnswering) return 'You can already write your next message.';
    return shownChat
      ? `Ask more. ${KEY_HELP}`
      : `For example: Explain what a token is, in three sentences. ${KEY_HELP}`;
  }

  async function sendText(): Promise<void> {
    if (isBusy || shownChat?.stage === 'working' || microphone.keepUnfinishedWords()) return;
    const text = input.value;
    const sendProblem = fileTray.findSendProblem(text);
    if (sendProblem !== null) return showProblem(sendProblem);
    if (text.trim() === '') return;
    microphone.endListening();
    input.value = '';
    const { fileIds, putBack } = fileTray.takeFiles();
    const chatId = shownChat?.id;
    const isSent = await runCommand(() =>
      chatId === undefined ? startNewChat(text, fileIds) : sendMessage(chatId, text, fileIds),
    );
    if (isSent) return;
    input.value = text + input.value;
    putBack();
  }

  async function startNewChat(text: string, fileIds: string[]): Promise<Reply<unknown>> {
    const modelId = modelField.readModelId();
    if (modelId === '') return { ok: false, message: describeMissingModel() };
    const reply = await startChat(text, modelId, fileIds);
    if (reply.ok) {
      newChatModelId = null;
      openChat(reply.value.goalId);
    }
    return reply;
  }

  function chooseModel(modelId: string): void {
    const chatId = shownChat?.id;
    if (chatId === undefined) newChatModelId = modelId;
    else runCommand(() => saveModel(chatId, modelId));
  }

  function createButton(
    label: string,
    command: (chatId: string) => Promise<Reply<unknown>>,
  ): HTMLButtonElement {
    const button = createElement('button', {
      type: 'button',
      className: 'button',
      textContent: label,
    });
    button.addEventListener('click', () => {
      const chatId = shownChat?.id;
      if (chatId !== undefined) runCommand(() => command(chatId));
    });
    return button;
  }

  function showProblem(message: string): void {
    problem.textContent = message;
  }

  async function runCommand(command: () => Promise<Reply<unknown>>): Promise<boolean> {
    showProblem('');
    isBusy = true;
    showState();
    const reply = await command();
    isBusy = false;
    showState();
    if (!reply.ok) showProblem(reply.message);
    input.focus();
    return reply.ok;
  }
}

function createWaysToGetHelp(): HTMLElement {
  return createElement(
    'nav',
    { className: 'ways-to-get-help', ariaLabel: 'Let agents do the work' },
    createWayLink(START_HASHES.session, 'Session', 'One agent works in a folder or on the web.'),
    createWayLink(START_HASHES.team, 'Team', 'A main agent plans the work for a team.'),
  );
}

function createWayLink(href: string, name: string, description: string): HTMLElement {
  return createElement(
    'a',
    { href },
    createElement('strong', { textContent: name }),
    createElement('span', { textContent: description }),
  );
}

function describeRetry(chat: GoalView): string {
  if (isAtSpendingLimit(chat)) return 'You can change the limit in Settings, then try again.';
  return hasStoppedByItself(chat)
    ? 'There is no answer. Try again, or choose another model first.'
    : 'Try again, or write something else.';
}
