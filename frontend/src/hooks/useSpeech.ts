import { useCallback, useRef } from 'react';
import { useSettingsStore } from '../stores/settingsStore';

// Chrome parks the synthesiser in a paused state after certain cancel/navigate
// sequences, and every later speak() is then silently dropped — the queue fills
// and nothing is ever heard. Resuming before each utterance costs nothing when
// it is not paused and is the only reliable way out of that state.
function wake() {
  const s = window.speechSynthesis;
  if (!s) return;
  if (s.paused) s.resume();
}

export function useSpeech() {
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechRate = useSettingsStore((s) => s.speechRate);
  const speechEnabled = useSettingsStore((s) => s.speechEnabled);

  const speak = useCallback((text: string) => {
    if (!text || !speechEnabled) return;
    const synth = window.speechSynthesis;
    if (!synth) return;
    wake();
    // queue, never cancel: rapid live cues must not cut each other into fragments.
    // Use cancel() explicitly when an interruption is actually wanted.
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = speechRate;
    utterance.pitch = 1;
    utterance.volume = 1;
    utteranceRef.current = utterance;
    synth.speak(utterance);
  }, [speechRate, speechEnabled]);

  const cancel = useCallback(() => {
    window.speechSynthesis?.cancel();
  }, []);

  return { speak, cancel };
}
