import { findElement } from '../dom.ts';

type WindowProgram = { invoke<T>(command: string, target: { label: string }): Promise<T> };

export function prepareWindowControls(): void {
  const { __TAURI_INTERNALS__: program } = window as { __TAURI_INTERNALS__?: WindowProgram };
  if (!program) return;
  const askProgram = <T>(command = '') =>
    program.invoke<T>(`plugin:window|${command}`, { label: 'main' });
  const controls = findElement('window-controls');
  controls.hidden = false;
  for (const button of controls.querySelectorAll('button')) {
    button.addEventListener('click', () => askProgram(button.dataset.command));
  }
  window.addEventListener('resize', showWindowSize);
  void showWindowSize();

  async function showWindowSize(): Promise<void> {
    controls.dataset.size = (await askProgram<boolean>('is_maximized')) ? 'maximized' : 'normal';
  }
}
