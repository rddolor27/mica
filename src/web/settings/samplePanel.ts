import {
  SAMPLE_AT_WORK_TEXT,
  type SampleAction,
  type SampleState,
} from '../../shared/sampleCompany.ts';
import { createElement } from '../dom.ts';
import { createDownloadParts } from './downloadParts.ts';
import { fetchSample } from './settingsRequests.ts';

const REFRESH_DELAY_MS = 1000;
const LOAD_TEXT =
  'It is ready after about 20 seconds, and you can watch your team while it works. Mica answers and approves for you at first. Then each idea waits at its own step, and you go on from there. The sample also adds agents to "Your agents" and turns on the office.';
const LOADED_TEXT =
  'The sample is here. Its ideas are under Harness, and its chats are under Chat. They never use a paid model. An idea of your own is a normal idea, also when it is in a sample project: it uses the models of your team.';
const REMOVE_TEXT =
  'This deletes the ideas and chats of the sample, with everything you added to them. Its teams go too. A team stays when you changed it, or when its project has an idea of your own. The office stays on. You can load the sample again later.';

type RunSampleAction = (action: SampleAction) => Promise<string | null>;

export function createSamplePanel(
  firstState: SampleState,
  runAction: RunSampleAction,
): HTMLElement {
  const panel = createElement(
    'div',
    { className: 'sample-panel' },
    ...createSampleContent(firstState, runAction),
  );
  if (firstState === 'atWork') void showResultOfWork();
  return panel;

  async function showResultOfWork(): Promise<void> {
    let state: SampleState = 'atWork';
    while (state === 'atWork') {
      await new Promise((resolve) => setTimeout(resolve, REFRESH_DELAY_MS));
      if (!panel.closest('dialog')?.open) return;
      const reply = await fetchSample();
      if (reply.ok) state = reply.value.state;
    }
    panel.replaceChildren(...createSampleContent(state, runAction));
  }
}

function createSampleContent(state: SampleState, runAction: RunSampleAction): HTMLElement[] {
  const parts = createDownloadParts('Sample', '', runAction);
  switch (state) {
    case 'none':
      return [
        createText(LOAD_TEXT),
        parts.createActionButton('Load the sample', 'load'),
        parts.problem,
      ];
    case 'atWork':
      return [createText(SAMPLE_AT_WORK_TEXT)];
    case 'loaded': {
      const removal = parts.createQuestion('Remove the sample', 'Remove', 'remove', [
        createText(REMOVE_TEXT),
      ]);
      return [createText(LOADED_TEXT), removal.opener, removal.element, parts.problem];
    }
  }
}

function createText(textContent: string): HTMLElement {
  return createElement('p', { textContent });
}
