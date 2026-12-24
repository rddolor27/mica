import type {
  EngineAction,
  EngineDownload,
  EngineInfo,
  EngineInstallation,
} from '../../shared/engines.ts';
import { createElement, createWebLink } from '../dom.ts';

const sizeFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

export type RunAction = (action: EngineAction) => Promise<string | null>;

export type InstallControls = {
  buttons: HTMLButtonElement[];
  details: HTMLElement[];
  showProgress(installation: EngineInstallation): void;
};

type Question = { element: HTMLElement; opener: HTMLButtonElement };

export function createInstallControls(
  engine: EngineInfo,
  installation: EngineInstallation,
  runAction: RunAction,
): InstallControls {
  const { label } = engine;
  const problem = createElement('p', {
    className: 'form-problem',
    role: 'status',
    textContent: installation.problem,
  });
  const meter = createElement('div', { className: 'hexagon-meter', role: 'progressbar' });
  meter.ariaLabel = `Install ${label}`;
  const amount = createElement('p', { className: 'quiet' });
  showProgress(installation);
  return { ...choose(), showProgress };

  function choose(): Omit<InstallControls, 'showProgress'> {
    switch (installation.state) {
      case 'installing':
        return {
          buttons: installation.canPause ? [createActionButton('Stop', 'pause')] : [],
          details: [
            createElement('p', { role: 'status', textContent: `${installation.step}.` }),
            meter,
            amount,
            createElement('p', {
              className: 'quiet',
              textContent: installation.canPause
                ? 'You can close Settings. If you close Mica, you can continue later.'
                : 'You can close Settings. This part can take a few minutes.',
            }),
            problem,
          ],
        };
      case 'started':
        return { buttons: [createActionButton('Stop', 'stop')], details: [problem] };
      case 'installed':
        if (engine.state === 'ready') return showWith([], askToRemove());
        return engine.state === 'notRunning'
          ? showWith([createActionButton('Start', 'start')], askToRemove())
          : { buttons: [], details: [] };
      case 'paused':
        return showWith([createActionButton('Continue', 'install')], askToRemove(), meter, amount);
      case 'notInstalled':
      case 'handedOver':
        return engine.state === 'notRunning'
          ? showWith([], askToInstall())
          : { buttons: [], details: [] };
    }
  }

  function showWith(
    buttons: HTMLButtonElement[],
    question: Question,
    ...details: HTMLElement[]
  ): Omit<InstallControls, 'showProgress'> {
    return {
      buttons: [...buttons, question.opener],
      details: [...details, problem, question.element],
    };
  }

  function askToInstall(): Question {
    const size = formatSize(installation.totalBytes);
    return createQuestion('Install', `Download ${size}`, 'install', [
      createElement('p', { textContent: describePlan(label, installation) }),
      createElement('ul', {}, ...installation.downloads.map(createDownloadItem)),
      installation.alsoGets !== '' &&
        createElement('p', { textContent: `Then it gets ${installation.alsoGets}.` }),
      createElement('p', { className: 'quiet', textContent: 'By downloading, you accept these licences.' }),
    ]);
  }

  function askToRemove(): Question {
    const size = formatSize(installation.doneBytes);
    return createQuestion('Delete', `Delete ${size}`, 'remove', [
      createElement('p', {
        textContent: `This deletes what Mica downloaded for ${label}: ${size}. You can install it again later.`,
      }),
    ]);
  }

  function createQuestion(
    openText: string,
    yesText: string,
    action: EngineAction,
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

  function createActionButton(text: string, action: EngineAction): HTMLButtonElement {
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

  function showProgress({ doneBytes, totalBytes }: EngineInstallation): void {
    const percent = Math.floor((doneBytes / totalBytes) * 100);
    meter.style.setProperty('--used-share', `${percent}%`);
    meter.ariaValueNow = String(percent);
    amount.textContent = `${formatSize(doneBytes)} of ${formatSize(totalBytes)}`;
  }
}

function describePlan(
  label: string,
  { usesInstaller, folder }: EngineInstallation,
): string {
  return usesInstaller
    ? `Mica downloads the official installer, checks it and runs it without a window. It installs ${label} for your Windows account. You can remove it later in the Windows settings, under Apps.`
    : `Mica downloads these files, checks them and keeps them in ${folder}.`;
}

function createDownloadItem(download: EngineDownload): HTMLElement {
  const { what, sizeBytes, from, name, licence, licenceUrl } = download;
  return createElement(
    'li',
    {},
    createElement('strong', { textContent: what }),
    createElement(
      'span',
      { className: 'quiet' },
      `${name}, ${formatSize(sizeBytes)} from ${from}. Licence: `,
      createWebLink(licenceUrl, licence),
    ),
  );
}

function formatSize(bytes: number): string {
  return bytes >= 1e9
    ? `${sizeFormat.format(bytes / 1e9)} GB`
    : `${sizeFormat.format(Math.floor(bytes / 1e6))} MB`;
}
