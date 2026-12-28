import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VaultFileError,
  getCurrentVault,
  pickVaultFile,
  readVaultFile,
} from '../src/platform/tauri';
import { readFixture } from './helpers';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

const CODES = ['no-vault', 'not-found', 'permission-denied', 'read-failed', 'pick-failed'] as const;

/** Resolves with the error a rejected call produced. */
async function rejectionOf(call: Promise<unknown>): Promise<VaultFileError> {
  const error = await call.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(VaultFileError);
  return error as VaultFileError;
}

beforeEach(() => {
  invokeMock.mockReset();
});

describe('readVaultFile', () => {
  it('devuelve tal cual una respuesta ArrayBuffer', async () => {
    const buffer = readFixture('kdbx4-argon2id.kdbx');
    invokeMock.mockResolvedValue(buffer);
    await expect(readVaultFile()).resolves.toBe(buffer);
  });

  it('convierte una respuesta number[] en los mismos bytes', async () => {
    const buffer = readFixture('kdbx4-argon2id.kdbx');
    invokeMock.mockResolvedValue(Array.from(new Uint8Array(buffer)));
    const result = await readVaultFile();
    expect(result).toBeInstanceOf(ArrayBuffer);
    expect(new Uint8Array(result)).toEqual(new Uint8Array(buffer));
  });
});

describe.each([
  { name: 'readVaultFile', call: readVaultFile, fallback: 'read-failed' },
  { name: 'getCurrentVault', call: getCurrentVault, fallback: 'read-failed' },
  { name: 'pickVaultFile', call: pickVaultFile, fallback: 'pick-failed' },
])('errores de $name', ({ call, fallback }) => {
  it.each(CODES)('convierte el código %s en VaultFileError', async (code) => {
    invokeMock.mockRejectedValue(code);
    const error = await rejectionOf(call());
    expect(error.code).toBe(code);
  });

  it.each([
    '/Users/test/vault.kdbx: denied',
    new Error('/Users/test/vault.kdbx: denied'),
    undefined,
  ])('sustituye un rechazo desconocido (%s) sin reenviar su texto', async (rejection) => {
    invokeMock.mockRejectedValue(rejection);
    const error = await rejectionOf(call());
    expect(error.code).toBe(fallback);
    expect(error.message).toBe(fallback);
    expect(error.cause).toBeUndefined();
  });
});

describe('selección y bóveda actual', () => {
  it('pickVaultFile devuelve null al cancelar', async () => {
    invokeMock.mockResolvedValue(null);
    await expect(pickVaultFile()).resolves.toBeNull();
  });

  it('devuelven el nombre recibido', async () => {
    invokeMock.mockResolvedValue({ name: 'vault.kdbx' });
    await expect(pickVaultFile()).resolves.toEqual({ name: 'vault.kdbx' });
    await expect(getCurrentVault()).resolves.toEqual({ name: 'vault.kdbx' });
  });

  it('ninguna función envía argumentos a invoke', async () => {
    invokeMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce([]);
    await pickVaultFile();
    await getCurrentVault();
    await readVaultFile();
    expect(invokeMock.mock.calls).toEqual([
      ['pick_vault_file'],
      ['current_vault'],
      ['read_vault_file'],
    ]);
  });
});
