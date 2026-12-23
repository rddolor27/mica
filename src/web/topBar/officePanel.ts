import { findElement } from '../dom.ts';

const STORAGE_KEY = 'mica.officePanel';

export function prepareOfficePanel(): void {
  let isOpen = localStorage.getItem(STORAGE_KEY) !== 'hidden';
  showPanel(isOpen);
  findElement('toggle-office').addEventListener('click', () => {
    isOpen = !isOpen;
    localStorage.setItem(STORAGE_KEY, isOpen ? 'open' : 'hidden');
    keepPlaceInTalk(() => showPanel(isOpen));
    if (isOpen) findElement('office').scrollIntoView({ block: 'nearest' });
  });
}

export function showIdeasThatNeedOwner(count: number): void {
  findElement('ideas-that-need-owner').textContent = describeIdeasThatNeedOwner(count);
}

function describeIdeasThatNeedOwner(count: number): string {
  if (count === 0) return '';
  return count === 1 ? '1 idea needs you' : `${count} ideas need you`;
}

function showPanel(isOpen: boolean): void {
  findElement('office').hidden = !isOpen;
  findElement('toggle-office').ariaExpanded = String(isOpen);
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
