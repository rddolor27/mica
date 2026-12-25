import { findElement } from '../dom.ts';

const NEAR_END_PX = 100;

let isFollowing = true;
let lastScrollTop = 0;

export function followTalkEnd(): void {
  for (const scroller of listScrollers()) {
    scroller.addEventListener('scroll', noteScroll, { passive: true });
  }
  const resizing = new ResizeObserver(() => {
    if (isFollowing && !findElement('chat-area').hidden) goToTalkEnd();
  });
  resizing.observe(findElement('conversation'));
  resizing.observe(findElement('chat-area'));
}

export function goToTalkEnd(): void {
  isFollowing = true;
  for (const scroller of listScrollers()) scroller.scrollTop = scroller.scrollHeight;
}

function noteScroll(): void {
  const scrollTop = listScrollers().reduce((total, scroller) => total + scroller.scrollTop, 0);
  if (isNearEnd()) isFollowing = true;
  else if (scrollTop < lastScrollTop) isFollowing = false;
  lastScrollTop = scrollTop;
}

function isNearEnd(): boolean {
  const { top } = findElement('chat-area').getBoundingClientRect();
  const { bottom } = findElement('conversation').getBoundingClientRect();
  return bottom - Math.min(top, window.innerHeight) < NEAR_END_PX;
}

function listScrollers(): HTMLElement[] {
  return [findElement('talk-scroll'), findElement('panes')];
}
