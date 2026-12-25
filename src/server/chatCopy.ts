import type { ChatMessage, SourceChat } from '../shared/events.ts';
import type { ConversationItem, GoalView } from '../shared/goalView.ts';

const MAX_ANSWER_CHARACTERS = 40_000;
const LEFT_OUT_ANSWER = '(This older answer is left out, because the chat is long.)';

export function copyChat({ id, title, conversation }: GoalView): SourceChat {
  const messages = conversation.flatMap((item) => readChatMessage(item) ?? []);
  return { chatId: id, title, messages: leaveOutOldAnswers(messages) };
}

function readChatMessage(item: ConversationItem): ChatMessage | null {
  switch (item.kind) {
    case 'ownerText':
      return { writer: 'owner', text: item.text };
    case 'ownerTold':
    case 'answerCutOff':
      return { writer: 'model', text: item.text };
    default:
      return null;
  }
}

function leaveOutOldAnswers(messages: ChatMessage[]): ChatMessage[] {
  let characterCount = 0;
  const newestFirst = messages.toReversed().map((message) => {
    if (message.writer === 'owner') return message;
    characterCount += message.text.length;
    return characterCount > MAX_ANSWER_CHARACTERS ? { ...message, text: LEFT_OUT_ANSWER } : message;
  });
  return newestFirst.toReversed();
}
