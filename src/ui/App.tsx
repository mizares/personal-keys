import { session } from '../state/session';
import { useSession } from '../state/useSession';
import { UnlockedPlaceholder } from './UnlockedPlaceholder';
import { UnlockScreen } from './unlock/UnlockScreen';

export function App() {
  const state = useSession();

  if (state.status === 'unlocked') {
    return <UnlockedPlaceholder fileName={state.file.name} onLock={session.lock} />;
  }
  return (
    <UnlockScreen
      state={state}
      onPick={() => void session.pick()}
      onUnlock={(password) => void session.unlock(password)}
    />
  );
}
