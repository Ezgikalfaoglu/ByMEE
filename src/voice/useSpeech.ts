import { useCallback, useEffect, useRef, useState } from 'react';
import { createSpeechEngine } from './engine';
import { requestMicPermission } from './permission';
import type { SpeechEngine, SpeechLanguage, SpeechResult, SpeechState } from './types';

/**
 * useSpeech() (BM-015): start, pause and stop recording with live partial text.
 *
 *   const { state, partial, confirmed, level, start, pause, stop } = useSpeech();
 *
 * - start(): asks for microphone permission, then records. When paused, resumes.
 * - pause(): keeps the text, stops listening; start() continues.
 * - stop(): returns the final transcript and its language ('en' | 'tr').
 * - state 'denied': permission is off; the screen shows “Type instead”.
 * - partial / confirmed: the whole live text and its stable prefix
 *   (18 shows the unconfirmed tail in textSoft). Updates at least every 300 ms.
 * - level: 0..1 for the voice wave, 0 while silent or paused.
 */
export type UseSpeechOptions = {
  /** App language, used when a sentence is equally English and Turkish. */
  appLanguage?: SpeechLanguage;
  /** Called when the engine runs out of speech on its own (sample finished). */
  onEnd?: () => void;
  /** Tests pass their own engine; screens leave this out. */
  engine?: SpeechEngine;
  /** Sample mode: replay this sentence instead of the dev-setting sample. */
  sampleText?: string;
};

export type UseSpeechResult = {
  state: SpeechState;
  partial: string;
  confirmed: string;
  final: SpeechResult | null;
  level: number;
  error: Error | null;
  start: () => Promise<void>;
  pause: () => void;
  stop: () => Promise<SpeechResult | null>;
  reset: () => void;
};

export function useSpeech(options: UseSpeechOptions = {}): UseSpeechResult {
  const { appLanguage = 'en', onEnd, engine: injectedEngine, sampleText } = options;

  const [state, setState] = useState<SpeechState>('idle');
  const [partial, setPartial] = useState('');
  const [confirmed, setConfirmed] = useState('');
  const [final, setFinal] = useState<SpeechResult | null>(null);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<Error | null>(null);

  const engineRef = useRef<SpeechEngine | null>(null);
  const stateRef = useRef<SpeechState>('idle');
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  const update = useCallback((next: SpeechState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  // Leaving the screen stops the microphone.
  useEffect(() => {
    return () => {
      engineRef.current?.cancel();
      engineRef.current = null;
    };
  }, []);

  const start = useCallback(async () => {
    if (stateRef.current === 'listening' || stateRef.current === 'thinking') return;

    if (stateRef.current === 'paused' && engineRef.current) {
      engineRef.current.resume();
      update('listening');
      return;
    }

    setError(null);
    const permission = await requestMicPermission();
    if (permission !== 'granted') {
      update('denied');
      return;
    }

    let engine: SpeechEngine;
    try {
      engine = injectedEngine ?? createSpeechEngine(appLanguage, sampleText);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
      update('idle');
      return;
    }

    engineRef.current = engine;
    setPartial('');
    setConfirmed('');
    setFinal(null);
    setLevel(0);
    update('listening');

    await engine.start({
      onPartial: (p, c) => {
        setPartial(p);
        setConfirmed(c);
      },
      onLevel: setLevel,
      onEnd: () => {
        if (stateRef.current === 'listening') update('paused');
        onEndRef.current?.();
      },
    });
  }, [appLanguage, injectedEngine, sampleText, update]);

  const pause = useCallback(() => {
    if (stateRef.current !== 'listening') return;
    engineRef.current?.pause();
    setLevel(0);
    update('paused');
  }, [update]);

  const stop = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || (stateRef.current !== 'listening' && stateRef.current !== 'paused')) {
      return null;
    }
    update('thinking');
    const result = await engine.stop();
    engineRef.current = null;
    setPartial(result.transcript);
    setConfirmed(result.transcript);
    setLevel(0);
    setFinal(result);
    update('idle');
    return result;
  }, [update]);

  const reset = useCallback(() => {
    engineRef.current?.cancel();
    engineRef.current = null;
    setPartial('');
    setConfirmed('');
    setFinal(null);
    setLevel(0);
    setError(null);
    update('idle');
  }, [update]);

  return { state, partial, confirmed, final, level, error, start, pause, stop, reset };
}
