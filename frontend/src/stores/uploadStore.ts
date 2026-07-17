import { create } from 'zustand';

type UploadStatus = 'idle' | 'uploading' | 'success' | 'error';

export interface FeedbackEvent {
  kind: string;        // roll | width | speed | drift | rhythm
  cue: string;
  value: number;
  confidence: number;
  t_ms: number;
}

interface UploadStore {
  progress: number;
  status: UploadStatus;
  selectedFile: File | null;
  // CV analysis result of the last uploaded clip (E5)
  events: FeedbackEvent[];
  videoUrl: string | null;   // object URL of the uploaded file, for review playback
  taskType: string;
  setProgress: (progress: number) => void;
  setStatus: (status: UploadStatus) => void;
  setSelectedFile: (file: File | null) => void;
  setResult: (events: FeedbackEvent[], videoUrl: string, taskType: string) => void;
  reset: () => void;
}

export const useUploadStore = create<UploadStore>((set) => ({
  progress: 0,
  status: 'idle',
  selectedFile: null,
  events: [],
  videoUrl: null,
  taskType: 'sweep',
  setProgress: (progress) => set({ progress }),
  setStatus: (status) => set({ status }),
  setSelectedFile: (file) => set({ selectedFile: file }),
  setResult: (events, videoUrl, taskType) => set({ events, videoUrl, taskType }),
  reset: () => set({ progress: 0, status: 'idle', selectedFile: null }),
}));
