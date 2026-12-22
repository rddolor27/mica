import type { LocalRecognition } from './localRecognition.ts';

const NOTHING_HEARD_MS = 10_000;
const LAST_WORDS_TIMEOUT_MS = 5_000;
const SHORTEST_NORMAL_SESSION_MS = 1_000;

type DictationListener = {
  listeningStarted(): void;
  nothingHeardYet(): void;
  wordsFinished(words: string): void;
  unfinishedWordsChanged(words: string): void;
  finished(hasHeardWords: boolean): void;
  failed(error: SpeechRecognitionErrorCode): void;
};

export type Dictation = {
  finish(): void;
  keepUnfinishedWords(): boolean;
};

export function startDictation(
  recognitionSource: LocalRecognition,
  signal: AbortSignal,
  listener: DictationListener,
): Dictation {
  const recognition = recognitionSource.create();
  let isListening = false;
  let isFinishing = false;
  let hasHeardWords = false;
  let unfinishedWords = '';
  let sessionStartedAtMs = 0;

  recognition.addEventListener('start', () => {
    if (signal.aborted) return recognition.abort();
    if (isFinishing) return recognition.stop();
    if (isListening) return;
    isListening = true;
    listener.listeningStarted();
    runLater(NOTHING_HEARD_MS, signal, () => {
      if (!hasHeardWords && !isFinishing) listener.nothingHeardYet();
    });
  });

  recognition.addEventListener(
    'result',
    ({ results, resultIndex }) => {
      const changedResults = [...results].slice(resultIndex);
      if (changedResults.length === 0) return;
      const finishedWords = joinTranscripts(changedResults.filter((result) => result.isFinal));
      unfinishedWords = joinTranscripts([...results].filter((result) => !result.isFinal));
      hasHeardWords ||= finishedWords !== '' || unfinishedWords !== '';
      if (finishedWords) listener.wordsFinished(finishedWords);
      listener.unfinishedWordsChanged(unfinishedWords);
    },
    { signal },
  );

  recognition.addEventListener(
    'error',
    ({ error }) => {
      if (error === 'no-speech') return;
      keepUnfinishedWords();
      listener.failed(error);
    },
    { signal },
  );

  recognition.addEventListener(
    'end',
    () => {
      keepUnfinishedWords();
      if (isFinishing) return listener.finished(hasHeardWords);
      const sessionMs = performance.now() - sessionStartedAtMs;
      if (sessionMs < SHORTEST_NORMAL_SESSION_MS) return listener.failed('aborted');
      startSession();
    },
    { signal },
  );

  signal.addEventListener('abort', () => recognition.abort());
  startSession();
  return { finish, keepUnfinishedWords };

  function startSession(): void {
    sessionStartedAtMs = performance.now();
    recognition.start();
  }

  function finish(): void {
    isFinishing = true;
    recognition.stop();
    runLater(LAST_WORDS_TIMEOUT_MS, signal, () => {
      keepUnfinishedWords();
      listener.finished(hasHeardWords);
    });
  }

  function keepUnfinishedWords(): boolean {
    if (!unfinishedWords) return false;
    listener.wordsFinished(unfinishedWords);
    unfinishedWords = '';
    listener.unfinishedWordsChanged('');
    return true;
  }
}

function joinTranscripts(results: SpeechRecognitionResult[]): string {
  return results
    .map((result) => result[0]?.transcript.trim())
    .filter(Boolean)
    .join(' ');
}

function runLater(delayMs: number, signal: AbortSignal, action: () => void): void {
  const timer = setTimeout(action, delayMs);
  signal.addEventListener('abort', () => clearTimeout(timer));
}
