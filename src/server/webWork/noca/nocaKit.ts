import { join } from 'node:path';
import type { WebKitState } from '../../../shared/webKit.ts';
import { readRecipeForThisComputer } from '../../engines/engineCatalogue.ts';
import { EngineInstaller } from '../../engines/install/engineInstaller.ts';
import { FolderBin } from '../../engines/install/folderBin.ts';
import { describeCommand } from '../../engines/install/recipeCommand.ts';
import type { ProgramStart } from '../../programs.ts';

const NOT_FOR_THIS_COMPUTER: WebKitState = {
  state: 'notForThisComputer',
  what: 'NOCA',
  step: '',
  problem: 'NVIDIA makes it only for Windows with an Intel or AMD processor.',
  doneBytes: 0,
  totalBytes: 0,
};

export class NocaKit {
  readonly #recipe = readRecipeForThisComputer(join(import.meta.dirname, 'install.json'));
  readonly #folder: string;
  readonly #installer: EngineInstaller;

  constructor(toolsFolder: string) {
    this.#folder = join(toolsFolder, 'noca');
    this.#installer = new EngineInstaller(new FolderBin(join(toolsFolder, '.deleted')));
  }

  installIfMissing(): void {
    if (this.#recipe && this.readState().state === 'missing') {
      this.#installer.install(this.#recipe, this.#folder);
    }
  }

  readState(): WebKitState {
    if (!this.#recipe) return NOT_FOR_THIS_COMPUTER;
    const progress = this.#installer.readProgress(this.#recipe, this.#folder);
    const { isWorking, isComplete, step, problem, doneBytes } = progress;
    return {
      state: isWorking ? 'installing' : isComplete ? 'ready' : 'missing',
      what: this.#recipe.files.map(({ what }) => what).join(', '),
      step,
      problem,
      doneBytes,
      totalBytes: this.#recipe.files.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0),
    };
  }

  describeStart(): ProgramStart | null {
    return this.#recipe?.start && this.readState().state === 'ready'
      ? describeCommand(this.#recipe.start, this.#folder)
      : null;
  }
}
