import { VaultError, type VaultErrorCode } from '../core/errors';
import { searchEntries } from '../core/search';
import type {
  EntryDetail,
  EntrySummary,
  GroupView,
  OpenedVault,
  VaultMeta,
} from '../core/types';
import {
  getCustomIcon,
  getEntry,
  getGroupTree,
  listEntries,
  openVault,
  protectPassword,
} from '../core/vault';
import {
  VaultFileError,
  getCurrentVault,
  onSystemLock,
  pickVaultFile,
  readVaultFile,
  type VaultFile,
  type VaultFileErrorCode,
} from '../platform/tauri';
import { createInactivityTimer } from './inactivity';

export type SessionErrorCode = VaultErrorCode | VaultFileErrorCode;

export type SessionState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'no-vault'; error: SessionErrorCode | null }
  | { status: 'locked'; file: VaultFile; error: SessionErrorCode | null }
  | { status: 'unlocking'; file: VaultFile }
  | { status: 'unlocked'; file: VaultFile; meta: VaultMeta };

export interface Session {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  start(): Promise<void>;
  pick(): Promise<void>;
  unlock(password: string): Promise<void>;
  lock(): void;
  touch(): void;
  checkInactivity(): void;
  groupTree(): GroupView | null;
  entries(groupId: string): EntrySummary[] | null;
  entry(entryId: string): EntryDetail | null;
  search(query: string): EntrySummary[] | null;
  customIcon(iconId: string): Uint8Array | null;
}

/** Only the fixed code survives: the text of an unknown exception is dropped. */
function errorCode(error: unknown): SessionErrorCode {
  return error instanceof VaultError || error instanceof VaultFileError ? error.code : 'UNKNOWN';
}

export function createSession(): Session {
  let state: SessionState = { status: 'loading' };
  // La bóveda descifrada solo vive aquí, nunca en el estado: React puede
  // conservar estados anteriores.
  let vault: OpenedVault | null = null;
  // Invalida los desbloqueos en curso cuyo resultado ya no se debe aplicar.
  let attempt = 0;
  let started: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const inactivity = createInactivityTimer(lock);

  function setState(next: SessionState): void {
    state = next;
    if (next.status === 'unlocked') {
      inactivity.arm();
    } else {
      vault = null;
      inactivity.disarm();
    }
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // Un suscriptor que falla no debe impedir avisar al resto.
      }
    }
  }

  function lock(): void {
    if (state.status !== 'unlocking' && state.status !== 'unlocked') return;
    attempt++;
    setState({ status: 'locked', file: state.file, error: null });
  }

  async function initialize(): Promise<void> {
    // La suscripción va primero: sin evento de bloqueo no se puede desbloquear.
    try {
      await onSystemLock(() => lock());
    } catch {
      setState({ status: 'failed' });
      return;
    }
    try {
      const file = await getCurrentVault();
      setState(
        file ? { status: 'locked', file, error: null } : { status: 'no-vault', error: null },
      );
    } catch (error) {
      setState({ status: 'no-vault', error: errorCode(error) });
    }
  }

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    start() {
      started ??= initialize();
      return started;
    },

    async pick() {
      if (state.status !== 'no-vault' && state.status !== 'locked') return;
      try {
        const file = await pickVaultFile();
        if (!file) return;
        // La bóveda actual ya ha cambiado en Rust: se descarta lo que hubiera,
        // aunque entretanto se haya empezado o completado un desbloqueo.
        attempt++;
        setState({ status: 'locked', file, error: null });
      } catch (error) {
        if (state.status !== 'no-vault' && state.status !== 'locked') return;
        setState({ ...state, error: errorCode(error) });
      }
    },

    async unlock(password) {
      if (state.status !== 'locked') return;
      const { file } = state;
      const protectedPassword = protectPassword(password);
      const current = ++attempt;
      setState({ status: 'unlocking', file });
      try {
        const data = await readVaultFile();
        if (current !== attempt) return;
        const opened = await openVault(data, protectedPassword);
        if (current !== attempt) return;
        vault = opened;
        setState({ status: 'unlocked', file, meta: opened.meta });
      } catch (error) {
        if (current !== attempt) return;
        setState({ status: 'locked', file, error: errorCode(error) });
      }
    },

    lock,
    touch: () => inactivity.touch(),
    checkInactivity: () => inactivity.check(),

    groupTree: () => (vault ? getGroupTree(vault) : null),
    entries: (groupId) => (vault ? listEntries(vault, groupId) : null),
    entry: (entryId) => (vault ? getEntry(vault, entryId) : null),
    search: (query) => (vault ? searchEntries(vault, query) : null),
    customIcon: (iconId) => (vault ? getCustomIcon(vault, iconId) : null),
  };
}

/** The app's session. Tests create their own with `createSession()`. */
export const session = createSession();
