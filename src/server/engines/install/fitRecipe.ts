import type { Computer } from '../detection/computer.ts';
import type { InstallRecipe, RecipeCommand } from '../engine.ts';
import { findPlace } from './downloadFile.ts';

const MODEL_FILE_MARK = '{modelFile}';
const MODEL_NAME_MARK = '{modelName}';

export type LocalModel = { name: string; place: string };

export function leaveOutBigModels(recipe: InstallRecipe, computer: Computer): InstallRecipe {
  const cardMb = findBiggestCardMb(computer);
  return {
    ...recipe,
    files: recipe.files.filter(({ model }) => !model || model.minCardMb <= cardMb),
  };
}

export function findBiggestCardMb({ nvidiaCards }: Computer): number {
  return Math.max(0, ...nvidiaCards.map(({ memoryMb }) => memoryMb));
}

export function chooseStandardModel(
  { files }: InstallRecipe,
  { nvidiaCards }: Computer,
): LocalModel | null {
  const freeCardMb = Math.max(0, ...nvidiaCards.map(({ freeMemoryMb }) => freeMemoryMb));
  const file = files.findLast(({ model }) => model && model.minFreeCardMb <= freeCardMb);
  return file?.model ? { name: file.model.name, place: findPlace(file) } : null;
}

export function fillModel(command: RecipeCommand, model: LocalModel | null): RecipeCommand {
  if (!model) return command;
  return {
    ...command,
    arguments: command.arguments.map((value) =>
      value.replace(MODEL_FILE_MARK, model.place).replace(MODEL_NAME_MARK, model.name),
    ),
  };
}
