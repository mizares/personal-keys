import type { Session } from './session';

/** Events that count as user activity. `wheel`, not `scroll`: programmatic scrolling does not. */
const ACTIVITY_EVENTS = ['keydown', 'pointerdown', 'wheel'] as const;

function isLockShortcut(event: KeyboardEvent): boolean {
  return (
    event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === 'l'
  );
}

/**
 * Connects the window and document events to the session: activity, `Cmd+L`
 * and the inactivity check on return. Returns the function that removes them.
 */
export function installTriggers(
  session: Pick<Session, 'touch' | 'lock' | 'checkInactivity'>,
  win: EventTarget,
  doc: EventTarget,
): () => void {
  const onActivity = () => session.touch();
  const onShortcut = (event: Event) => {
    if (!isLockShortcut(event as KeyboardEvent)) return;
    event.preventDefault();
    session.lock();
  };
  const onReturn = () => session.checkInactivity();

  for (const type of ACTIVITY_EVENTS) {
    win.addEventListener(type, onActivity, { capture: true, passive: true });
  }
  win.addEventListener('keydown', onShortcut, { capture: true, passive: false });
  win.addEventListener('focus', onReturn);
  doc.addEventListener('visibilitychange', onReturn);

  return () => {
    for (const type of ACTIVITY_EVENTS) {
      win.removeEventListener(type, onActivity, { capture: true });
    }
    win.removeEventListener('keydown', onShortcut, { capture: true });
    win.removeEventListener('focus', onReturn);
    doc.removeEventListener('visibilitychange', onReturn);
  };
}
