import { describe, expect, it } from 'vitest';
import { registerArgon2 } from '../src/core/argon2';
import { VaultError } from '../src/core/errors';
import { openVault } from '../src/core/vault';
import type { KdfKind, VaultMeta } from '../src/core/types';
import { PASSWORD, openFixture, pw, readFixture } from './helpers';

const FIXTURES: { file: string; kdbxVersion: VaultMeta['kdbxVersion']; kdf: KdfKind }[] = [
  { file: 'kdbx31-aes.kdbx', kdbxVersion: '3.1', kdf: 'aes' },
  { file: 'kdbx4-argon2d.kdbx', kdbxVersion: '4.0', kdf: 'argon2d' },
  { file: 'kdbx4-argon2id.kdbx', kdbxVersion: '4.0', kdf: 'argon2id' },
];

describe.each(FIXTURES)('openVault $file', ({ file, kdbxVersion, kdf }) => {
  it('abre y devuelve la meta esperada', async () => {
    const vault = await openFixture(file);
    expect(vault.meta.kdbxVersion).toBe(kdbxVersion);
    expect(vault.meta.kdf).toBe(kdf);
    expect(vault.meta.name).toBe(file.replace('.kdbx', ''));
  });

  it('lee la entrada conocida', async () => {
    const { db } = await openFixture(file);
    const entry = db.getDefaultGroup().groups[0].entries[0];
    expect(entry.fields.get('Title')).toBe('Entrada A1');
    expect(entry.fields.get('UserName')).toBe('usuario-a1');
    const password = entry.fields.get('Password');
    const token = entry.fields.get('token');
    expect(typeof password).not.toBe('string');
    expect(typeof token).not.toBe('string');
    // getText solo en tests: core nunca lo usa
    expect((password as { getText(): string }).getText()).toBe('secreto-a1');
    expect((token as { getText(): string }).getText()).toBe('valor-token');
  });

  it('contraseña incorrecta → INVALID_CREDENTIALS', async () => {
    await expect(openFixture(file, 'incorrecta')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('archivo truncado → INVALID_FILE', async () => {
    // 100 bytes: la cabecera queda cortada
    const data = readFixture(file).slice(0, 100);
    await expect(openVault(data, pw(PASSWORD))).rejects.toMatchObject({
      code: 'INVALID_FILE',
    });
  });

  it('el mensaje de error no contiene la contraseña', async () => {
    const secret = 'secreto-unico-xyz';
    try {
      await openFixture(file, secret);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(VaultError);
      expect((e as Error).message).not.toContain(secret);
      expect((e as Error).message).toBe('INVALID_CREDENTIALS');
    }
  });
});

describe('openVault casos generales', () => {
  it('bytes aleatorios → INVALID_FILE', async () => {
    const random = new Uint8Array(512);
    for (let i = 0; i < random.length; i++) random[i] = (i * 31 + 7) % 256;
    await expect(openVault(random.buffer, pw(PASSWORD))).rejects.toMatchObject({
      code: 'INVALID_FILE',
    });
  });

  it('registerArgon2 llamado dos veces sigue abriendo', async () => {
    registerArgon2();
    registerArgon2();
    const vault = await openFixture('kdbx4-argon2id.kdbx');
    expect(vault.meta.kdf).toBe('argon2id');
  });
});
