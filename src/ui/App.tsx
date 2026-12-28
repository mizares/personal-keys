import { session } from '../state/session';
import { useSession } from '../state/useSession';
import { MainScreen } from './main/MainScreen';
import { UnlockScreen } from './unlock/UnlockScreen';

export function App() {
  const state = useSession();

  if (state.status === 'unlocked') {
    return (
      <MainScreen
        fileName={state.file.name}
        onLock={session.lock}
        groupTree={session.groupTree}
        entries={session.entries}
        search={session.search}
        customIcon={session.customIcon}
      />
    );
  }
  return (
    <UnlockScreen
      state={state}
      onPick={() => void session.pick()}
      onUnlock={(password) => void session.unlock(password)}
    />
  );
}
