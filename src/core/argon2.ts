import { argon2d, argon2id } from 'hash-wasm';
import { CryptoEngine } from 'kdbxweb';
import { VaultError } from './errors';

const ARGON2_TYPE_D = 0;
const ARGON2_VERSION_13 = 0x13;

const impl: CryptoEngine.Argon2Fn = async (
  password,
  salt,
  memory,
  iterations,
  length,
  parallelism,
  type,
  version,
) => {
  // hash-wasm only implements Argon2 v0x13.
  if (version !== ARGON2_VERSION_13) {
    throw new VaultError('UNSUPPORTED_FORMAT');
  }
  const hash = type === ARGON2_TYPE_D ? argon2d : argon2id;
  // kdbxweb already passes `memory` in KiB, the unit hash-wasm expects as `memorySize`.
  const out = await hash({
    password: new Uint8Array(password),
    salt: new Uint8Array(salt),
    iterations,
    parallelism,
    memorySize: memory,
    hashLength: length,
    outputType: 'binary',
  });
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
};

let registered = false;

export function registerArgon2(): void {
  if (registered) return;
  CryptoEngine.setArgon2Impl(impl);
  registered = true;
}
