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

/** The current vault as the frontend sees it: the file name only, never its path. */
export type VaultFile = { name: string };

const VAULT_FILE_ERROR_CODES = [
  'no-vault',
  'not-found',
  'permission-denied',
  'read-failed',
  'pick-failed',
] as const;

export type VaultFileErrorCode = (typeof VAULT_FILE_ERROR_CODES)[number];

/** Failure of a vault file function, carrying one fixed code and no other detail. */
export class VaultFileError extends Error {
  constructor(readonly code: VaultFileErrorCode) {
    super(code);
    this.name = 'VaultFileError';
  }
}

/** Invokes a vault file command; unknown rejections become `fallback`, without their text. */
async function invokeVaultFile<T>(command: string, fallback: VaultFileErrorCode): Promise<T> {
  try {
    return await invoke<T>(command);
  } catch (error) {
    throw new VaultFileError(VAULT_FILE_ERROR_CODES.find((code) => code === error) ?? fallback);
  }
}

/**
 * Opens the native picker for a `.kdbx` file. The selected file becomes the
 * current vault and is remembered across launches. Returns `null` on cancel,
 * leaving the current vault unchanged.
 */
export async function pickVaultFile(): Promise<VaultFile | null> {
  return invokeVaultFile<VaultFile | null>('pick_vault_file', 'pick-failed');
}

/**
 * The current vault (remembered from the last launch or picked in this session),
 * or `null`. Does not touch the vault file.
 */
export async function getCurrentVault(): Promise<VaultFile | null> {
  return invokeVaultFile<VaultFile | null>('current_vault', 'read-failed');
}

/**
 * Reads the encrypted bytes of the current vault from disk, without caching.
 *
 * The response is normalized: under the production CSP Tauri falls back from
 * `ipc:` fetch to `postMessage`, which delivers raw bytes as a `number[]`.
 */
export async function readVaultFile(): Promise<ArrayBuffer> {
  const bytes = await invokeVaultFile<ArrayBuffer | number[]>('read_vault_file', 'read-failed');
  return bytes instanceof ArrayBuffer ? bytes : new Uint8Array(bytes).buffer;
}

const OPEN_URL_ERROR_CODES = ['unsupported-url', 'open-failed'] as const;

export type OpenUrlErrorCode = (typeof OPEN_URL_ERROR_CODES)[number];

/** Failure of `openUrl`, carrying one fixed code and no other detail (never the URL). */
export class OpenUrlError extends Error {
  constructor(readonly code: OpenUrlErrorCode) {
    super(code);
    this.name = 'OpenUrlError';
  }
}

/**
 * Opens `url` in the default browser and resolves when macOS accepts it. Only
 * absolute `http`/`https` URLs with a host are opened; Rust enforces it.
 */
export async function openUrl(url: string): Promise<void> {
  try {
    await invoke('open_url', { url });
  } catch (error) {
    throw new OpenUrlError(OPEN_URL_ERROR_CODES.find((code) => code === error) ?? 'open-failed');
  }
}
