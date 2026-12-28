import { useSyncExternalStore } from 'react';
import { session, type SessionState } from './session';

/** Current state of the app session; the component re-renders when it changes. */
export function useSession(): SessionState {
  return useSyncExternalStore(session.subscribe, session.getState);
}
