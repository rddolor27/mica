import type { GoalView } from '../../shared/goalView.ts';
import { MAX_TITLE_LENGTH } from '../../shared/projects.ts';
import { deleteChat, renameChat } from '../commands.ts';
import { createElement, findElement } from '../dom.ts';
import type { Reply } from '../requests.ts';
import { describeStage, findUrgency } from '../stages.ts';

type Panel = { chatId: string; element: HTMLElement };

export type ChatList = { show(chats: GoalView[], selectedId: string | null): void };

export function createChatList(isInIdea: (chatId: string) => boolean): ChatList {
  const list = findElement('chat-list');
  const search = findElement<HTMLInputElement>('chat-search');
  const note = findElement('chat-list-note');
  let chats: GoalView[] = [];
  let selectedId: string | null = null;
  let panel: Panel | null = null;
  let shownKey = '';

  search.addEventListener('input', showList);

  return {
    show(newChats, newSelectedId) {
      chats = newChats.toSorted((a, b) => (a.lastWordsTime < b.lastWordsTime ? 1 : -1));
      selectedId = newSelectedId;
      showList();
    },
  };

  function showList(): void {
    const wantedText = search.value.trim().toLowerCase();
    const foundChats = chats.filter((chat) => hasText(chat, wantedText));
    search.hidden = chats.length === 0;
    note.textContent =
      chats.length === 0 ? 'Your chats will be here.' : 'No chat has these words.';
    const key = JSON.stringify([
      selectedId,
      panel?.chatId,
      ...foundChats.map((chat) => [chat.id, chat.title, describeStage(chat)]),
    ]);
    if (key === shownKey) return;
    shownKey = key;
    const focused = document.activeElement;
    list.replaceChildren(...foundChats.map(createChatItem));
    if (focused instanceof HTMLElement && panel?.element.contains(focused)) focused.focus();
  }

  function createChatItem(chat: GoalView): HTMLElement {
    const isOpen = panel?.chatId === chat.id;
    const link = createElement(
      'a',
      { href: `#${chat.id}`, title: chat.title, ariaCurrent: chat.id === selectedId ? 'page' : null },
      createElement('span', { className: 'goal-title', textContent: chat.title }),
      chat.stage !== 'answered' &&
        createElement('span', {
          className: 'goal-stage status-mark',
          data: { urgency: findUrgency(chat) },
          textContent: describeStage(chat),
        }),
    );
    const moreButton = createElement('button', {
      type: 'button',
      className: 'icon-button more-button',
      ariaLabel: `Rename or delete: ${chat.title}`,
      title: 'Rename or delete',
      ariaExpanded: String(isOpen),
    });
    moreButton.addEventListener('click', () => {
      if (isOpen) return closePanel();
      openPanel(chat.id, createChoices(chat));
    });
    return createElement(
      'li',
      { className: 'chat-item', data: { chatId: chat.id } },
      link,
      moreButton,
      isOpen && panel !== null && panel.element,
    );
  }

  function openPanel(chatId: string, element: HTMLElement): void {
    panel = { chatId, element };
    shownKey = '';
    showList();
    element.querySelector<HTMLElement>('input, button')?.focus();
  }

  function closePanel(): void {
    const chatId = panel?.chatId;
    panel = null;
    showList();
    const item = [...list.children].find(
      (child) => child instanceof HTMLElement && child.dataset.chatId === chatId,
    );
    (item?.querySelector('button') ?? findElement('new-chat')).focus();
  }

  function createChoices(chat: GoalView): HTMLElement {
    return createPanelForm(
      null,
      createButtons(
        createButton('Rename', () => openPanel(chat.id, createRenameForm(chat))),
        createButton('Delete', () => openPanel(chat.id, createDeleteForm(chat))),
      ),
    );
  }

  function createRenameForm(chat: GoalView): HTMLElement {
    const title = createElement('input', {
      type: 'text',
      ariaLabel: 'New name of the chat',
      maxLength: MAX_TITLE_LENGTH,
      required: true,
      value: chat.title,
    });
    return createPanelForm(
      () => renameChat(chat.id, title.value),
      title,
      createButtons(createSubmitButton('Save'), createButton('Cancel', closePanel)),
    );
  }

  function createDeleteForm(chat: GoalView): HTMLElement {
    return createPanelForm(
      () => deleteChat(chat.id),
      createElement('p', {
        textContent: `Delete this chat? Its text is gone for good. Its tokens still count.${isInIdea(chat.id) ? ' The idea that you made from it keeps its copy.' : ''}`,
      }),
      createButtons(createButton('Keep it', closePanel), createSubmitButton('Delete it')),
    );
  }

  function createPanelForm(
    command: (() => Promise<Reply<unknown>>) | null,
    ...children: HTMLElement[]
  ): HTMLElement {
    const problem = createElement('p', { className: 'form-problem', role: 'alert' });
    const form = createElement('form', { className: 'chat-panel' }, ...children, problem);
    form.addEventListener('keydown', ({ key }) => {
      if (key === 'Escape') closePanel();
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const reply = await command?.();
      if (reply?.ok) closePanel();
      else problem.textContent = reply?.message ?? '';
    });
    return form;
  }
}

function hasText(chat: GoalView, wantedText: string): boolean {
  if (wantedText === '') return true;
  const texts = chat.conversation.flatMap((item) => ('text' in item ? item.text : []));
  return [chat.title, ...texts].some((text) => text.toLowerCase().includes(wantedText));
}

function createButtons(...buttons: HTMLButtonElement[]): HTMLElement {
  return createElement('div', { className: 'button-row' }, ...buttons);
}

function createSubmitButton(label: string): HTMLButtonElement {
  return createElement('button', { type: 'submit', className: 'button', textContent: label });
}

function createButton(label: string, press: () => void): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: label,
  });
  button.addEventListener('click', press);
  return button;
}
