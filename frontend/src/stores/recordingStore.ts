import { create } from 'zustand';

interface RecordingStore {
  isRecording: boolean;
  duration: number;
  videoBlob: Blob | null;
  startRecording: () => void;
  stopRecording: () => void;
  tick: () => void;
  setVideoBlob: (blob: Blob | null) => void;
  reset: () => void;
}

export const useRecordingStore = create<RecordingStore>((set) => ({
  isRecording: false,
  duration: 0,
  videoBlob: null,
  startRecording: () => set({ isRecording: true, duration: 0 }),
  stopRecording: () => set({ isRecording: false }),
  tick: () => set((state) => ({ duration: state.duration + 1 })),
  setVideoBlob: (blob) => set({ videoBlob: blob }),
  reset: () => set({ isRecording: false, duration: 0, videoBlob: null }),
}));
