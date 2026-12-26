import type { AppAction, AppUse } from '../../shared/apps.ts';
import { createElement } from '../dom.ts';
import { createStep } from '../folderWork/actionView.ts';
import { createFilledFields } from '../pageParts.ts';

export function askAboutApp({ title, appName }: AppAction): string {
  return `May the agent use "${title}" of ${appName}?`;
}

export function createAppActionView(action: AppAction): HTMLElement[] {
  return [
    action.fields.length > 0
      ? createFilledFields(action.fields)
      : createHint('It gives the app nothing.'),
    createElement('p', { textContent: action.reason }),
    createHint(describeEffect(action)),
  ];
}

export function createAppStep(
  { appName, title, input, output, problem }: AppUse,
  author: string,
): HTMLElement {
  return createElement(
    'div',
    { className: 'note' },
    createStep(
      `Used "${title}" of ${appName}.${problem === null ? '' : ` ${problem}`}`,
      createElement('pre', {
        className: 'code-box',
        textContent: `${input}\n\n${output || 'No answer.'}`,
      }),
      author,
    ),
  );
}

function describeEffect({ appName, onlyReads, destroys }: AppAction): string {
  if (destroys) {
    return `${appName} says that this can delete or overwrite something. The agent asks every time.`;
  }
  return onlyReads
    ? `${appName} says that this only reads. Mica can't check that.`
    : `This can change something in ${appName}, or send something.`;
}

function createHint(text: string): HTMLElement {
  return createElement('p', { className: 'quiet', textContent: text });
}
