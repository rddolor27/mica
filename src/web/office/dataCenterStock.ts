import { findLocalDay, type GoalView } from '../../shared/goalView.ts';
import {
  addUpTokens,
  countAllTokens,
  listTokenRecords,
  type TokenRecord,
} from '../../shared/tokenUsage.ts';

const MOST_SERVERS_OF_A_MODEL = 100;
const SMALLEST_SERVER_TOKENS = 1000;
const SERVER_SIZE_STEPS = [1, 2, 5];

export type ModelStock = {
  modelId: string;
  name: string;
  todayTokens: number;
  allTokens: number;
  costUsd: number;
  share: number;
  serverCount: number;
  todayServerCount: number;
  isBusy: boolean;
};

export type DataCenterStock = {
  isBuilt: boolean;
  todayTokens: number;
  allTokens: number;
  tokensPerServer: number;
  models: ModelStock[];
};

export function readDataCenterStock(
  goals: GoalView[],
  modelLabels: Record<string, string>,
): DataCenterStock {
  const records = listTokenRecords(goals);
  const today = findLocalDay(new Date());
  const busyModelIds = listBusyModelIds(goals);
  const allTokens = countTokens(records);
  const recordsByModel = Map.groupBy(records, ({ modelId }) => modelId);
  const modelIds = [...new Set([...recordsByModel.keys(), ...busyModelIds])];
  const amounts = modelIds.map((modelId) => {
    const modelRecords = recordsByModel.get(modelId) ?? [];
    return {
      modelId,
      name: modelLabels[modelId] ?? modelId,
      todayTokens: countTokens(modelRecords.filter(({ day }) => day === today)),
      allTokens: countTokens(modelRecords),
      costUsd: addUpTokens(modelRecords).costUsd,
      isBusy: busyModelIds.includes(modelId),
    };
  });
  const tokensPerServer = chooseServerSize(Math.max(0, ...amounts.map((model) => model.allTokens)));
  return {
    isBuilt: records.length > 0,
    todayTokens: countTokens(records.filter(({ day }) => day === today)),
    allTokens,
    tokensPerServer,
    models: amounts
      .map((model) => ({
        ...model,
        share: allTokens === 0 ? 0 : model.allTokens / allTokens,
        serverCount: Math.ceil(model.allTokens / tokensPerServer),
        todayServerCount: Math.ceil(model.todayTokens / tokensPerServer),
      }))
      .toSorted((one, other) => other.allTokens - one.allTokens),
  };
}

function listBusyModelIds(goals: GoalView[]): string[] {
  return goals
    .flatMap(({ openRuns }) => openRuns)
    .flatMap(({ modelId, openCall }) => (openCall ? modelId : []));
}

function countTokens(records: TokenRecord[]): number {
  return countAllTokens(addUpTokens(records));
}

function chooseServerSize(mostTokensOfAModel: number): number {
  let tensStep = SMALLEST_SERVER_TOKENS;
  while (tensStep * 10 * MOST_SERVERS_OF_A_MODEL < mostTokensOfAModel) tensStep *= 10;
  const fittingStep = SERVER_SIZE_STEPS.find(
    (step) => tensStep * step * MOST_SERVERS_OF_A_MODEL >= mostTokensOfAModel,
  );
  return tensStep * (fittingStep ?? 10);
}
