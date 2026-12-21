import { detectLanguage } from './language';
import type { SpeechEngine, SpeechEngineListeners, SpeechLanguage, SpeechResult } from './types';
import { createRecognizer, type BrowserRecognition, type Recognizer } from './webRecognizer';

/**
 * The microphone engine for 18 Voice assistant and 39 Voice question on the web (22 Dec). Same
 * contract as the sample engine, so the screens do not change: confirmed text is what the browser
 * has finished, the partial text adds what it is still hearing.
 */
export class WebSpeechEngine implements SpeechEngine {
  readonly name = 'web';
  private confirmed = '';
  private interim = '';
  private listeners: SpeechEngineListeners | null = null;
  private rec: Recognizer;
  private pulse: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly appLanguage: SpeechLanguage, make?: () => BrowserRecognition | undefined) {
    this.rec = createRecognizer(
      appLanguage,
      {
        onInterim: (text) => {
          this.interim = text;
          this.emit();
        },
        onFinal: (text) => {
          this.confirmed = [this.confirmed, text].filter(Boolean).join(' ');
          this.interim = '';
          this.emit();
        },
        onFail: () => this.listeners?.onEnd?.(),
      },
      make,
    );
  }

  private emit() {
    const partial = [this.confirmed, this.interim].filter(Boolean).join(' ');
    this.listeners?.onPartial(partial, this.confirmed);
    // The browser gives no input level: the wave moves while words arrive.
    this.listeners?.onLevel(0.4 + Math.random() * 0.5);
    if (this.pulse) clearTimeout(this.pulse);
    this.pulse = setTimeout(() => this.listeners?.onLevel(0), 350);
  }

  async start(listeners: SpeechEngineListeners) {
    this.listeners = listeners;
    this.confirmed = '';
    this.interim = '';
    this.rec.start();
  }

  pause() {
    this.rec.stop();
    this.listeners?.onLevel(0);
  }

  resume() {
    if (this.listeners) this.rec.start();
  }

  async stop(): Promise<SpeechResult> {
    this.rec.stop();
    if (this.pulse) clearTimeout(this.pulse);
    const transcript = [this.confirmed, this.interim].filter(Boolean).join(' ').trim();
    this.listeners?.onLevel(0);
    this.listeners = null;
    return { transcript, language: detectLanguage(transcript, this.appLanguage) };
  }

  cancel() {
    this.rec.stop();
    if (this.pulse) clearTimeout(this.pulse);
    this.listeners = null;
    this.confirmed = '';
    this.interim = '';
  }
}
