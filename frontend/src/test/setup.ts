import '@testing-library/jest-dom/vitest';

// This jsdom build exposes a localStorage OBJECT whose methods are missing, so
// a plain `typeof localStorage === 'undefined'` guard does not catch it. The
// auth store persists through localStorage, so without a working stand-in every
// setState throws before an assertion can run.
if (typeof globalThis.localStorage?.setItem !== 'function') {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    },
  });
}
