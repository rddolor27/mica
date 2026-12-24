import type { Computer } from '../detection/computer.ts';
import type { InstallRecipe, RecipeCommand, RecipeFile } from '../engine.ts';
import { findPlace } from './downloadFile.ts';

const MODEL_FILE_MARK = '{modelFile}';
const MODEL_NAME_MARK = '{modelName}';

export function fitRecipe(recipe: InstallRecipe, { nvidiaCards }: Computer): InstallRecipe {
  const cardMb = Math.max(0, ...nvidiaCards.map(({ memoryMb }) => memoryMb));
  const freeCardMb = Math.max(0, ...nvidiaCards.map(({ freeMemoryMb }) => freeMemoryMb));
  const files = recipe.files.filter(({ model }) => !model || model.minCardMb <= cardMb);
  const biggestFit = files.findLast(({ model }) => model && model.minFreeCardMb <= freeCardMb);
  return {
    ...recipe,
    files,
    start: recipe.start && biggestFit ? fillModel(recipe.start, biggestFit) : recipe.start,
  };
}

function fillModel(command: RecipeCommand, file: RecipeFile): RecipeCommand {
  return {
    ...command,
    arguments: command.arguments.map((value) =>
      value
        .replace(MODEL_FILE_MARK, findPlace(file))
        .replace(MODEL_NAME_MARK, file.model?.name ?? ''),
    ),
  };
}
