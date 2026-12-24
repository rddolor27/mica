import type {
  EngineAction,
  EngineDownload,
  EngineInfo,
  EngineInstallation,
} from '../../shared/engines.ts';
import { createElement, createWebLink } from '../dom.ts';
import { createDownloadParts, formatSize, type Progress, type Question } from './downloadParts.ts';

export type RunAction = (action: EngineAction) => Promise<string | null>;

export type InstallControls = {
  buttons: HTMLButtonElement[];
  details: HTMLElement[];
  showProgress(progress: Progress): void;
};

export function createInstallControls(
  engine: EngineInfo,
  installation: EngineInstallation,
  runAction: RunAction,
): InstallControls {
  const { label } = engine;
  const { problem, meter, amount, showProgress, createActionButton, createQuestion } =
    createDownloadParts(label, installation.problem, runAction);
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
        return engine.state === 'ready'
          ? showWith([], askToRemove())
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
    const addedModels = engine.moreModels.filter(({ doneBytes }) => doneBytes > 0);
    const addedText = addedModels.map((model) => `, ${model.label}`).join('');
    const size = formatSize(
      [installation, ...addedModels].reduce((sum, { doneBytes }) => sum + doneBytes, 0),
    );
    return createQuestion('Delete', `Delete ${size}`, 'remove', [
      createElement('p', {
        textContent: `This deletes what Mica downloaded for ${label}${addedText}: ${size}. You can install it again later.`,
      }),
    ]);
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
