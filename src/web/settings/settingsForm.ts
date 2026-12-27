import type { Settings, SettingsInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import type { Reply } from '../requests.ts';
import { createAppList } from './appList.ts';
import { createColourChoice } from './colourChoice.ts';
import { createComputerFacts, createEngineList } from './engineList.ts';
import { createHarnessList } from './harnessList.ts';
import { createLimitField } from './limitField.ts';
import { createModelPicker } from './modelPicker.ts';
import { createOwnAgentList } from './ownAgentList.ts';
import { createProviderList } from './providerList.ts';
import { saveSettings } from './settingsRequests.ts';
import { createSkillList } from './skillList.ts';
import { createSwitchRow } from './switchRow.ts';
import { createWebKitList } from './webKitList.ts';

const MODELS_TEXT =
  'The team uses a new model from its next task. A task that has already started keeps its model.';
const PRICE_TEXT =
  '"In" is the text the model reads. "Out" is the text it writes. A million tokens is about 750,000 words.';
const LIMITS_TEXT = 'The team stops before it goes over a limit. A new limit works right away.';
const ENGINES_TEXT =
  'An engine is a program that runs a model on this computer, for free. One is enough, and Mica Engine is the easiest. Press Install and Mica downloads it for you. Then choose its model under Team. Mica starts an engine when an agent needs it, and stops it after a few minutes without work.';
const HARNESSES_TEXT =
  'Mica can also work through another harness on this computer, with the account that you are signed in to there. You need no API key. The work counts for the limits of your plan there, and not for the spending limits here.';
const CONNECTIONS_TEXT =
  'A check sends one very short message to the cheapest model. With a cloud model it may cost a tiny amount. That amount is not in your spending totals.';
const WEB_TEXT =
  'One agent can use websites for you, in a browser window of its own. In Session, choose "On the web". The first time, Windows can ask if this program may use your network. Press Cancel there: Mica needs it only on this computer.';

const AGENTS_TEXT =
  'Give an agent a role, and the orchestrator gives it the tasks that fit. Each task ends in a document, and QA checks it. In a team, the agents report to a lead, who makes one document out of theirs.';

const SKILLS_TEXT =
  'A skill says once how a kind of work is done. Type / in a chat or a session to start one. In a session and in the team, an agent also opens a skill by itself when it fits. A skill never gives permission: agents still ask you.';

const APPS_TEXT =
  'Connect other apps, such as your calendar, your notes or a database. Agents can then use them in Chat and in Session. An agent asks you first, and you see exactly what it sends. In the team, agents use only the tools that you set to "Don\'t ask".';

const COLOUR_TEXT =
  'The logo, the buttons, the background and the office use this colour. Red always means that something had a problem. The icon of the program in Windows stays ice blue.';

const OFFICE_TEXT =
  'The office is a map where you can watch your team. Every project is a building, and every idea is a floor.';

export type SectionId =
  | 'engines'
  | 'harnesses'
  | 'cloud'
  | 'web'
  | 'team'
  | 'agents'
  | 'skills'
  | 'apps'
  | 'limits'
  | 'colour'
  | 'office';

export type SettingsForm = { element: HTMLElement; canClose(): boolean };

export function createSettingsForm(
  info: SettingsInfo,
  projectNames: string[],
  firstSectionId: SectionId,
  appFolder: string | null,
  closeButton: HTMLButtonElement,
  updatePage: () => Promise<Reply<SettingsInfo>>,
): SettingsForm {
  const listedIds = [...info.engines, ...info.harnesses].map(({ id }) => id);
  const otherProviders = info.providers.filter(({ id }) => !listedIds.includes(id));
  const pickers = info.roles.map((role) => ({
    roleId: role.id,
    ...createModelPicker(role, info.providers),
  }));
  const ownAgents = createOwnAgentList(info, projectNames, showNotice);
  const skills = createSkillList(info, updatePage, showNotice);
  const goalLimit = createLimitField('goal-limit', 'For one idea', info.limits.perGoalUsd);
  const dayLimit = createLimitField('day-limit', 'For one day, all ideas', info.limits.perDayUsd);
  const colourChoice = createColourChoice(info.mainColour);
  const officeSwitch = createSwitchRow(
    'Show the office',
    'Your team works the same without it.',
    info.showsOffice,
  );
  const fileProblem = info.fileProblem === null ? null : createFileProblem(info.fileProblem);
  const result = createElement('p', { className: 'save-result', role: 'status' });
  const saveButton = createElement('button', {
    type: 'submit',
    className: 'button button-main',
    textContent: 'Save',
  });
  let savedText = JSON.stringify(readSettings());
  let hasWarned = false;
  const sections = [
    createSection(
      'engines',
      'Engines',
      ENGINES_TEXT,
      createComputerFacts(info.computer),
      createEngineList(info.engines, info.computer, showNewModels),
    ),
    createSection('harnesses', 'Harnesses', HARNESSES_TEXT, createHarnessList(info.harnesses)),
    createSection('cloud', 'Cloud models', CONNECTIONS_TEXT, createProviderList(otherProviders)),
    createSection('web', 'Web', WEB_TEXT, createWebKitList(info.webKit)),
    createSection(
      'team',
      'Team',
      MODELS_TEXT,
      ...pickers.map(({ element }) => element),
      createHint(PRICE_TEXT),
    ),
    createSection('agents', 'Your agents', AGENTS_TEXT, ownAgents.element),
    createSection('skills', 'Skills', SKILLS_TEXT, skills.element),
    createSection('apps', 'Apps', APPS_TEXT, createAppList(info.apps, appFolder)),
    createSection(
      'limits',
      'Spending limits',
      LIMITS_TEXT,
      createElement('div', { className: 'limits' }, goalLimit.element, dayLimit.element),
    ),
    createSection('colour', 'Colour', COLOUR_TEXT, colourChoice.element),
    createSection('office', 'Office', OFFICE_TEXT, officeSwitch.element),
  ];
  const content = createElement(
    'div',
    { className: 'settings-content' },
    fileProblem,
    ...sections.map(({ element }) => element),
  );
  const form = createElement(
    'form',
    { noValidate: true },
    createElement(
      'nav',
      { className: 'settings-tabs', ariaLabel: 'Settings' },
      createElement('h2', { textContent: 'Settings' }),
      ...sections.map(({ tab }) => tab),
    ),
    content,
    createElement('div', { className: 'settings-actions' }, result, closeButton, saveButton),
  );
  for (const section of sections) {
    section.tab.addEventListener('click', () => showSection(section.element));
  }
  showSection(sections.find(({ id }) => id === firstSectionId)?.element);
  form.addEventListener('input', () => {
    hasWarned = false;
    showResult('none', '');
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saveButton.ariaDisabled === 'true') return;
    const fields = [...pickers, ownAgents, skills, goalLimit, dayLimit];
    const [firstWrongField] = fields.filter((field) => !field.check());
    if (firstWrongField) {
      showSection(firstWrongField.element.closest('section'));
      firstWrongField.focus();
      return showResult('problem', 'Not saved. Correct what is marked in red.');
    }
    saveButton.ariaDisabled = 'true';
    const settings = readSettings();
    const skillReply = await skills.save();
    const reply = skillReply.ok ? await saveSettings(settings) : skillReply;
    saveButton.ariaDisabled = 'false';
    if (!reply.ok) return showResult('problem', `Not saved. ${reply.message}`);
    savedText = JSON.stringify(settings);
    fileProblem?.remove();
    showResult('saved', 'Saved.');
    await updatePage();
  });
  return {
    element: form,
    canClose() {
      const hasChanged = skills.hasChanged() || JSON.stringify(readSettings()) !== savedText;
      if (hasWarned || !hasChanged) return true;
      hasWarned = true;
      showResult('problem', 'Your changes are not saved. Press Save, or Close again to drop them.');
      return false;
    },
  };

  function showSection(shown: HTMLElement | null | undefined): void {
    for (const { element, tab } of sections) {
      element.hidden = element !== shown;
      tab.ariaCurrent = String(element === shown);
    }
    content.scrollTop = 0;
  }

  function readSettings(): Settings {
    return {
      roleModels: Object.fromEntries(pickers.map((picker) => [picker.roleId, picker.readModelId()])),
      ownAgents: ownAgents.readAgents(),
      limits: { perGoalUsd: goalLimit.readAmountUsd(), perDayUsd: dayLimit.readAmountUsd() },
      mainColour: colourChoice.readColourId(),
      showsOffice: officeSwitch.input.checked,
    };
  }

  async function showNewModels(): Promise<void> {
    const reply = await updatePage();
    if (!reply.ok) return;
    for (const picker of [...pickers, ownAgents]) picker.showProviders(reply.value.providers);
  }

  function showNotice(text: string): void {
    hasWarned = false;
    showResult('none', text);
  }

  function showResult(outcome: 'none' | 'saved' | 'problem', text: string): void {
    result.dataset.outcome = outcome;
    result.textContent = text;
  }
}

type SettingsSection = { id: SectionId; tab: HTMLButtonElement; element: HTMLElement };

function createSection(
  id: SectionId,
  title: string,
  hint: string,
  ...content: HTMLElement[]
): SettingsSection {
  return {
    id,
    tab: createElement('button', {
      type: 'button',
      className: 'settings-tab',
      data: { section: id },
      textContent: title,
    }),
    element: createElement(
      'section',
      { ariaLabel: title },
      createElement('h3', { textContent: title }),
      createHint(hint),
      ...content,
    ),
  };
}

function createHint(text: string): HTMLElement {
  return createElement('p', { className: 'quiet', textContent: text });
}

function createFileProblem(problem: string): HTMLElement {
  return createElement('p', {
    className: 'file-problem',
    textContent: `${problem} The app uses its standard settings now. If you save here, a new file replaces the broken one.`,
  });
}
