// Unit tests for the session display helpers — every mapping plus the
// unknown/empty fallbacks the UI relies on when the API sends something new.
import { describe, it, expect } from 'vitest';
import {
  getTaskLabel, getStatusLabel, getStatusTone, getStatusBadgeVariant,
  formatDate, formatTime, isSessionCompleted,
} from './session';

describe('getTaskLabel', () => {
  it('maps the two task types to their display names', () => {
    expect(getTaskLabel('hand')).toBe('Hand Roll Practice');
    expect(getTaskLabel('sweep')).toBe('Sweep Width / Speed Practice');
  });
  it('falls back for unknown or missing values', () => {
    expect(getTaskLabel(undefined)).toBe('Unknown');
    expect(getTaskLabel('yoga')).toBe('yoga');   // pass through unrecognised types
  });
});

describe('getStatusLabel / tone / badge', () => {
  it('labels the lifecycle states', () => {
    expect(getStatusLabel('ended')).toBe('Ended');
    expect(getStatusLabel('streaming')).toBe('Live');
  });
  it('marks live-ish states as success tones', () => {
    expect(getStatusTone('live')).toBe('success');
    expect(getStatusTone('streaming')).toBe('success');
    expect(getStatusBadgeVariant('live')).toBe('success');
  });
  it('defaults safely on unknown status', () => {
    expect(getStatusLabel('')).toBe('Unknown');
    expect(getStatusTone('weird')).toBe('neutral');
    expect(getStatusBadgeVariant('weird')).toBe('info');
  });
});

describe('date formatting', () => {
  it('formats a valid ISO date', () => {
    expect(formatDate('2026-08-03T11:21:08Z')).toMatch(/Aug .?3, 2026/);
  });
  it('handles missing and garbage input without throwing', () => {
    expect(formatDate(undefined)).toBe('No date');
    expect(formatDate('not-a-date')).toMatch(/Invalid/i);
    expect(formatTime(undefined)).toBe('');
  });
});

describe('isSessionCompleted', () => {
  it('treats ended/completed/reviewed as done, live as not', () => {
    expect(isSessionCompleted('ended')).toBe(true);
    expect(isSessionCompleted('reviewed')).toBe(true);
    expect(isSessionCompleted('live')).toBe(false);
  });
});
