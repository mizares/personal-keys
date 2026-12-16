import { invoke } from '@tauri-apps/api/core';

/**
 * Copies `value` to the system clipboard as a concealed secret: hidden from
 * clipboard managers, excluded from Universal Clipboard and cleared after 20 s
 * if still present. Callers pass `ProtectedValue.getText()` inline.
 */
export async function copy(value: string): Promise<void> {
  await invoke('copy_secret', { value });
}
