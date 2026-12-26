import { MessageReader } from './messageReader.ts';
import { askMica } from './micaConnection.ts';
import { AnswerPrinter, removeControlCodes, WaitingLine } from './screen.ts';
import { APP_HELP, runAppCommand } from './terminalApps.ts';
import { TerminalChat, type PermissionAnswer } from './terminalChat.ts';
import { describeModels, findModel, readModels } from './terminalModels.ts';

const HELP = `Mica in the terminal. Mica must be open.

  mica models                    Show the models you can use
  mica start <model>             Load a model on this computer
  mica stop <model>              Stop it and give the memory back
  mica chat <model>              Chat with a model
  mica ask <model> "question"    Get one answer
  mica mcp                       Show the apps that agents can use

For <model>, type a name from "mica models", or a part of it, like granite.

${APP_HELP}`;

const NOBODY_ANSWERS: PermissionAnswer = {
  allowed: false,
  comment: 'The owner is not here to say yes. Answer without this tool.',
  coversAppTool: false,
};

type Problem = string | null;

const COMMANDS = new Map<string, (modelName: string, words: string[]) => Promise<Problem>>([
  ['models', showModels],
  ['start', startModel],
  ['stop', stopModel],
  ['chat', chatWithModel],
  ['ask', askModel],
]);

const [commandName = 'help', ...givenWords] = process.argv.slice(2);
const [modelName = '', ...words] = givenWords;
const problem = await runCommand();
if (problem !== null) {
  console.error(removeControlCodes(problem));
  process.exitCode = 1;
}

async function runCommand(): Promise<Problem> {
  if (commandName === 'mcp') return runAppCommand(givenWords);
  const command = COMMANDS.get(commandName);
  if (!command) {
    const isHelpWanted = /^(-h|(--)?help)$/.test(commandName);
    if (!isHelpWanted) return `Mica has no command "${commandName}".\n\n${HELP}`;
    console.log(HELP);
    return null;
  }
  if (modelName === '' && commandName !== 'models') {
    return `Which model? Type: mica ${commandName} <model>\n"mica models" shows them all.`;
  }
  return command(modelName, words);
}

async function showModels(): Promise<Problem> {
  const models = await readModels();
  if (!models.ok) return models.message;
  console.log(describeModels(models.value));
  return null;
}

async function startModel(typedName: string): Promise<Problem> {
  const model = await findModel(typedName);
  if (!model.ok) return model.message;
  const { id, label } = model.value;
  const waitingLine = new WaitingLine();
  waitingLine.show(`Loading ${label}`);
  const reply = await askMica('/api/model-start', { modelId: id });
  waitingLine.clear();
  if (!reply.ok) return reply.message;
  console.log(`${label} is loaded. It stops by itself after a few minutes without work.`);
  return null;
}

async function stopModel(typedName: string): Promise<Problem> {
  const model = await findModel(typedName);
  if (!model.ok) return model.message;
  const { id, label } = model.value;
  const reply = await askMica('/api/model-stop', { modelId: id });
  if (!reply.ok) return reply.message;
  console.log(`${label} is stopped. Its memory is free again.`);
  return null;
}

async function askModel(typedName: string, questionWords: string[]): Promise<Problem> {
  const question = questionWords.join(' ').trim();
  if (question === '') return `What do you want to ask? Type: mica ask ${typedName} "question"`;
  const model = await findModel(typedName);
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

async function chatWithModel(typedName: string): Promise<Problem> {
  const model = await findModel(typedName);
  if (!model.ok) return model.message;
  const chat = new TerminalChat(model.value.id);
  let isAnswering = false;
  const reader = new MessageReader(() => {
    if (isAnswering) void chat.stopAnswer();
    else reader.close();
  });
  console.log(`${model.value.label}. Ctrl+C stops an answer. Press it again to leave.\n`);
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
