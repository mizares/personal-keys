import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/**
 * Copies `value` to the system clipboard as a concealed secret: hidden from
 * clipboard managers, excluded from Universal Clipboard and cleared after 20 s
 * if still present. Callers pass `ProtectedValue.getText()` inline.
 */
export async function copy(value: string): Promise<void> {
  await invoke('copy_secret', { value });
}

/** Why the system asked to lock. Diagnostic only: never decides whether to lock. */
export type SystemLockReason = 'sleep' | 'screen-lock' | 'session-switch';

/**
 * Subscribes to the native `system-lock` event (Mac sleep, screen lock, fast
 * user switch) and returns the unsubscribe function.
 *
 * Fail-safe: `cb` runs for ANY `system-lock` event, even with an unknown or
 * malformed payload. The reason is diagnostic; callers must lock regardless.
 */
export async function onSystemLock(
  cb: (reason: SystemLockReason) => void,
): Promise<() => void> {
  return listen<SystemLockReason>('system-lock', (event) => cb(event.payload));
}
