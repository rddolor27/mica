import { followAnswer } from '../../liveLines.ts';
import type { ModelFailure, ModelProvider } from '../../model.ts';
import type { Harness, HarnessFacts } from '../harness.ts';
import type { HarnessDetector } from '../harnessDetector.ts';
import type { PlanLimitBook } from '../planLimitBook.ts';
import { failAsNotSetUp } from './harnessFailures.ts';
import type { ProgramResult } from '../../programs.ts';
import { type ProgramRequest, runProgram } from './runProgram.ts';
import { readToldText } from './turnText.ts';

function waitForStop(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

export function createHarnessProvider(
  harness: Harness,
  detector: HarnessDetector,
  planLimitBook: PlanLimitBook,
): ModelProvider {
  const { id, label, webSearch } = harness;
  return {
    id,
    label,
    isFake: false,
    findSetupProblem: () => detector.findSetupProblem(id),
    requestReply: (request) =>
      runHarness(
        {
          ...harness.describeTurn(request),
          followLine: followAnswer(
            request,
            harness.readAnswerPiece,
            request.tools.length > 0 ? readToldText : undefined,
          ),
        },
        request.signal,
        harness.readReply,
      ),
    ...(webSearch && {
      searchWeb: (request) =>
        runHarness(webSearch.describeSearch(request), request.signal, webSearch.readReply),
    }),
  };

  async function runHarness<Reply extends { ok: true }>(
    request: ProgramRequest,
    signal: AbortSignal,
    readReply: (result: ProgramResult, facts: HarnessFacts) => Reply | ModelFailure,
  ): Promise<Reply | ModelFailure> {
    const program = await Promise.race([detector.findReadyProgram(harness), waitForStop(signal)]);
    if (!program) return failAsNotSetUp(`${label}: ${detector.findSetupProblem(id)}`);
    const reply = await runProgram(program, { ...request, signal }).then(
      (result) => {
        planLimitBook.noteAnswer(harness, result);
        return readReply(result, harness);
      },
      describeFailedStart,
    );
    if (!reply.ok && reply.kind === 'notSetUp') detector.forgetReading(id);
    return reply;

    function describeFailedStart(error: unknown): ModelFailure {
      if (signal.aborted) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      return failAsNotSetUp(`${label} could not be started. ${reason}`);
    }
  }
}
