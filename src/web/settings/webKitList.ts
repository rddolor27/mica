import type { WebKitState } from '../../shared/webKit.ts';
import { createElement, createWebLink } from '../dom.ts';
import { type ConnectionState, createConnectionRow } from './connectionRow.ts';
import { createDownloadParts, formatSize } from './downloadParts.ts';
import { createLiveElement, type LiveContent } from './liveElement.ts';
import { fetchWebKit, installWebKit } from './settingsRequests.ts';

const REFRESH_DELAY_MS = 1000;
const OFFICIAL_PAGE = 'https://github.com/NVIDIA/NOCA';

const STATES: Record<WebKitState['state'], ConnectionState> = {
  ready: { look: 'ready', label: 'Ready' },
  installing: { look: 'waiting', label: 'Downloading' },
  missing: { look: 'off', label: 'Not on this computer' },
  notForThisComputer: { look: 'off', label: "Can't run here" },
};

export function createWebKitList(firstKit: WebKitState): HTMLElement {
  let kit = firstKit;
  let isWatching = false;
  const row = createLiveElement(kit, (shown) => createWebKitRow(shown, install));
  const list = createElement('ul', { className: 'connection-list' }, row.element);
  void watchDownload();
  return list;

  async function install(): Promise<string | null> {
    const reply = await installWebKit();
    await refresh();
    void watchDownload();
    return reply.ok ? null : reply.message;
  }

  async function watchDownload(): Promise<void> {
    if (isWatching) return;
    isWatching = true;
    while (kit.state === 'installing') {
      await new Promise((resolve) => setTimeout(resolve, REFRESH_DELAY_MS));
      if (!list.closest('dialog')?.open) break;
      await refresh();
    }
    isWatching = false;
  }

  async function refresh(): Promise<void> {
    const reply = await fetchWebKit();
    if (!reply.ok) return;
    kit = reply.value;
    row.show(kit);
  }
}

function createWebKitRow(
  kit: WebKitState,
  install: () => Promise<string | null>,
): LiveContent<WebKitState> {
  const { state, what, step, totalBytes } = kit;
  const { problem, meter, amount, showProgress, createActionButton } = createDownloadParts(
    'NOCA',
    kit.problem,
    install,
  );
  if (totalBytes > 0) showProgress(kit);
  const buttonText = kit.problem === '' ? `Download ${formatSize(totalBytes)}` : 'Try again';
  const isInstalling = state === 'installing';
  const element = createConnectionRow(
    {
      id: 'noca',
      label: 'NOCA',
      logoAddress: null,
      canBeChecked: false,
      buttons: state === 'missing' ? [createActionButton(buttonText, 'install')] : [],
    },
    STATES[state],
    createElement('p', {
      textContent: 'Opens pages, clicks and types in a browser. It is new, and NVIDIA calls it an experiment.',
    }),
    createElement('p', { className: 'quiet' }, `${what}. `, createWebLink(OFFICIAL_PAGE, 'Official page')),
    ...(isInstalling
      ? [createElement('p', { role: 'status', textContent: `${step}.` }), meter, amount]
      : []),
    problem,
  );
  return { element, showProgress: (shown) => isInstalling && showProgress(shown) };
}
