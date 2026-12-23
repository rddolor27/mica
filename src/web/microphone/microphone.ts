import { createElement } from '../dom.ts';
import { startDictation, type Dictation } from './dictation.ts';
import { trackInsertionPoint } from './insertionPoint.ts';
import { findLocalRecognition, type LocalRecognition } from './localRecognition.ts';

type State = 'ready' | 'starting' | 'listening' | 'finishing' | 'packMissing' | 'downloading';

const BUTTON_LABELS: Record<State, string> = {
  ready: 'Speak',
  starting: 'Cancel',
  listening: 'Stop listening',
  finishing: 'Stop listening',
  packMissing: 'Download the speech pack',
  downloading: 'Downloading...',
};

const VOICE_STAYS = 'Your voice stays on this computer.';

const MESSAGES = {
  starting: 'Starting the microphone. If Chrome asks, choose Allow.',
  listening: `Listening. Speak freely. ${VOICE_STAYS}`,
  nothingHeardYet: `Listening, but no words yet. Check that your microphone is on. ${VOICE_STAYS}`,
  finishing: 'Writing down your last words.',
  finished: 'Stopped listening. Check the text, then send it.',
  nothingHeard:
    'Stopped listening. No words were heard. Check that your microphone is on, then press Speak.',
  checkLastWords: 'Not sent yet. Your last words are now in the box. Check them, then send.',
  packMissing: `Chrome needs its English speech pack first. It downloads once and can take a few minutes. ${VOICE_STAYS}`,
  downloading: 'Chrome is downloading the English speech pack. You can type while you wait.',
  stillDownloading:
    'Chrome is still downloading the English speech pack. Press Speak again in a few minutes.',
  packReady: 'The speech pack is ready. Press Speak.',
  downloadFailed:
    'The speech pack did not download. Check your internet connection, then press Speak to try again. Typing still works.',
  noMicrophone: 'No microphone was found. Connect one, then press Speak.',
  notAllowed:
    'Chrome is not allowed to use the microphone. Press Speak and choose Allow. If Chrome does not ask, click the icon at the left of the address bar and allow the microphone there.',
  microphoneFailed:
    'The microphone does not work. Check that it is connected, that no other program is using it, and that Windows allows it (Settings, Privacy, Microphone). Then press Speak.',
  stoppedByItself: 'Chrome stopped listening. Press Speak to go on.',
  notPossibleHere: `This window cannot turn speech into text on this computer, so the microphone stays off. Please type, or open ${location.origin} in an up-to-date Chrome and speak there.`,
  notSupported:
    'Speaking does not work in this browser. It cannot turn speech into text on this computer. Use an up-to-date Chrome, or type.',
};

export type Microphone = {
  element: HTMLElement;
  endListening(): void;
  keepUnfinishedWords(): boolean;
};

export function createMicrophone(input: HTMLTextAreaElement): Microphone {
  const recognition = findLocalRecognition();
  return recognition ? createWorkingMicrophone(input, recognition) : createMissingMicrophone();
}

function createMissingMicrophone(): Microphone {
  return {
    element: createElement('p', { className: 'quiet', textContent: MESSAGES.notSupported }),
    endListening() {},
    keepUnfinishedWords: () => false,
  };
}

function createWorkingMicrophone(
  input: HTMLTextAreaElement,
  recognition: LocalRecognition,
): Microphone {
  let state: State = 'ready';
  let attempt = new AbortController();
  let dictation: Dictation | null = null;

  const button = createElement('button', { type: 'button', className: 'button microphone-button' });
  const notNowButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Not now',
  });
  const message = createElement('p', { className: 'microphone-message', role: 'status' });
  const unfinishedWords = createElement('span', {});
  const unfinished = createElement(
    'p',
    { className: 'microphone-unfinished' },
    createElement('strong', { textContent: 'Not in the box yet: ' }),
    unfinishedWords,
  );
  const element = createElement(
    'div',
    { className: 'microphone' },
    button,
    notNowButton,
    message,
    unfinished,
  );

  button.addEventListener('click', () => {
    pressButton().catch((error: unknown) => {
      endAttempt(`The microphone had a problem: ${String(error)}. Typing still works.`);
    });
  });
  notNowButton.addEventListener('click', () => {
    endAttempt(VOICE_STAYS);
    button.focus();
  });
  show('ready', VOICE_STAYS);

  return { element, endListening, keepUnfinishedWords };

  async function pressButton(): Promise<void> {
    if (state === 'ready') return startListening();
    if (state === 'starting') return endAttempt(VOICE_STAYS);
    if (state === 'packMissing') return downloadSpeechPack();
    if (state === 'listening') {
      show('finishing', MESSAGES.finishing);
      dictation?.finish();
    }
  }

  async function startListening(): Promise<void> {
    const { signal } = beginAttempt();
    show('starting', MESSAGES.starting);

    const devices = await navigator.mediaDevices.enumerateDevices();
    if (signal.aborted) return;
    if (!devices.some((device) => device.kind === 'audioinput')) {
      return endAttempt(MESSAGES.noMicrophone);
    }

    const packStatus = await recognition.checkSpeechPack();
    if (signal.aborted) return;
    if (packStatus === 'unavailable') return endAttempt(MESSAGES.notPossibleHere);
    if (packStatus === 'downloading') return endAttempt(MESSAGES.stillDownloading);
    if (packStatus === 'downloadable') return show('packMissing', MESSAGES.packMissing);

    window.addEventListener('pagehide', endListening, { signal });
    const insertSpokenWords = trackInsertionPoint(input, signal);
    dictation = startDictation(recognition, signal, {
      listeningStarted: () => show('listening', MESSAGES.listening),
      nothingHeardYet: () => show('listening', MESSAGES.nothingHeardYet),
      wordsFinished: insertSpokenWords,
      unfinishedWordsChanged(words) {
        unfinishedWords.textContent = words;
        if (state === 'listening') show('listening', MESSAGES.listening);
      },
      finished: (hasHeardWords) =>
        endAttempt(hasHeardWords ? MESSAGES.finished : MESSAGES.nothingHeard),
      failed: showFailure,
    });
  }

  async function downloadSpeechPack(): Promise<void> {
    const { signal } = beginAttempt();
    show('downloading', MESSAGES.downloading);
    const isInstalled = await recognition.downloadSpeechPack();
    if (signal.aborted) return;
    endAttempt(isInstalled ? MESSAGES.packReady : MESSAGES.downloadFailed);
  }

  function showFailure(error: SpeechRecognitionErrorCode): void {
    if (error === 'language-not-supported' || error === 'service-not-allowed') {
      beginAttempt();
      return show('packMissing', MESSAGES.packMissing);
    }
    if (error === 'not-allowed') return endAttempt(MESSAGES.notAllowed);
    if (error === 'audio-capture') return endAttempt(MESSAGES.microphoneFailed);
    endAttempt(MESSAGES.stoppedByItself);
  }

  function endListening(): void {
    if (dictation || state === 'starting') endAttempt(VOICE_STAYS);
  }

  function keepUnfinishedWords(): boolean {
    if (!dictation?.keepUnfinishedWords()) return false;
    endAttempt(MESSAGES.checkLastWords);
    return true;
  }

  function beginAttempt(): AbortController {
    attempt.abort();
    dictation = null;
    unfinishedWords.textContent = '';
    attempt = new AbortController();
    return attempt;
  }

  function endAttempt(reason: string): void {
    beginAttempt();
    show('ready', reason);
  }

  function show(newState: State, newMessage: string): void {
    const hasNewState = newState !== state;
    state = newState;
    element.dataset.state = newState;
    button.textContent = BUTTON_LABELS[newState];
    button.ariaDisabled = String(newState === 'finishing' || newState === 'downloading');
    notNowButton.hidden = newState !== 'packMissing';
    unfinished.hidden = newState !== 'listening' && newState !== 'finishing';
    if (message.textContent !== newMessage) message.textContent = newMessage;
    if (hasNewState) element.scrollIntoView({ block: 'nearest' });
  }
}
