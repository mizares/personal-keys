export const INACTIVITY_MS = 5 * 60 * 1000;

export interface InactivityTimer {
  /** Starts a new full period. */
  arm(): void;
  /** Extends the period on user activity; expires instead if it has already passed. */
  touch(): void;
  /** Expires if the period has passed. Never extends it. */
  check(): void;
  disarm(): void;
}

/**
 * Inactivity timer based on a `Date.now()` deadline: `setTimeout` only wakes it
 * up, so a delayed or early timeout never changes when the period ends.
 */
export function createInactivityTimer(onExpire: () => void): InactivityTimer {
  let deadline: number | null = null;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  function schedule(ms: number): void {
    clearTimeout(timeout);
    timeout = setTimeout(check, ms);
  }

  function disarm(): void {
    clearTimeout(timeout);
    deadline = null;
  }

  function expire(): void {
    disarm();
    onExpire();
  }

  function check(): void {
    if (deadline === null) return;
    const remaining = deadline - Date.now();
    if (remaining <= 0) expire();
    else schedule(remaining);
  }

  return {
    arm() {
      deadline = Date.now() + INACTIVITY_MS;
      schedule(INACTIVITY_MS);
    },
    touch() {
      if (deadline === null) return;
      // Se comprueba antes de extender: un timer retrasado no debe dejar que
      // una pulsación tardía prolongue una sesión ya caducada.
      if (Date.now() >= deadline) expire();
      else deadline = Date.now() + INACTIVITY_MS;
    },
    check,
    disarm,
  };
}
