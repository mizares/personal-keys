import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INACTIVITY_MS, createInactivityTimer } from '../src/state/inactivity';

const onExpire = vi.fn();

/** Moves the clock without running timers, as when the timeout is delayed. */
function jump(ms: number): void {
  vi.setSystemTime(Date.now() + ms);
}

function armedTimer() {
  const timer = createInactivityTimer(onExpire);
  timer.arm();
  return timer;
}

beforeEach(() => {
  vi.useFakeTimers();
  onExpire.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createInactivityTimer', () => {
  it('caduca a los 5 min, una sola vez', () => {
    armedTimer();
    expect(INACTIVITY_MS).toBe(300_000);
    vi.advanceTimersByTime(INACTIVITY_MS - 1);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(INACTIVITY_MS);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('touch extiende el plazo', () => {
    const timer = armedTimer();
    vi.advanceTimersByTime(INACTIVITY_MS - 1000);
    timer.touch();
    vi.advanceTimersByTime(INACTIVITY_MS - 1);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it.each(['touch', 'check'] as const)(
    '%s tras el plazo, con el timer retrasado, caduca',
    (method) => {
      const timer = armedTimer();
      jump(INACTIVITY_MS);
      expect(onExpire).not.toHaveBeenCalled();
      timer[method]();
      expect(onExpire).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(INACTIVITY_MS * 2);
      expect(onExpire).toHaveBeenCalledTimes(1);
    },
  );

  it('check antes del plazo no lo extiende', () => {
    const timer = armedTimer();
    vi.advanceTimersByTime(INACTIVITY_MS - 1000);
    timer.check();
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('un timeout anterior al plazo se reprograma por el resto', () => {
    armedTimer();
    jump(-60_000);
    vi.advanceTimersByTime(INACTIVITY_MS);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('desarmado no caduca ni reacciona a touch o check', () => {
    const timer = armedTimer();
    timer.disarm();
    jump(INACTIVITY_MS);
    timer.touch();
    timer.check();
    vi.advanceTimersByTime(INACTIVITY_MS * 2);
    expect(onExpire).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('arm tras disarm inicia un plazo completo', () => {
    const timer = armedTimer();
    vi.advanceTimersByTime(INACTIVITY_MS - 1000);
    timer.disarm();
    timer.arm();
    vi.advanceTimersByTime(INACTIVITY_MS - 1);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
