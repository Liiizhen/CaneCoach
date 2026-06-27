import { create } from 'zustand';

type UploadStatus = 'idle' | 'uploading' | 'success' | 'error';

interface UploadStore {
  progress: number;
  status: UploadStatus;
  selectedFile: File | null;
  setProgress: (progress: number) => void;
  setStatus: (status: UploadStatus) => void;
  setSelectedFile: (file: File | null) => void;
  reset: () => void;
}

export const useUploadStore = create<UploadStore>((set) => ({
  progress: 0,
  status: 'idle',
  selectedFile: null,
  setProgress: (progress) => set({ progress }),
  setStatus: (status) => set({ status }),
  setSelectedFile: (file) => set({ selectedFile: file }),
  reset: () => set({ progress: 0, status: 'idle', selectedFile: null }),
}));
