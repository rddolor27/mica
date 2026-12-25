import {
  type AttachedFile,
  describeFileLength,
  findAttachProblem,
  MAX_FILE_BYTES,
  MAX_FILES_AT_ONCE,
} from '../../shared/attachedFiles.ts';
import type { GoalView } from '../../shared/goalView.ts';
import { countOf, createElement } from '../dom.ts';
import { sendFile } from '../requests.ts';
import { followDroppedFiles } from './fileDrop.ts';

type TrayFile = { name: string; file: AttachedFile | null };

export type TakenFiles = { fileIds: string[]; chatId: string | undefined; putBack(): void };

export type FileTray = {
  list: HTMLElement;
  button: HTMLButtonElement;
  show(placeId: string, attachedFiles: AttachedFile[]): void;
  attachChat(chat: GoalView): void;
  refreshChat(findChat: (chatId: string) => GoalView | undefined): void;
  hasChat(): boolean;
  findSendProblem(text: string): string | null;
  takeFiles(): TakenFiles;
};

export function createFileTray(
  showProblem: (message: string) => void,
  followChat = () => {},
): FileTray {
  const filesByPlace = new Map<string, TrayFile[]>();
  let shownPlaceId = '';
  let shownAttachedFiles: AttachedFile[] = [];
  let attachedChat: GoalView | null = null;
  let lastReading: Promise<void> = Promise.resolve();

  const list = createElement('ul', { className: 'file-list', ariaLabel: 'Files to send' });
  const button = createElement('button', {
    type: 'button',
    className: 'button attach-button',
    ariaLabel: 'Attach files',
    title: 'Attach Word, Excel, PDF or text files. You can also drop them here.',
  });
  const picker = createElement('input', { type: 'file', multiple: true });
  button.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    addFiles([...(picker.files ?? [])]);
    picker.value = '';
  });
  followDroppedFiles({ button, addFiles, showProblem });

  return {
    list,
    button,
    show(placeId, attachedFiles) {
      const isOtherPlace = placeId !== shownPlaceId;
      shownPlaceId = placeId;
      shownAttachedFiles = attachedFiles;
      if (isOtherPlace) showFiles();
    },
    attachChat: changeChat,
    refreshChat(findChat) {
      if (!attachedChat) return;
      const chat = findChat(attachedChat.id) ?? null;
      if (chat !== attachedChat) changeChat(chat);
    },
    hasChat: () => attachedChat !== null,
    findSendProblem,
    takeFiles,
  };

  function changeChat(chat: GoalView | null): void {
    attachedChat = chat;
    showFiles();
    followChat();
  }

  function findSendProblem(text: string): string | null {
    const files = readTray(shownPlaceId);
    if (files.some(({ file }) => file === null)) {
      return 'A file is still being read. Send again in a moment.';
    }
    return files.length > 0 && text.trim() === '' && !attachedChat
      ? 'Say what to do with the file too.'
      : null;
  }

  function takeFiles(): TakenFiles {
    const placeId = shownPlaceId;
    const taken = readTray(placeId);
    const takenChat = attachedChat;
    changeTray(placeId, []);
    changeChat(null);
    return {
      fileIds: taken.flatMap(({ file }) => file?.id ?? []),
      chatId: takenChat?.id,
      putBack() {
        changeTray(placeId, [...taken, ...readTray(placeId)]);
        changeChat(takenChat);
      },
    };
  }

  function addFiles(files: File[]): void {
    const placeId = shownPlaceId;
    const attachedFiles = attachedChat?.files ?? shownAttachedFiles;
    const room = MAX_FILES_AT_ONCE - readTray(placeId).length;
    const problems = files.length > room ? [`You can attach ${MAX_FILES_AT_ONCE} files at once.`] : [];
    const added = files.slice(0, room).map((source) => ({
      source,
      entry: { name: source.name, file: null } as TrayFile,
    }));
    changeTray(placeId, [...readTray(placeId), ...added.map(({ entry }) => entry)]);
    showProblem(problems.join(' '));
    for (const { source, entry } of added) {
      lastReading = lastReading.then(async () => {
        const problem = await readIntoTray(placeId, attachedFiles, source, entry);
        if (problem === null) return;
        changeTray(placeId, readTray(placeId).filter((other) => other !== entry));
        problems.push(problem);
        showProblem(problems.join(' '));
      });
    }
  }

  async function readIntoTray(
    placeId: string,
    attachedFiles: AttachedFile[],
    source: File,
    entry: TrayFile,
  ): Promise<string | null> {
    if (!readTray(placeId).includes(entry)) return null;
    if (source.size > MAX_FILE_BYTES) {
      return `${source.name} is too big. A file can have ${MAX_FILE_BYTES / 1_000_000} MB.`;
    }
    const reply = await sendFile(source);
    if (!reply.ok) return reply.message;
    const otherFiles = readTray(placeId).flatMap(({ file }) => file ?? []);
    const problem = findAttachProblem(attachedFiles, [...otherFiles, reply.value.file]);
    if (problem !== null) return `${source.name} was left out. ${problem}`;
    entry.file = reply.value.file;
    showFiles();
    return null;
  }

  function readTray(placeId: string): TrayFile[] {
    return filesByPlace.get(placeId) ?? [];
  }

  function changeTray(placeId: string, files: TrayFile[]): void {
    filesByPlace.set(placeId, files);
    showFiles();
  }

  function showFiles(): void {
    list.replaceChildren(
      ...(attachedChat ? [createChatChip(attachedChat)] : []),
      ...readTray(shownPlaceId).map(createFileChip),
    );
  }

  function createChatChip({ title, conversation }: GoalView): HTMLElement {
    const messageCount = conversation.filter(({ kind }) => kind !== 'paused').length;
    return createChip(`Chat: ${title}`, countOf(messageCount, 'message'), () => changeChat(null));
  }

  function createFileChip(entry: TrayFile): HTMLElement {
    const placeId = shownPlaceId;
    return createChip(
      entry.name,
      entry.file ? describeFileLength(entry.file) : 'Reading',
      () => changeTray(placeId, readTray(placeId).filter((other) => other !== entry)),
    );
  }

  function createChip(name: string, note: string, remove: () => void): HTMLElement {
    const removeButton = createElement('button', {
      type: 'button',
      className: 'remove-file',
      ariaLabel: `Remove ${name}`,
      title: 'Remove',
    });
    removeButton.addEventListener('click', () => {
      remove();
      button.focus();
    });
    return createElement(
      'li',
      { className: 'file-chip' },
      createElement('span', { className: 'file-name', textContent: name, title: name }),
      createElement('span', { className: 'quiet', textContent: note }),
      removeButton,
    );
  }
}
