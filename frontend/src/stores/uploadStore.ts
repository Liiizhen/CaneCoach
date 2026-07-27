import { create } from 'zustand';

type UploadStatus = 'idle' | 'uploading' | 'analyzing' | 'success' | 'error';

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
  videoUrl: string | null;   // backend-provided video URL (highest priority)
  taskType: string;
  sessionId: number | null;  // persisted session this upload became
  file: File | null;         // original File/Blob for fallback playback
  blobUrl: string | null;    // cached object URL created from file
  setProgress: (progress: number) => void;
  setStatus: (status: UploadStatus) => void;
  setSelectedFile: (file: File | null) => void;
  setFile: (file: File | null) => void;
  setSessionId: (id: number | null) => void;
  setResult: (events: FeedbackEvent[], videoUrl: string, taskType: string) => void;
  reset: () => void;
}

export const useUploadStore = create<UploadStore>((set, get) => ({
  progress: 0,
  status: 'idle',
  selectedFile: null,
  events: [],
  videoUrl: null,
  taskType: 'sweep',
  sessionId: null,
  file: null,
  blobUrl: null,
  setProgress: (progress) => set({ progress }),
  setStatus: (status) => set({ status }),
  setSelectedFile: (file) => set({ selectedFile: file }),
  setFile: (file) => {
    const prev = get().blobUrl;
    if (prev) URL.revokeObjectURL(prev);
    const blobUrl = file ? URL.createObjectURL(file) : null;
    set({ file, blobUrl });
  },
  setResult: (events, videoUrl, taskType) => set({ events, videoUrl, taskType }),
  setSessionId: (id) => set({ sessionId: id }),
  reset: () => {
    const prev = get().blobUrl;
    if (prev) URL.revokeObjectURL(prev);
    set({
      progress: 0,
      status: 'idle',
      selectedFile: null,
      events: [],
      videoUrl: null,
      taskType: 'sweep',
      sessionId: null,
      file: null,
      blobUrl: null,
    });
  },
}));
