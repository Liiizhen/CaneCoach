import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SettingsPanel } from './SettingsPanel';
import { useSettingsStore } from '../../stores/settingsStore';

const synth = {
  speak: vi.fn(), cancel: vi.fn(), resume: vi.fn(),
  paused: false, speaking: false, pending: false, getVoices: () => [],
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  (globalThis as any).SpeechSynthesisUtterance = class {
    text: string;
    constructor(text: string) { this.text = text; }
  };
  useSettingsStore.setState({ speechEnabled: true, speechRate: 0.9 });
});

const toggle = () => screen.getByLabelText('Speech') as HTMLInputElement;

describe('the speech switch', () => {
  it('turns speech off', () => {
    render(<SettingsPanel open onClose={() => {}} />);
    fireEvent.click(toggle());
    expect(useSettingsStore.getState().speechEnabled).toBe(false);
    expect(synth.cancel).toHaveBeenCalled();     // stop mid-sentence
  });

  it('turns speech back on again — the switch is not one-way', () => {
    useSettingsStore.setState({ speechEnabled: false });
    render(<SettingsPanel open onClose={() => {}} />);
    expect(toggle().checked).toBe(false);
    fireEvent.click(toggle());
    expect(useSettingsStore.getState().speechEnabled).toBe(true);
    expect(toggle().checked).toBe(true);
  });

  it('revives a synthesiser Chrome left paused, so sound really returns', () => {
    // the reported failure: speech switched off once, then never heard again
    useSettingsStore.setState({ speechEnabled: false });
    render(<SettingsPanel open onClose={() => {}} />);
    fireEvent.click(toggle());
    expect(synth.cancel).toHaveBeenCalled();     // drop whatever was stuck in the queue
    expect(synth.resume).toHaveBeenCalled();     // and unpause
    expect(synth.speak).toHaveBeenCalled();      // audible confirmation
  });

  it('Enter toggles it too, not only Space', () => {
    render(<SettingsPanel open onClose={() => {}} />);
    fireEvent.keyDown(toggle(), { key: 'Enter' });
    expect(useSettingsStore.getState().speechEnabled).toBe(false);
  });
});
