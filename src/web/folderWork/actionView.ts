import type {
  DiffLine,
  FileChange,
  FinishedCommand,
  FolderAction,
  FolderLook,
  NotesReading,
} from '../../shared/events.ts';
import { countOf, createElement } from '../dom.ts';

const LINE_SIGNS: Record<DiffLine['mark'], string> = { same: ' ', added: '+', removed: '−', gap: '' };

export function describeLook({ did, target }: FolderLook): string {
  switch (did) {
    case 'listed':
      return target === '.' ? 'Looked at the files.' : `Looked at the files in ${target}.`;
    case 'read':
      return `Read ${target}.`;
    case 'searched':
      return `Searched for "${target}".`;
  }
}

export function describeNotesReading({ path, isCut, problem }: NotesReading): string {
  if (problem !== null) return `Did not read the notes for agents in this folder. ${problem}`;
  return isCut
    ? `Read the start of the notes for agents in ${path}. The file is too long to give all of it.`
    : `Read the notes for agents in ${path}.`;
}

export function createActionView(action: FolderAction): HTMLElement[] {
  if (action.kind === 'changeFile') return [createDiff(action.lines)];
  return [
    createElement('pre', { className: 'code-box', textContent: action.command }),
    createElement('p', { textContent: action.reason }),
    createElement('p', {
      className: 'quiet',
      textContent: 'A command can do everything that you can do on this computer.',
    }),
  ];
}

export function createChangeStep({ path, isNew, lines }: FileChange): HTMLElement {
  const countLines = (mark: DiffLine['mark']) =>
    lines.filter((line) => line.mark === mark).length;
  return createStep(
    `${isNew ? 'Made' : 'Changed'} ${path} (+${countLines('added')} −${countLines('removed')})`,
    createDiff(lines),
  );
}

export function createCommandStep(finished: FinishedCommand): HTMLElement {
  const { command, exitCode, output, problem } = finished;
  const end = problem ?? (exitCode === 0 ? 'It worked.' : `It ended with code ${exitCode}.`);
  return createElement(
    'div',
    { className: 'note' },
    createStep(
      `Ran ${command}. ${end}`,
      createElement('pre', { className: 'code-box', textContent: output || 'No output.' }),
    ),
  );
}

export function createStep(title: string, content: HTMLElement, author = 'Agent'): HTMLElement {
  return createElement(
    'details',
    { className: 'folder-step' },
    createElement(
      'summary',
      {},
      createElement('strong', { textContent: `${author}: ` }),
      title,
    ),
    content,
  );
}

function createDiff(lines: DiffLine[]): HTMLElement {
  return createElement(
    'pre',
    { className: 'code-box' },
    ...lines.map(({ mark, text }) =>
      createElement('span', {
        className: 'diff-line',
        data: { mark },
        textContent:
          mark === 'gap' ? `${countOf(Number(text), 'line')} without a change` : LINE_SIGNS[mark] + text,
      }),
    ),
  );
}
