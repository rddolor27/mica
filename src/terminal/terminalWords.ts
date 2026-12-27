import type { Reply } from './micaConnection.ts';
import type { WantedModel } from './terminalModels.ts';

const OPTION = /^--?(engine|model)(?:=(.*))?$/i;
const REST_OF_NAME = /^\.\S+$/;

type NameOptions = { engine?: string; model?: string };

export type TypedWords = { words: string[]; options: NameOptions };

export function readTypedWords(typedWords: string[]): Reply<TypedWords> {
  const words: string[] = [];
  const options: NameOptions = {};
  const waitingWords = joinWordsCutByPowerShell(typedWords);
  while (waitingWords.length > 0) {
    const word = waitingWords.shift() ?? '';
    const [, optionName, valueInWord] = OPTION.exec(word) ?? [];
    if (optionName === undefined) {
      words.push(word);
      continue;
    }
    const value = valueInWord ?? waitingWords.shift() ?? '';
    if (value === '') return { ok: false, message: `Type a name after ${word}` };
    options[optionName.toLowerCase() === 'engine' ? 'engine' : 'model'] = value;
  }
  return { ok: true, value: { words, options } };
}

export function combineNames(typedName: string, { engine, model }: NameOptions): Reply<WantedModel> {
  if (typedName === '') {
    return { ok: true, value: { modelName: model ?? '', engineName: engine ?? null } };
  }
  if (engine !== undefined && model !== undefined) {
    const message = `Type one model and one engine, like this: mica ${model} -engine=${engine}`;
    return { ok: false, message };
  }
  return { ok: true, value: { modelName: typedName, engineName: engine ?? model ?? null } };
}

function joinWordsCutByPowerShell(typedWords: string[]): string[] {
  return typedWords.reduce<string[]>((joined, word) => {
    const lastWord = joined.at(-1) ?? '';
    const isCutOff =
      REST_OF_NAME.test(word) && OPTION.test(lastWord) && lastWord.includes('=');
    return isCutOff ? [...joined.slice(0, -1), lastWord + word] : [...joined, word];
  }, []);
}
