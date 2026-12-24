import { createElement } from '../dom.ts';

const sizeFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

export type Progress = { doneBytes: number; totalBytes: number };

export type Question = { element: HTMLElement; opener: HTMLButtonElement };

export type DownloadParts<Action extends string> = {
  problem: HTMLElement;
  meter: HTMLElement;
  amount: HTMLElement;
  showProgress(progress: Progress): void;
  createActionButton(text: string, action: Action): HTMLButtonElement;
  createQuestion(
    openText: string,
    yesText: string,
    action: Action,
    content: (HTMLElement | false)[],
  ): Question;
};

export function createDownloadParts<Action extends string>(
  label: string,
  firstProblem: string,
  runAction: (action: Action) => Promise<string | null>,
): DownloadParts<Action> {
  const problem = createElement('p', {
    className: 'form-problem',
    role: 'status',
    textContent: firstProblem,
  });
  const meter = createElement('div', { className: 'hexagon-meter', role: 'progressbar' });
  meter.ariaLabel = `Install ${label}`;
  const amount = createElement('p', { className: 'quiet' });
  return { problem, meter, amount, showProgress, createActionButton, createQuestion };

  function showProgress({ doneBytes, totalBytes }: Progress): void {
    const percent = Math.floor((doneBytes / totalBytes) * 100);
    meter.style.setProperty('--used-share', `${percent}%`);
    meter.ariaValueNow = String(percent);
    amount.textContent = `${formatSize(doneBytes)} of ${formatSize(totalBytes)}`;
  }

  function createQuestion(
    openText: string,
    yesText: string,
    action: Action,
    content: (HTMLElement | false)[],
  ): Question {
    const opener = createButton(openText, () => {
      element.hidden = !element.hidden;
      if (!element.hidden) yesButton.focus();
    });
    const yesButton = createActionButton(yesText, action);
    yesButton.classList.add('button-main');
    const noButton = createButton('Cancel', () => {
      element.hidden = true;
      opener.focus();
    });
    const element = createElement(
      'div',
      { className: 'install-question', hidden: true },
      ...content,
      createElement('div', { className: 'button-row' }, yesButton, noButton),
    );
    return { element, opener };
  }

  function createActionButton(text: string, action: Action): HTMLButtonElement {
    const button = createButton(text, async () => {
      if (button.ariaDisabled === 'true') return;
      button.ariaDisabled = 'true';
      problem.textContent = await runAction(action);
      button.ariaDisabled = 'false';
    });
    return button;
  }

  function createButton(text: string, press: () => void): HTMLButtonElement {
    const button = createElement('button', {
      type: 'button',
      className: 'button',
      textContent: text,
      ariaLabel: `${text}: ${label}`,
    });
    button.addEventListener('click', press);
    return button;
  }
}

export function formatSize(bytes: number): string {
  return bytes >= 1e9
    ? `${sizeFormat.format(bytes / 1e9)} GB`
    : `${sizeFormat.format(Math.floor(bytes / 1e6))} MB`;
}
