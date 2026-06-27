import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsStore {
  speechRate: number;
  speechEnabled: boolean;
  focusAnnouncerEnabled: boolean;
  inputDebounceMs: number;
  setSpeechRate: (rate: number) => void;
  setSpeechEnabled: (enabled: boolean) => void;
  setFocusAnnouncerEnabled: (enabled: boolean) => void;
  setInputDebounceMs: (ms: number) => void;
}

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      speechRate: 0.9,
      speechEnabled: true,
      focusAnnouncerEnabled: true,
      inputDebounceMs: 1500,
      setSpeechRate: (rate) => set({ speechRate: rate }),
      setSpeechEnabled: (enabled) => set({ speechEnabled: enabled }),
      setFocusAnnouncerEnabled: (enabled) => set({ focusAnnouncerEnabled: enabled }),
      setInputDebounceMs: (ms) => set({ inputDebounceMs: ms }),
    }),
    { name: 'donut-settings' }
  )
);
