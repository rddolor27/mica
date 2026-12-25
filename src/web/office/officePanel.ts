import { findElement } from '../dom.ts';
import type { WorkSection } from '../sections.ts';

const STORAGE_KEY = 'mica.officePanel';

let isTurnedOn: boolean | undefined;
let isInHarness = true;
let isOpen = localStorage.getItem(STORAGE_KEY) !== 'closed';
let showOpenedOffice = (): void => {};

export function prepareOfficePanel(showOffice: () => void): void {
  showOpenedOffice = showOffice;
  findElement('toggle-office').addEventListener('click', () => rememberPanel(!isOpen));
  findElement('close-office').addEventListener('click', () => {
    rememberPanel(false);
    findElement('toggle-office').focus();
  });
  findElement('resize-office').addEventListener('click', () => showSize(!isLarge()));
  window.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape' && isLarge() && !document.querySelector('dialog[open]')) showSize(false);
  });
}

export function followOfficeSetting(showsOffice: boolean): void {
  const wasTurnedOnNow = isTurnedOn === false && showsOffice;
  if (showsOffice === isTurnedOn) return;
  isTurnedOn = showsOffice;
  findElement('toggle-office').hidden = !showsOffice;
  if (wasTurnedOnNow) rememberPanel(true);
  else showPanel();
}

export function followWorkSection(workSection: WorkSection): void {
  const wasInHarness = isInHarness;
  isInHarness = workSection === 'harness';
  if (isInHarness !== wasInHarness) showPanel();
}

export function isOfficeOpen(): boolean {
  return isTurnedOn === true && isOpen && isInHarness;
}

function rememberPanel(wantsOpen: boolean): void {
  isOpen = wantsOpen;
  localStorage.setItem(STORAGE_KEY, isOpen ? 'open' : 'closed');
  showPanel();
}

function showPanel(): void {
  const isShown = isOfficeOpen();
  if (!isShown) showSize(false);
  keepPlaceInTalk(() => {
    findElement('office').hidden = !isShown;
    findElement('toggle-office').ariaExpanded = String(isShown);
  });
  if (!isShown) return;
  showOpenedOffice();
  findElement('office').scrollIntoView({ block: 'nearest' });
}

function isLarge(): boolean {
  return findElement('office').dataset.size === 'large';
}

function showSize(wantsLarge: boolean): void {
  findElement('office').dataset.size = wantsLarge ? 'large' : 'normal';
  findElement('resize-office').ariaPressed = String(wantsLarge);
}

function keepPlaceInTalk(changeLayout: () => void): void {
  const endOfTalk = findElement('action-area');
  const wasEndInView = Math.floor(endOfTalk.getBoundingClientRect().bottom) <= window.innerHeight;
  const wasStacked = isStacked();
  changeLayout();
  const hasNewScrollArea = wasStacked && !isStacked();
  if (wasEndInView || hasNewScrollArea) endOfTalk.scrollIntoView({ block: 'end' });
}

function isStacked(): boolean {
  return getComputedStyle(document.body).getPropertyValue('--workspace-layout') === 'stack';
}
