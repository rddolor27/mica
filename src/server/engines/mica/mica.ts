import type { EngineConnection } from '../engine.ts';
import { llamaCpp } from '../llama-cpp/llamaCpp.ts';

export const mica: EngineConnection = {
  ...llamaCpp,
  readModelList(response, address) {
    const reading = llamaCpp.readModelList(response, address);
    return Array.isArray(reading)
      ? reading.map((model) => ({
          ...model,
          name: model.name.split('/')[0] ?? model.name,
          loadedName: model.name,
        }))
      : reading;
  },
};
