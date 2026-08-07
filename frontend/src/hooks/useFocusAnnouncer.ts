import { useEffect, useRef } from 'react';
import { useSettingsStore } from '../stores/settingsStore';
import { useSpeech } from './useSpeech';

function isFormElement(tag: string): boolean {
  return ['input', 'textarea', 'select'].includes(tag);
}

function isPassword(el: HTMLElement): boolean {
  return el.getAttribute('type') === 'password';
}

function getElementLabel(el: HTMLElement): string {
  const da = el.getAttribute('data-announce');
  if (da) return da;
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel;
  const id = el.id;
  if (id) {
    const label = document.querySelector(`label[for="${id}"]`);
    if (label?.textContent) return label.textContent.trim();
  }
  const placeholder = el.getAttribute('placeholder');
  if (placeholder) return placeholder;
  return el.tagName.toLowerCase();
}

function tagNameIs(el: HTMLElement, name: string): boolean {
  return el.tagName.toLowerCase() === name;
}

function getElementAnnounceText(el: HTMLElement): string {
  const dataAnnounce = el.getAttribute('data-announce');
  const tag = el.tagName.toLowerCase();

  if (dataAnnounce && isFormElement(tag)) {
    if (el.getAttribute('type') === 'checkbox') {
      const checked = (el as HTMLInputElement).checked;
      return `${dataAnnounce}, ${checked ? 'checked' : 'unchecked'}`;
    }
    if (isPassword(el)) return dataAnnounce;
    const value = (el as HTMLInputElement).value || '';
    if (value) return `${dataAnnounce}, current value: ${value}`;
    const placeholder = el.getAttribute('placeholder') || '';
    if (placeholder) return `${dataAnnounce}, ${placeholder}`;
    return dataAnnounce;
  }

  if (dataAnnounce) return dataAnnounce;

  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel;

  const labelledby = el.getAttribute('aria-labelledby');
  if (labelledby) {
    const labelEl = document.getElementById(labelledby);
    if (labelEl?.textContent) return labelEl.textContent.trim();
  }

  if (isFormElement(tag)) {
    const id = el.id;
    let labelText = '';
    if (id) {
      const label = document.querySelector(`label[for="${id}"]`);
      if (label?.textContent) labelText = label.textContent.trim();
    }
    const placeholder = el.getAttribute('placeholder') || '';
    const value = (el as HTMLInputElement).value || '';
    const parts: string[] = [];
    if (labelText) parts.push(labelText);

    if (tag === 'select') {
      const select = el as HTMLSelectElement;
      const selectedOpt = select.options[select.selectedIndex];
      if (selectedOpt && selectedOpt.text && selectedOpt.value) {
        parts.push(`${selectedOpt.text} selected`);
      }
    } else if (tag === 'input' && el.getAttribute('type') === 'radio') {
      const radioLabel = el.closest('label')?.textContent?.trim();
      const groupLabel = el.closest('[role="radiogroup"]')?.getAttribute('aria-label');
      if (groupLabel) parts.unshift(groupLabel);
      if (radioLabel) {
        parts.push(radioLabel);
        if ((el as HTMLInputElement).checked) parts.push('selected');
      }
    } else {
      if (isPassword(el)) {
        parts.push('password input');
      } else {
        if (placeholder && !value) parts.push(placeholder);
        if (value) parts.push(`current value: ${value}`);
      }
    }
    return parts.join(', ') || `${tag} input`;
  }

  if (tag === 'button' || el.getAttribute('role') === 'button') {
    const btnAria = el.getAttribute('aria-label');
    if (btnAria) return `${btnAria}, button`;
    const btnText = el.textContent?.trim();
    if (btnText) return `${btnText}, button`;
  }

  if (tag === 'a') {
    const linkAria = el.getAttribute('aria-label');
    if (linkAria) {
      const isCurrent = el.getAttribute('aria-current') === 'page';
      return isCurrent ? `${linkAria}, link, current page` : `${linkAria}, link`;
    }
    const linkText = el.textContent?.trim();
    const isCurrent = el.getAttribute('aria-current') === 'page';
    if (linkText) return isCurrent ? `${linkText}, link, current page` : `${linkText}, link`;
  }

  if (tag === 'img') return el.getAttribute('alt') || 'image';

  const role = el.getAttribute('role');
  if (role) {
    const roleText = el.textContent?.trim();
    if (roleText) return `${roleText}, ${role}`;
  }

  return el.textContent?.trim() || tag;
}

function getInputValueText(el: HTMLElement): string | null {
  if (!isFormElement(el.tagName.toLowerCase())) return null;
  if (isPassword(el)) return null;

  const label = getElementLabel(el);
  const value = (el as HTMLInputElement).value || '';

  if (tagNameIs(el, 'select')) {
    const select = el as HTMLSelectElement;
    const opt = select.options[select.selectedIndex];
    if (opt && opt.text && opt.value) return `${label}, ${opt.text} selected`;
    return null;
  }

  if (value) return `${label}, current value: ${value}`;
  return `${label}, empty`;
}

export function useFocusAnnouncer() {
  const focusAnnouncerEnabled = useSettingsStore((s) => s.focusAnnouncerEnabled);
  const speechEnabled = useSettingsStore((s) => s.speechEnabled);
  const inputDebounceMs = useSettingsStore((s) => s.inputDebounceMs);
  const { speak, cancel } = useSpeech();
  const lastSpokenRef = useRef('');
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!focusAnnouncerEnabled || !speechEnabled) return;

    const focusHandler = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (!target || target === document.body || target.hasAttribute('data-no-announce')) return;
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);

      focusTimerRef.current = setTimeout(() => {
        const text = getElementAnnounceText(target);
        if (text && text !== lastSpokenRef.current) {
          // Interrupt a stale announcement, but never a coaching cue: during a
          // live session the focus moving — onto the Stop button, or wherever
          // the browser puts it after a click — was cancelling the cue that had
          // just been spoken, so the trainee heard nothing.
          if (!document.querySelector('[data-live-session="active"]')) cancel();
          speak(text);
          lastSpokenRef.current = text;
        }
      }, 150);
    };

    const inputHandler = (e: Event) => {
      const target = e.target as HTMLElement;
      if (!target || target.hasAttribute('data-no-announce') || isPassword(target)) return;
      const tag = target.tagName.toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;
      if (inputTimerRef.current) clearTimeout(inputTimerRef.current);

      inputTimerRef.current = setTimeout(() => {
        const text = getInputValueText(target);
        if (text && text !== lastSpokenRef.current) {
          cancel();
          speak(text);
          lastSpokenRef.current = text;
        }
      }, inputDebounceMs);
    };

    document.addEventListener('focusin', focusHandler);
    document.addEventListener('input', inputHandler);
    return () => {
      document.removeEventListener('focusin', focusHandler);
      document.removeEventListener('input', inputHandler);
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      if (inputTimerRef.current) clearTimeout(inputTimerRef.current);
    };
  }, [focusAnnouncerEnabled, speechEnabled, inputDebounceMs, speak, cancel]);
}
