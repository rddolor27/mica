import { isChat } from '../shared/goalView.ts';
import { findElement } from './dom.ts';
import type { OpenPlace } from './sections.ts';

const SAMPLE_IDEA_TEXT =
  'This is a sample. Its texts were written beforehand, and no AI model works on it. At first, Mica answers and approves for you.';
const SAMPLE_CHAT_TEXT =
  'This is a sample chat. Its answer was written beforehand, and no AI model was used. To ask your own question, start a new chat.';
const FAKE_MODEL_TEXT =
  'A fake model is on the team. It only repeats you. Choose a real one in Settings.';

export function showModelNotice(openPlace: OpenPlace, usesFakeModel: boolean): void {
  const text = chooseNotice(openPlace, usesFakeModel);
  findElement('model-notice').hidden = text === '';
  findElement('model-notice-text').textContent = text;
}

function chooseNotice({ goal, workSection }: OpenPlace, usesFakeModel: boolean): string {
  if (goal?.isSample) return isChat(goal) ? SAMPLE_CHAT_TEXT : SAMPLE_IDEA_TEXT;
  return usesFakeModel && workSection === 'harness' ? FAKE_MODEL_TEXT : '';
}
