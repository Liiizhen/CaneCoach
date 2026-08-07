import { useState, useEffect, useRef } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { useSettingsStore } from '../../stores/settingsStore';
import { useSpeech } from '../../hooks/useSpeech';

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsPanel({ open, onClose }: SettingsPanelProps) {
  const {
    speechRate, speechEnabled, focusAnnouncerEnabled, inputDebounceMs,
    setSpeechRate, setSpeechEnabled, setFocusAnnouncerEnabled, setInputDebounceMs,
  } = useSettingsStore();
  const { speak } = useSpeech();
  const prevOpenRef = useRef(open);
  const [tempRate, setTempRate] = useState(speechRate);
  const [tempDebounce, setTempDebounce] = useState(inputDebounceMs);

  useEffect(() => {
    if (open) {
      setTempRate(speechRate);
      setTempDebounce(inputDebounceMs);
    }
  }, [open, speechRate, inputDebounceMs]);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      speak('Settings modal opened');
    } else if (!open && prevOpenRef.current) {
      speak('Settings modal closed');
    }
    prevOpenRef.current = open;
  }, [open, speak]);

  const handlePreview = () => {
    speak('This is a preview of the current speech rate.');
  };

  const handleSpeechToggle = (enabled: boolean) => {
    setSpeechEnabled(enabled);
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (enabled) {
      // Turning speech back on has to actually bring it back. Chrome can leave
      // the synthesiser paused, or holding a queue from before it was muted,
      // and in that state every later utterance is silently dropped — which
      // reads to the user as "I turned it off once and it never came back".
      synth.cancel();
      synth.resume();
      synth.speak(new SpeechSynthesisUtterance('Speech on'));
    } else {
      synth.cancel();          // stop mid-sentence rather than finish talking
    }
  };

  const handleSave = () => {
    setSpeechRate(tempRate);
    setInputDebounceMs(tempDebounce);
    speak(`Speech rate set to ${tempRate.toFixed(1)}`);
    onClose();
  };

  return (
    <Modal isOpen={open} onClose={onClose} title="Settings" size="sm">
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="speech-enabled"
            checked={speechEnabled}
            onChange={(e) => handleSpeechToggle(e.target.checked)}
            onKeyDown={(e) => {
              // native checkboxes toggle on Space only; vision-impaired users
              // reach for Enter just as often, so honour both
              if (e.key === 'Enter') { e.preventDefault(); handleSpeechToggle(!speechEnabled); }
            }}
            className="accent-[var(--color-accent)] w-4 h-4"
            data-announce="Speech"
          />
          <label htmlFor="speech-enabled" className="text-sm text-[var(--color-text-primary)] cursor-pointer font-medium">
            Speech
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="speech-rate" className="text-sm font-medium text-[var(--color-text-secondary)]">
            Speech Rate: {tempRate.toFixed(1)}x
          </label>
          <input
            id="speech-rate"
            type="range"
            min={0.3}
            max={2.0}
            step={0.1}
            value={tempRate}
            onChange={(e) => setTempRate(Number(e.target.value))}
            className="w-full accent-[var(--color-accent)] cursor-pointer"
            aria-label={`Speech rate, currently ${tempRate.toFixed(1)}x`}
            data-announce={`Speech rate slider, ${tempRate.toFixed(1)}x`}
          />
          <div className="flex justify-between text-xs text-[var(--color-text-muted)]">
            <span>Slow (0.3x)</span>
            <span>Normal (1.0x)</span>
            <span>Fast (2.0x)</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="focus-announce"
            checked={focusAnnouncerEnabled}
            onChange={(e) => setFocusAnnouncerEnabled(e.target.checked)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); setFocusAnnouncerEnabled(!focusAnnouncerEnabled); }
            }}
            className="accent-[var(--color-accent)] w-4 h-4"
            data-announce="Focus Announcements"
          />
          <label htmlFor="focus-announce" className="text-sm text-[var(--color-text-primary)] cursor-pointer">
            Focus Announcements (Tab navigation voice)
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="input-debounce" className="text-sm font-medium text-[var(--color-text-secondary)]">
            Input Announce Delay: {tempDebounce}ms
          </label>
          <input
            id="input-debounce"
            type="range"
            min={300}
            max={5000}
            step={100}
            value={tempDebounce}
            onChange={(e) => setTempDebounce(Number(e.target.value))}
            className="w-full accent-[var(--color-accent)] cursor-pointer"
            aria-label={`Input announce delay, currently ${tempDebounce} milliseconds`}
            data-announce={`Input announce delay slider, ${tempDebounce} milliseconds`}
          />
          <div className="flex justify-between text-xs text-[var(--color-text-muted)]">
            <span>Fast (0.3s)</span>
            <span>Default (1.5s)</span>
            <span>Slow (5s)</span>
          </div>
        </div>

        <div className="flex gap-3">
          <Button variant="secondary" fullWidth onClick={handlePreview}>Preview</Button>
          <Button fullWidth onClick={handleSave}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}
