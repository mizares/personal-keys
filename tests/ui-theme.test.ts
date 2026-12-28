import { describe, expect, it, vi } from 'vitest';
import { installTheme } from '../src/ui/theme';

function fakeWindow(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  const matchMedia = vi.fn(() => query);
  return {
    win: { matchMedia } as unknown as Pick<Window, 'matchMedia'>,
    matchMedia,
    change(next: boolean) {
      query.matches = next;
      for (const listener of listeners) listener();
    },
  };
}

describe('installTheme', () => {
  it.each([
    [true, 'dark'],
    [false, 'light'],
  ])('sets the initial theme when the system prefers dark: %s', (dark, theme) => {
    const { win, matchMedia } = fakeWindow(dark);
    const setAttribute = vi.fn();

    installTheme(win, { setAttribute });

    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    expect(setAttribute).toHaveBeenLastCalledWith('data-theme', theme);
  });

  it('follows later changes of the system preference', () => {
    const { win, change } = fakeWindow(false);
    const setAttribute = vi.fn();
    installTheme(win, { setAttribute });

    change(true);
    expect(setAttribute).toHaveBeenLastCalledWith('data-theme', 'dark');
    change(false);
    expect(setAttribute).toHaveBeenLastCalledWith('data-theme', 'light');
  });

  it('stops following after cleanup', () => {
    const { win, change } = fakeWindow(false);
    const setAttribute = vi.fn();
    const cleanup = installTheme(win, { setAttribute });

    cleanup();
    change(true);

    expect(setAttribute).toHaveBeenCalledTimes(1);
  });
});
