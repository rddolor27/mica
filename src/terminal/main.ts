import { MessageReader } from './messageReader.ts';
import { askMica } from './micaConnection.ts';
import { AnswerPrinter, removeControlCodes, WaitingLine } from './screen.ts';
import { APP_HELP, runAppCommand } from './terminalApps.ts';
import { TerminalChat, type PermissionAnswer } from './terminalChat.ts';
import {
  describeModels,
  findModel,
  type TerminalModel,
  type WantedModel,
} from './terminalModels.ts';
import { combineNames, readTypedWords } from './terminalWords.ts';

const HELP = `Mica in the terminal. Mica must be open.

  mica <model>                   Load a model and chat with it
  mica <model> -engine=<engine>  The same, in the engine you choose
  mica models                    Show the models you can use
  mica start <model>             Load a model on this computer
  mica stop <model>              Stop it and give the memory back
  mica chat <model>              Chat with a model
  mica ask <model> "question"    Get one answer
  mica mcp                       Show the apps that agents can use

For <model>, type a name from "mica models", or a part of it, like granite.
-engine also works with start, stop, chat, ask and models. -model=<engine> means the same.

${APP_HELP}`;

const NOBODY_ANSWERS: PermissionAnswer = {
  allowed: false,
  comment: 'The owner is not here to say yes. Answer without this tool.',
  coversAppTool: false,
};

type Problem = string | null;

const COMMANDS = new Map<string, (wanted: WantedModel, words: string[]) => Promise<Problem>>([
  ['models', showModels],
  ['start', startModel],
  ['stop', stopModel],
  ['chat', openChat],
  ['ask', askModel],
]);

const typedWords = process.argv.slice(2);
const problem = await (typedWords[0] === 'mcp'
  ? runAppCommand(typedWords.slice(1))
  : runModelCommand());
if (problem !== null) {
  console.error(removeControlCodes(problem));
  process.exitCode = 1;
}

async function runModelCommand(): Promise<Problem> {
  const reading = readTypedWords(typedWords);
  if (!reading.ok) return reading.message;
  const { words, options } = reading.value;
  const [commandName = ''] = words;
  if (typedWords.length === 0 || /^(-h|(--)?help)$/.test(commandName)) {
    console.log(HELP);
    return null;
  }
  const command = COMMANDS.get(commandName);
  const [typedName = '', ...otherWords] = command ? words.slice(1) : words;
  const wanted = combineNames(typedName, options);
  if (!wanted.ok) return wanted.message;
  if (command) {
    const { modelName, engineName } = wanted.value;
    if (modelName === '' && engineName === null && commandName !== 'models') {
      return `Which model? Type: mica ${commandName} <model>\n"mica models" shows them all.`;
    }
    return command(wanted.value, otherWords);
  }
  if (otherWords.length > 0) return `Mica has no command "${commandName}".\n\n${HELP}`;
  return runModel(wanted.value);
}

async function showModels({ modelName, engineName }: WantedModel): Promise<Problem> {
  const models = await describeModels(engineName ?? (modelName === '' ? null : modelName));
  if (!models.ok) return models.message;
  console.log(models.value);
  return null;
}

async function runModel(wanted: WantedModel): Promise<Problem> {
  const model = await findModel(wanted);
  if (!model.ok) return model.message;
  const problem = model.value.localState === null ? null : await loadModel(model.value);
  return problem ?? chatWithModel(model.value);
}

async function startModel(wanted: WantedModel): Promise<Problem> {
  const model = await findModel(wanted);
  if (!model.ok) return model.message;
  const problem = await loadModel(model.value);
  if (problem !== null) return problem;
  console.log(
    `${model.value.label} is loaded. It stops by itself after a few minutes without work.`,
  );
  return null;
}

async function loadModel({ id, label }: TerminalModel): Promise<Problem> {
  const waitingLine = new WaitingLine();
  waitingLine.show(`Loading ${label}`);
  const reply = await askMica('/api/model-start', { modelId: id });
  waitingLine.clear();
  return reply.ok ? null : reply.message;
}

async function stopModel(wanted: WantedModel): Promise<Problem> {
  const model = await findModel(wanted);
  if (!model.ok) return model.message;
  const { id, label } = model.value;
  const reply = await askMica('/api/model-stop', { modelId: id });
  if (!reply.ok) return reply.message;
  console.log(`${label} is stopped. Its memory is free again.`);
  return null;
}

async function askModel(wanted: WantedModel, questionWords: string[]): Promise<Problem> {
  const question = questionWords.join(' ').trim();
  if (question === '') {
    return `What do you want to ask? Type: mica ask ${wanted.modelName || '<model>'} "question"`;
  }
  const model = await findModel(wanted);
  if (!model.ok) return model.message;
  const chat = new TerminalChat(model.value.id);
  process.once('SIGINT', () => void chat.stopAnswer());
  const waitingLine = new WaitingLine();
  let answer = '';
  const problem = await chat.send(question, {
    showWait: (text) => waitingLine.show(`${model.value.label}: ${text}`),
    showAnswer: (text) => {
      answer = text;
    },
    askPermission: async () => NOBODY_ANSWERS,
  });
  waitingLine.clear();
  if (answer !== '') console.log(removeControlCodes(answer));
  return problem;
}

async function askInTerminal(
  reader: MessageReader,
  question: string,
  canCoverTool: boolean,
): Promise<PermissionAnswer> {
  const coverHelp = canCoverTool ? ' a for yes to this tool in the whole chat,' : '';
  const help = `Type y for yes,${coverHelp} or n for no. After n you can say what to do instead.`;
  console.log(`${removeControlCodes(question)}\n${help}`);
  while (true) {
    const typed = (await reader.readMessage()) ?? 'n';
    const [, letter = '', comment = ''] =
      /^(y|n|a)(?:es|o|ll|lways)?\b[\s,.:]*(.*)$/is.exec(typed) ?? [];
    switch (letter.toLowerCase()) {
      case 'y':
        return { allowed: true, comment: '', coversAppTool: false };
      case 'n':
        return { allowed: false, comment, coversAppTool: false };
      case 'a':
        if (canCoverTool) return { allowed: true, comment: '', coversAppTool: true };
    }
    console.log(help);
  }
}

async function openChat(wanted: WantedModel): Promise<Problem> {
  const model = await findModel(wanted);
  return model.ok ? chatWithModel(model.value) : model.message;
}

async function chatWithModel({ id, label }: TerminalModel): Promise<Problem> {
  const chat = new TerminalChat(id);
  let isAnswering = false;
  const reader = new MessageReader(() => {
    if (isAnswering) void chat.stopAnswer();
    else reader.close();
  });
  console.log(`${label}. Ctrl+C stops an answer. Press it again to leave.\n`);
  for (
    let message = await reader.readMessage();
    message !== null;
    message = await reader.readMessage()
  ) {
    if (message === '') continue;
    const printer = new AnswerPrinter((question, canCoverTool) =>
      askInTerminal(reader, question, canCoverTool),
    );
    isAnswering = true;
    const problem = await chat.send(message, printer);
    isAnswering = false;
    printer.finish();
    console.log(problem === null ? '' : `${removeControlCodes(problem)}\n`);
  }
  return null;
}
