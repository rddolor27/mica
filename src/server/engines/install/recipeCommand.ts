import { delimiter, join } from 'node:path';
import type { ProgramStart } from '../../programs.ts';
import type { RecipeCommand } from '../engine.ts';

const FOLDER_MARK = '{folder}';

export function describeCommand(
  { program, arguments: values, variables = [], pathFolders = [] }: RecipeCommand,
  engineFolder: string,
): ProgramStart {
  const fillFolder = (text: string) => text.replaceAll(FOLDER_MARK, engineFolder);
  const searchedFolders = pathFolders.map((folder) => join(engineFolder, folder));
  return {
    file: join(engineFolder, program),
    arguments: values.map(fillFolder),
    folder: engineFolder,
    variables: {
      ...Object.fromEntries(
        variables.map(({ name, value }): [string, string] => [name, fillFolder(value)]),
      ),
      PATH: [...searchedFolders, process.env.PATH].join(delimiter),
    },
  };
}
