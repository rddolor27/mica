import type { ConnectionCheck } from '../../shared/settings.ts';
import { createElement, createWebLink } from '../dom.ts';
import type { Reply } from '../requests.ts';
import { describeCheckCost } from './modelText.ts';
import { requestConnectionCheck } from './settingsRequests.ts';

export type CheckParts = { button: HTMLButtonElement; result: HTMLElement };

type Connection = {
  id: string;
  label: string;
  logoAddress: string | null;
  canBeChecked: boolean;
  buttons?: HTMLButtonElement[];
  check?: CheckParts;
};

export type ConnectionState = { look: 'ready' | 'waiting' | 'off'; label: string };

export function createConnectionRow(
  connection: Connection,
  state: ConnectionState,
  ...details: HTMLElement[]
): HTMLLIElement {
  const { label, logoAddress, canBeChecked, buttons = [] } = connection;
  const { button, result } = connection.check ?? createCheckParts(connection);
  return createElement(
    'li',
    { className: 'connection', data: { look: state.look } },
    logoAddress
      ? createElement('img', { className: 'connection-logo', src: logoAddress, alt: '' })
      : createElement('span', {
          className: 'connection-tile',
          ariaHidden: 'true',
          textContent: label.slice(0, 1).toUpperCase(),
        }),
    createElement(
      'div',
      { className: 'connection-text' },
      createElement(
        'p',
        { className: 'connection-name' },
        createElement('strong', { textContent: label }),
        createElement('span', { className: 'connection-state', textContent: state.label }),
      ),
      ...details,
      result,
    ),
    createElement(
      'div',
      { className: 'connection-buttons' },
      ...buttons,
      canBeChecked && button,
    ),
  );
}

export function createSteps(
  question: string,
  { label, steps, websiteUrl }: { label: string; steps: string; websiteUrl: string },
): HTMLElement {
  return createElement(
    'details',
    { className: 'start-steps' },
    createElement('summary', { textContent: question, ariaLabel: `${question}: ${label}` }),
    createElement(
      'p',
      { className: 'quiet' },
      `${steps} `,
      createWebLink(websiteUrl, `Official page of ${label}`),
    ),
  );
}

export function createCheckParts({ id, label }: Pick<Connection, 'id' | 'label'>): CheckParts {
  const result = createElement('p', { className: 'check-result', role: 'status' });
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Check',
    ariaLabel: `Check connection: ${label}`,
  });
  button.addEventListener('click', async () => {
    if (button.ariaDisabled === 'true') return;
    button.ariaDisabled = 'true';
    result.dataset.outcome = 'waiting';
    result.textContent = 'Checking...';
    const reply = await requestConnectionCheck(id);
    result.dataset.outcome = reply.ok && reply.value.works ? 'works' : 'fails';
    result.textContent = describeCheck(reply);
    button.ariaDisabled = 'false';
  });
  return { button, result };
}

function describeCheck(reply: Reply<ConnectionCheck>): string {
  if (!reply.ok) return reply.message;
  if (!reply.value.works) return `Does not work. ${reply.value.message}`;
  const { modelLabel, durationMs, costUsd, usesPlan } = reply.value;
  const seconds = (durationMs / 1000).toFixed(1);
  const cost = describeCheckCost(costUsd, usesPlan);
  return `Works. ${modelLabel} answered in ${seconds} seconds. ${cost}`;
}
