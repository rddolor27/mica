import type { ModelAction, OfferedModel } from '../../shared/engines.ts';
import { createElement, createWebLink } from '../dom.ts';
import { createDownloadParts, formatSize } from './downloadParts.ts';
import { createLiveElement, type LiveContent, type LiveElement } from './liveElement.ts';

export type RunModelAction = (modelName: string, action: ModelAction) => Promise<string | null>;

export type MoreModels = { element: HTMLElement; show(models: OfferedModel[]): void };

const STATE_LABELS: Record<OfferedModel['state'], string> = {
  notInstalled: '',
  installing: 'Downloading',
  paused: 'Not finished',
  installed: 'On this computer',
};

export function createMoreModels(
  engineLabel: string,
  firstModels: OfferedModel[],
  biggestCardMb: number,
  runAction: RunModelAction,
): MoreModels {
  const list = createElement('ul', { className: 'model-offers' });
  const element = createElement(
    'details',
    { className: 'start-steps' },
    createElement('summary', {
      textContent: 'More models',
      ariaLabel: `More models: ${engineLabel}`,
    }),
    list,
  );
  const items = new Map<string, LiveElement<OfferedModel>>();
  show(firstModels);
  return { element, show };

  function show(models: OfferedModel[]): void {
    element.hidden = models.length === 0;
    for (const model of models) {
      const item = items.get(model.name);
      if (item) item.show(model);
      else addItem(model);
    }
  }

  function addItem(model: OfferedModel): void {
    const runOwnAction = (action: ModelAction) => runAction(model.name, action);
    const item = createLiveElement(model, (shown) =>
      createOffer(engineLabel, shown, biggestCardMb, runOwnAction),
    );
    items.set(model.name, item);
    list.append(item.element);
  }
}

function createOffer(
  engineLabel: string,
  model: OfferedModel,
  biggestCardMb: number,
  runAction: (action: ModelAction) => Promise<string | null>,
): LiveContent<OfferedModel> {
  const { label, maker, state, strength, step, canBeRemoved, totalBytes } = model;
  const { problem, meter, amount, showProgress, createActionButton, createQuestion } =
    createDownloadParts(label, model.problem, runAction);
  showProgress(model);
  const size = formatSize(totalBytes);
  const { buttons, details } = choose();
  const element = createElement(
    'li',
    { data: { state } },
    createElement(
      'div',
      { className: 'model-offer-text' },
      createElement(
        'p',
        { className: 'connection-name' },
        createElement('strong', { textContent: label }),
        state !== 'notInstalled' &&
          createElement('span', { className: 'connection-state', textContent: STATE_LABELS[state] }),
      ),
      createElement('p', { textContent: strength }),
      createElement(
        'p',
        { className: 'quiet' },
        `From ${maker}, ${size}. Licence: `,
        createWebLink(model.licenceUrl, model.licence),
        '. ',
        createWebLink(model.pageUrl, 'Official page'),
      ),
      createElement('p', {
        className: 'model-fit',
        data: { fit: model.fit },
        textContent: describeFit(model, biggestCardMb),
      }),
      ...details,
    ),
    createElement('div', { className: 'connection-buttons' }, ...buttons),
  );
  return { element, showProgress };

  function choose(): { buttons: HTMLButtonElement[]; details: HTMLElement[] } {
    switch (state) {
      case 'notInstalled': {
        const question = createQuestion('Download', `Download ${size}`, 'install', [
          createElement('p', { textContent: describeDownload(engineLabel, model) }),
          createElement('p', {
            className: 'quiet',
            textContent: 'By downloading, you accept its licence.',
          }),
        ]);
        return { buttons: [question.opener], details: [problem, question.element] };
      }
      case 'installing':
        return {
          buttons: [createActionButton('Stop', 'pause')],
          details: [
            createElement('p', { role: 'status', textContent: `${step}.` }),
            meter,
            amount,
            problem,
          ],
        };
      case 'paused':
      case 'installed': {
        const question = createQuestion('Delete', `Delete ${size}`, 'remove', [
          createElement('p', { textContent: `This deletes ${label} from this computer.` }),
        ]);
        const removeButtons = canBeRemoved ? [question.opener] : [];
        return state === 'installed'
          ? { buttons: removeButtons, details: [problem, question.element] }
          : {
              buttons: [createActionButton('Continue', 'install'), ...removeButtons],
              details: [meter, amount, problem, question.element],
            };
      }
    }
  }
}

function describeDownload(
  engineLabel: string,
  { fileName, totalBytes, from }: OfferedModel,
): string {
  return `${engineLabel} gets ${fileName}, ${formatSize(totalBytes)} from ${from}, and it is checked before use.`;
}

function describeFit({ fit, neededCardMb }: OfferedModel, biggestCardMb: number): string {
  const needed = `${Math.ceil(neededCardMb / 1024)} GB`;
  switch (fit) {
    case 'fits':
      return `Fits your graphics card. It needs about ${needed}.`;
    case 'tooBig':
      return `Too big for your graphics card. It needs about ${needed}, and yours has ${Math.round(biggestCardMb / 1024)} GB. A part then stays in normal memory, so its answers are slow.`;
    case 'unknown':
      return `It needs about ${needed} of graphics memory. Mica can't see how much you have.`;
  }
}
