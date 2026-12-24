import { homedir } from 'node:os';
import { join } from 'node:path';
import { findSystemProgram, runToEnd } from '../programs.ts';
import { refuse, type Refusal } from './workFolder.ts';

const NO_WINDOW = refuse(
  'The window for choosing a folder did not open. Paste the path of the folder instead.',
);

const SHOW_FOLDER_WINDOW = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.StartPosition = 'CenterScreen'
$owner.FormBorderStyle = 'None'
$owner.ShowInTaskbar = $false
$owner.TopMost = $true
$owner.Opacity = 0
$owner.Show()
$window = New-Object System.Windows.Forms.FolderBrowserDialog
$window.Description = 'Choose the folder that the agent works in.'
$window.SelectedPath = $env:MICA_START_FOLDER
if ($window.ShowDialog($owner) -eq 'OK') { [Console]::Out.Write($window.SelectedPath) }
`;

export class FolderPicker {
  #openWindow = new AbortController();

  async chooseFolder(startFolder: string): Promise<{ ok: true; folder: string | null } | Refusal> {
    this.#openWindow.abort();
    const openWindow = new AbortController();
    this.#openWindow = openWindow;
    try {
      const { exitCode, output, errorOutput } = await runToEnd(
        {
          file: findSystemProgram(join('WindowsPowerShell', 'v1.0', 'powershell.exe')),
          arguments: ['-NoProfile', '-NonInteractive', '-STA', '-Command', SHOW_FOLDER_WINDOW],
          folder: homedir(),
          variables: { MICA_START_FOLDER: startFolder },
        },
        openWindow.signal,
      );
      if (exitCode === 0) return { ok: true, folder: output || null };
      console.error('The folder window failed:', errorOutput);
      return NO_WINDOW;
    } catch (error) {
      if (openWindow.signal.aborted) return { ok: true, folder: null };
      console.error('The folder window failed:', error);
      return NO_WINDOW;
    }
  }
}
