type RecognitionEvents = {
  start: Event;
  result: SpeechRecognitionEvent;
  error: SpeechRecognitionErrorEvent;
  end: Event;
};

type Recognition = {
  lang: string;
  processLocally: boolean;
  continuous: boolean;
  interimResults: boolean;
  unspokenPunctuation: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  addEventListener<Name extends keyof RecognitionEvents>(
    name: Name,
    listener: (event: RecognitionEvents[Name]) => void,
    options?: AddEventListenerOptions,
  ): void;
};

type SpeechPackOptions = { langs: string[]; processLocally: true };

type SpeechPackStatus = 'unavailable' | 'downloadable' | 'downloading' | 'available';

type RecognitionClass = {
  new (): Recognition;
  prototype: Recognition;
  available(options: SpeechPackOptions): Promise<SpeechPackStatus>;
  install(options: SpeechPackOptions): Promise<boolean>;
};

export type LocalRecognition = {
  create(): Recognition;
  checkSpeechPack(): Promise<SpeechPackStatus>;
  downloadSpeechPack(): Promise<boolean>;
};

const LANGUAGE = 'en-US';
const SPEECH_PACK: SpeechPackOptions = { langs: [LANGUAGE], processLocally: true };

export function findLocalRecognition(): LocalRecognition | null {
  const { SpeechRecognition } = window as { SpeechRecognition?: RecognitionClass };
  const canStayOnThisComputer =
    SpeechRecognition &&
    'processLocally' in SpeechRecognition.prototype &&
    'available' in SpeechRecognition &&
    'install' in SpeechRecognition;
  if (!canStayOnThisComputer) return null;

  return {
    create() {
      const recognition = new SpeechRecognition();
      recognition.lang = LANGUAGE;
      recognition.processLocally = true;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.unspokenPunctuation = true;
      return recognition;
    },
    checkSpeechPack: () => SpeechRecognition.available(SPEECH_PACK),
    downloadSpeechPack: () => SpeechRecognition.install(SPEECH_PACK),
  };
}
