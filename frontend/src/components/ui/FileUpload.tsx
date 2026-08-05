import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileVideo } from 'lucide-react';
import { ProgressBar } from './ProgressBar';

interface FileUploadProps {
  onFileSelect: (file: File) => void;
  onReject?: (reason: string) => void;
  progress: number;
  selectedFile: File | null;
  error?: string;
}

const MAX_SIZE = 500 * 1024 * 1024;
const ACCEPTED = { 'video/mp4': ['.mp4'], 'video/quicktime': ['.mov'], 'video/x-msvideo': ['.avi'] };

export function FileUpload({ onFileSelect, onReject, progress, selectedFile, error }: FileUploadProps) {
  const onDrop = useCallback((accepted: File[], rejections: import('react-dropzone').FileRejection[]) => {
    if (accepted.length > 0) {
      onFileSelect(accepted[0]);
      return;
    }
    if (rejections.length > 0 && onReject) {
      // the dropzone filter used to swallow these silently: a PDF dropped
      // here produced no reaction at all
      const code = rejections[0].errors[0]?.code;
      onReject(code === 'file-too-large'
        ? 'That file is larger than the 500 MB limit.'
        : 'That file is not a video. Please choose an .mp4, .mov or .avi file.');
    }
  }, [onFileSelect, onReject]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED,
    maxSize: MAX_SIZE,
    multiple: false,
  });

  return (
    <div className="flex flex-col gap-4">
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-[var(--radius-card)] p-8 text-center cursor-pointer transition-colors ${
          isDragActive ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/5' : 'border-[var(--color-border)] hover:border-[var(--color-accent)]'
        }`}
        role="button"
        tabIndex={0}
        aria-label="Upload video file"
      >
        <input {...getInputProps()} aria-hidden="true" />
        <div className="flex flex-col items-center gap-2">
          {selectedFile ? (
            <>
              <FileVideo size={40} className="text-[var(--color-accent)]" />
              <p className="text-sm font-medium text-[var(--color-text-primary)]">{selectedFile.name}</p>
              <p className="text-xs text-[var(--color-text-muted)]">{(selectedFile.size / (1024 * 1024)).toFixed(1)} MB</p>
            </>
          ) : (
            <>
              <Upload size={40} className={isDragActive ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-muted)]'} />
              <p className="text-sm text-[var(--color-text-secondary)]">
                {isDragActive ? 'Drop your video here' : 'Drag & drop your video here, or click to browse'}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">Supported formats: MP4, MOV, AVI · Max 500 MB</p>
            </>
          )}
        </div>
      </div>
      {progress > 0 && progress < 100 && <ProgressBar progress={progress} />}
      {error && <p className="text-xs text-[var(--color-danger)]" role="alert">{error}</p>}
    </div>
  );
}
