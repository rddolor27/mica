import type { Answer, TaskKind } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';

const TASKS: Record<TaskKind, string> = {
  understand:
    'Understand what the owner wants, share your understanding, then write the requirements page.',
  write: 'Write the requirements page. The owner has already answered your questions.',
  fix: 'QA found problems on the page. Fix the ones that are right, and leave everything else as it is.',
  revise: 'The owner wants a change to the page. Make it, and leave everything else as it is. Ask first only if you cannot tell what they want.',
  check: 'Compare the page with what the owner said, and report every problem.',
};

export function buildTaskMessage(goal: GoalView, taskKind: TaskKind, maxTurns: number): string {
  const parts = [
    `Task: ${TASKS[taskKind]}`,
    wrap('owner_words', goal.ownerWords.join('\n\n')),
    goal.answers.length > 0 && wrap('answers', listAnswers(goal.answers)),
    goal.page && wrap('page', JSON.stringify(goal.page, null, 2)),
    taskKind === 'fix' &&
      goal.check &&
      wrap(
        'qa_findings',
        goal.check.findings.map(({ where, problem }) => `${where}: ${problem}`).join('\n'),
      ),
    goal.openCorrection && wrap('correction', goal.openCorrection),
    `You have at most ${maxTurns} turns.`,
  ];
  return parts.filter(Boolean).join('\n\n');
}

export function describeOwnerAnswer(reply: { answers: Answer[]; comment: string }): string {
  const parts = [
    reply.answers.length > 0 && wrap('answers', listAnswers(reply.answers)),
    reply.comment && wrap('owner_words', reply.comment),
    'Finish your task now.',
  ];
  return parts.filter(Boolean).join('\n\n');
}

function listAnswers(answers: Answer[]): string {
  return answers
    .map(({ question, answer }) => `Q: ${question}\nA: ${answer || '(no answer)'}`)
    .join('\n');
}

function wrap(tag: string, content: string): string {
  return `<${tag}>\n${content}\n</${tag}>`;
}
