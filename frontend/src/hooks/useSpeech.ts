import { useCallback, useRef } from 'react';
import { useSettingsStore } from '../stores/settingsStore';

export function useSpeech() {
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechRate = useSettingsStore((s) => s.speechRate);
  const speechEnabled = useSettingsStore((s) => s.speechEnabled);

  const speak = useCallback((text: string) => {
    if (!text || !speechEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = speechRate;
    utterance.pitch = 1;
    utterance.volume = 1;
    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [speechRate, speechEnabled]);

  const cancel = useCallback(() => {
    window.speechSynthesis.cancel();
  }, []);

  return { speak, cancel };
}
