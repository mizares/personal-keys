import { Kdbx, ProtectedValue } from 'kdbxweb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VaultError } from '../src/core/errors';
import type { OpenedVault } from '../src/core/types';
import { openVault } from '../src/core/vault';
import {
  VaultFileError,
  getCurrentVault,
  onSystemLock,
  pickVaultFile,
  readVaultFile,
  type SystemLockReason,
  type VaultFile,
} from '../src/platform/tauri';
import { INACTIVITY_MS } from '../src/state/inactivity';
import { createSession, type Session, type SessionState } from '../src/state/session';
import { PASSWORD, openFixture, readFixture } from './helpers';

vi.mock('../src/platform/tauri', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/platform/tauri')>()),
  getCurrentVault: vi.fn(),
  onSystemLock: vi.fn(),
  pickVaultFile: vi.fn(),
  readVaultFile: vi.fn(),
}));

vi.mock('../src/core/vault', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/core/vault')>();
  return { ...original, openVault: vi.fn(original.openVault) };
});

const currentMock = vi.mocked(getCurrentVault);
const subscribeMock = vi.mocked(onSystemLock);
const pickMock = vi.mocked(pickVaultFile);
const readMock = vi.mocked(readVaultFile);
const openMock = vi.mocked(openVault);

// AES-KDF con pocas rondas: el más rápido. Las lecturas usan el de estructura.
const FIXTURE = 'kdbx31-aes.kdbx';
const FILE: VaultFile = { name: FIXTURE };
const OTHER: VaultFile = { name: 'other.kdbx' };

let systemLock: (reason: SystemLockReason) => void;

/** A promise the test settles by hand, to order the races. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function lockedSession(): Promise<Session> {
  const session = createSession();
  await session.start();
  return session;
}

async function unlockedSession(): Promise<Session> {
  const session = await lockedSession();
  await session.unlock(PASSWORD);
  expect(session.getState().status).toBe('unlocked');
  return session;
}

function recordStates(session: Session): SessionState[] {
  const states = [session.getState()];
  session.subscribe(() => states.push(session.getState()));
  return states;
}

function expectNoReads(session: Session): void {
  expect(session.groupTree()).toBeNull();
  expect(session.entries('any')).toBeNull();
  expect(session.entry('any')).toBeNull();
  expect(session.search('entrada')).toBeNull();
  expect(session.customIcon('any')).toBeNull();
}

const LOCKED: SessionState = { status: 'locked', file: FILE, error: null };

beforeEach(() => {
  vi.useFakeTimers();
  currentMock.mockReset().mockResolvedValue(FILE);
  subscribeMock.mockReset().mockImplementation(async (cb) => {
    systemLock = cb;
    return () => {};
  });
  pickMock.mockReset().mockResolvedValue(null);
  readMock.mockReset().mockImplementation(async () => readFixture(FIXTURE));
  openMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('arranque', () => {
  it('empieza en loading y termina en locked', async () => {
    const session = createSession();
    expect(session.getState()).toEqual({ status: 'loading' });
    await session.start();
    expect(session.getState()).toEqual(LOCKED);
  });

  it('se suscribe al bloqueo antes de pedir la bóveda actual', async () => {
    const subscription = deferred<() => void>();
    subscribeMock.mockReturnValue(subscription.promise);
    const session = createSession();
    const started = session.start();
    expect(subscribeMock).toHaveBeenCalledTimes(1);
    expect(currentMock).not.toHaveBeenCalled();
    subscription.resolve(() => {});
    await started;
    expect(currentMock).toHaveBeenCalledTimes(1);
  });

  it('sin bóveda recordada termina en no-vault', async () => {
    currentMock.mockResolvedValue(null);
    const session = await lockedSession();
    expect(session.getState()).toEqual({ status: 'no-vault', error: null });
  });

  it.each([
    { rejection: new VaultFileError('read-failed'), code: 'read-failed' },
    { rejection: new Error('/Users/test/vault.kdbx'), code: 'UNKNOWN' },
  ])('si falla la bóveda actual termina en no-vault con $code', async ({ rejection, code }) => {
    currentMock.mockRejectedValue(rejection);
    const session = await lockedSession();
    expect(session.getState()).toEqual({ status: 'no-vault', error: code });
  });

  it('si falla la suscripción termina en failed y no se puede hacer nada', async () => {
    subscribeMock.mockRejectedValue(new Error('denied'));
    const session = await lockedSession();
    expect(session.getState()).toEqual({ status: 'failed' });
    await session.unlock(PASSWORD);
    await session.pick();
    session.lock();
    expect(session.getState()).toEqual({ status: 'failed' });
    expect(currentMock).not.toHaveBeenCalled();
    expect(readMock).not.toHaveBeenCalled();
    expect(pickMock).not.toHaveBeenCalled();
  });

  it('un segundo start no hace nada', async () => {
    const session = createSession();
    await Promise.all([session.start(), session.start()]);
    await session.start();
    expect(subscribeMock).toHaveBeenCalledTimes(1);
    expect(currentMock).toHaveBeenCalledTimes(1);
  });

  it('unlock y pick no hacen nada durante la carga', async () => {
    const session = createSession();
    await session.unlock(PASSWORD);
    await session.pick();
    expect(session.getState()).toEqual({ status: 'loading' });
    expect(readMock).not.toHaveBeenCalled();
    expect(pickMock).not.toHaveBeenCalled();
  });
});

describe('selección', () => {
  it('desde no-vault, un archivo lleva a locked', async () => {
    currentMock.mockResolvedValue(null);
    pickMock.mockResolvedValue(OTHER);
    const session = await lockedSession();
    await session.pick();
    expect(session.getState()).toEqual({ status: 'locked', file: OTHER, error: null });
  });

  it('elegir un archivo borra el error anterior', async () => {
    readMock.mockRejectedValueOnce(new VaultFileError('not-found'));
    pickMock.mockResolvedValue(OTHER);
    const session = await lockedSession();
    await session.unlock(PASSWORD);
    await session.pick();
    expect(session.getState()).toEqual({ status: 'locked', file: OTHER, error: null });
  });

  it('cancelar no cambia el estado', async () => {
    const session = await lockedSession();
    const before = session.getState();
    await session.pick();
    expect(session.getState()).toBe(before);
  });

  it.each([
    { current: FILE, status: 'locked' },
    { current: null, status: 'no-vault' },
  ])('un fallo conserva $status con el código', async ({ current, status }) => {
    currentMock.mockResolvedValue(current);
    pickMock.mockRejectedValue(new VaultFileError('pick-failed'));
    const session = await lockedSession();
    await session.pick();
    expect(session.getState()).toMatchObject({ status, error: 'pick-failed' });
  });

  it('no hace nada desde unlocked', async () => {
    const session = await unlockedSession();
    await session.pick();
    expect(pickMock).not.toHaveBeenCalled();
    expect(session.getState().status).toBe('unlocked');
  });
});

describe('desbloqueo', () => {
  it('abre el fixture y permite las lecturas', async () => {
    readMock.mockResolvedValue(readFixture('kdbx4-structure.kdbx'));
    const session = await lockedSession();
    const states = recordStates(session);
    await session.unlock(PASSWORD);
    expect(states.map((s) => s.status)).toEqual(['locked', 'unlocking', 'unlocked']);
    expect(session.getState()).toMatchObject({
      file: FILE,
      meta: { name: 'kdbx4-structure', kdbxVersion: '4.1', kdf: 'argon2id' },
    });
    const root = session.groupTree()!;
    expect(root.name).toBe('Raíz');
    const groupA = root.children.find((group) => group.name === 'Grupo A')!;
    const [summary] = session.entries(groupA.id)!;
    expect(summary.title).toBe('Entrada completa');
    expect(session.entry(summary.id)?.id).toBe(summary.id);
    expect(session.search('completa')!.map((s) => s.id)).toContain(summary.id);
    const subgroup = groupA.children[0];
    const icon = session.entries(subgroup.id)![0].icon;
    expect(icon.kind).toBe('custom');
    if (icon.kind === 'custom') expect(session.customIcon(icon.id)!.length).toBeGreaterThan(0);
  });

  it('getState devuelve la misma referencia entre cambios', async () => {
    const session = await unlockedSession();
    expect(session.getState()).toBe(session.getState());
  });

  it('contraseña incorrecta → locked con INVALID_CREDENTIALS', async () => {
    const session = await lockedSession();
    await session.unlock('incorrecta');
    expect(session.getState()).toEqual({ ...LOCKED, error: 'INVALID_CREDENTIALS' });
    expectNoReads(session);
  });

  it.each(['no-vault', 'not-found', 'permission-denied', 'read-failed', 'pick-failed'] as const)(
    'error de lectura %s → locked con ese código',
    async (code) => {
      readMock.mockRejectedValue(new VaultFileError(code));
      const session = await lockedSession();
      await session.unlock(PASSWORD);
      expect(session.getState()).toEqual({ ...LOCKED, error: code });
      expect(openMock).not.toHaveBeenCalled();
    },
  );

  it.each(['INVALID_FILE', 'UNSUPPORTED_FORMAT'] as const)(
    'error de apertura %s → locked con ese código',
    async (code) => {
      openMock.mockRejectedValueOnce(new VaultError(code));
      const session = await lockedSession();
      await session.unlock(PASSWORD);
      expect(session.getState()).toEqual({ ...LOCKED, error: code });
    },
  );

  it('una excepción desconocida se convierte en UNKNOWN sin su texto', async () => {
    openMock.mockRejectedValueOnce(new Error('texto-interno'));
    const session = await lockedSession();
    await session.unlock(PASSWORD);
    expect(session.getState()).toEqual({ ...LOCKED, error: 'UNKNOWN' });
    expect(JSON.stringify(session.getState())).not.toContain('texto-interno');
  });

  it('lee el archivo del disco en cada intento', async () => {
    const session = await lockedSession();
    await session.unlock('incorrecta');
    await session.unlock(PASSWORD);
    session.lock();
    await session.unlock(PASSWORD);
    expect(readMock).toHaveBeenCalledTimes(3);
  });

  it('no hace nada si no está en locked', async () => {
    const read = deferred<ArrayBuffer>();
    readMock.mockReturnValueOnce(read.promise);
    const session = await lockedSession();
    const first = session.unlock(PASSWORD);
    await session.unlock(PASSWORD);
    await session.pick();
    expect(readMock).toHaveBeenCalledTimes(1);
    expect(pickMock).not.toHaveBeenCalled();
    read.resolve(readFixture(FIXTURE));
    await first;
    await session.unlock(PASSWORD);
    expect(readMock).toHaveBeenCalledTimes(1);
  });
});

describe('carreras', () => {
  let opened: OpenedVault;

  beforeEach(async () => {
    opened = await openFixture(FIXTURE);
    openMock.mockClear(); // openFixture también pasa por el openVault espiado
  });

  it.each(['resuelta', 'rechazada'])(
    'bloqueo durante la lectura (%s): no se descifra ni cambia el estado',
    async (outcome) => {
      const read = deferred<ArrayBuffer>();
      readMock.mockReturnValueOnce(read.promise);
      const session = await lockedSession();
      const unlocking = session.unlock(PASSWORD);
      session.lock();
      const after = session.getState();
      expect(after).toEqual(LOCKED);
      if (outcome === 'resuelta') read.resolve(readFixture(FIXTURE));
      else read.reject(new VaultFileError('read-failed'));
      await unlocking;
      expect(openMock).not.toHaveBeenCalled();
      expect(session.getState()).toBe(after);
      expectNoReads(session);
    },
  );

  it.each(['resuelto', 'rechazado'])(
    'bloqueo durante el descifrado (%s): el resultado se descarta',
    async (outcome) => {
      const open = deferred<OpenedVault>();
      openMock.mockReturnValueOnce(open.promise);
      const session = await lockedSession();
      const unlocking = session.unlock(PASSWORD);
      await vi.waitFor(() => expect(openMock).toHaveBeenCalled());
      systemLock('sleep');
      const after = session.getState();
      expect(after).toEqual(LOCKED);
      if (outcome === 'resuelto') open.resolve(opened);
      else open.reject(new VaultError('INVALID_CREDENTIALS'));
      await unlocking;
      expect(session.getState()).toBe(after);
      expectNoReads(session);
    },
  );

  it.each(['resuelto', 'rechazado'])(
    'un segundo desbloqueo gana al primero, que termina después (%s)',
    async (outcome) => {
      const first = deferred<OpenedVault>();
      openMock.mockReturnValueOnce(first.promise);
      const session = await lockedSession();
      const stale = session.unlock(PASSWORD);
      await vi.waitFor(() => expect(openMock).toHaveBeenCalled());
      session.lock();
      await session.unlock(PASSWORD);
      const after = session.getState();
      expect(after.status).toBe('unlocked');
      if (outcome === 'resuelto') first.resolve(opened);
      else first.reject(new VaultError('INVALID_CREDENTIALS'));
      await stale;
      expect(session.getState()).toBe(after);
      expect(session.groupTree()).not.toBeNull();
    },
  );

  it('una selección resuelta durante un desbloqueo lo invalida', async () => {
    const pick = deferred<VaultFile | null>();
    const open = deferred<OpenedVault>();
    pickMock.mockReturnValueOnce(pick.promise);
    openMock.mockReturnValueOnce(open.promise);
    const session = await lockedSession();
    const picking = session.pick();
    const unlocking = session.unlock(PASSWORD);
    await vi.waitFor(() => expect(openMock).toHaveBeenCalled());
    pick.resolve(OTHER);
    await picking;
    const after = session.getState();
    expect(after).toEqual({ status: 'locked', file: OTHER, error: null });
    open.resolve(opened);
    await unlocking;
    expect(session.getState()).toBe(after);
    expectNoReads(session);
  });

  it('una selección resuelta tras desbloquear descarta la bóveda', async () => {
    const pick = deferred<VaultFile | null>();
    pickMock.mockReturnValueOnce(pick.promise);
    const session = await lockedSession();
    const picking = session.pick();
    await session.unlock(PASSWORD);
    pick.resolve(OTHER);
    await picking;
    expect(session.getState()).toEqual({ status: 'locked', file: OTHER, error: null });
    expectNoReads(session);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['cancelada', 'fallida'])(
    'una selección %s durante un desbloqueo no lo interrumpe',
    async (outcome) => {
      const pick = deferred<VaultFile | null>();
      pickMock.mockReturnValueOnce(pick.promise);
      const session = await lockedSession();
      const picking = session.pick();
      const unlocking = session.unlock(PASSWORD);
      if (outcome === 'cancelada') pick.resolve(null);
      else pick.reject(new VaultFileError('pick-failed'));
      await picking;
      await unlocking;
      expect(session.getState().status).toBe('unlocked');
    },
  );
});

describe('bloqueo', () => {
  it('el estado ya es locked cuando lock() retorna y las lecturas devuelven null', async () => {
    const session = await unlockedSession();
    session.lock();
    expect(session.getState()).toEqual(LOCKED);
    expectNoReads(session);
  });

  it.each(['sleep', 'screen-lock', 'session-switch', 'motivo-desconocido', undefined])(
    'un evento system-lock con motivo %s bloquea',
    async (reason) => {
      const session = await unlockedSession();
      systemLock(reason as SystemLockReason);
      expect(session.getState()).toEqual(LOCKED);
    },
  );

  it('un suscriptor que lanza no lo impide ni silencia a los demás', async () => {
    const session = await unlockedSession();
    const seen: string[] = [];
    session.subscribe(() => {
      throw new Error('subscriber');
    });
    session.subscribe(() => seen.push(session.getState().status));
    expect(() => session.lock()).not.toThrow();
    expect(seen).toEqual(['locked']);
    expectNoReads(session);
  });

  it('cancelar la suscripción deja de avisar', async () => {
    const session = await unlockedSession();
    const listener = vi.fn();
    session.subscribe(listener)();
    session.lock();
    expect(listener).not.toHaveBeenCalled();
  });

  it('no hace nada si no hay desbloqueo en curso ni bóveda abierta', async () => {
    const session = await lockedSession();
    const before = session.getState();
    const listener = vi.fn();
    session.subscribe(listener);
    session.lock();
    systemLock('sleep');
    expect(session.getState()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('contenido del estado', () => {
  it('ningún estado contiene la bóveda ni la contraseña', async () => {
    const session = createSession();
    const states = recordStates(session);
    await session.start();
    await session.unlock('incorrecta');
    await session.unlock(PASSWORD);
    session.lock();

    const visit = (value: unknown): void => {
      expect(value).not.toBeInstanceOf(Kdbx);
      expect(value).not.toBeInstanceOf(ProtectedValue);
      if (typeof value === 'string') {
        expect(value).not.toContain(PASSWORD);
        expect(value).not.toContain('incorrecta');
      }
      if (value && typeof value === 'object') {
        expect(value).not.toHaveProperty('db');
        Object.values(value).forEach(visit);
      }
    };
    expect(states.map((s) => s.status)).toContain('unlocked');
    states.forEach(visit);
  });
});

describe('inactividad', () => {
  it('bloquea a los 5 min desde que se desbloquea', async () => {
    const session = await unlockedSession();
    vi.advanceTimersByTime(INACTIVITY_MS - 1);
    expect(session.getState().status).toBe('unlocked');
    vi.advanceTimersByTime(1);
    expect(session.getState()).toEqual(LOCKED);
    expectNoReads(session);
  });

  it('touch extiende el plazo y checkInactivity no', async () => {
    const session = await unlockedSession();
    vi.advanceTimersByTime(INACTIVITY_MS - 1000);
    session.touch();
    vi.advanceTimersByTime(INACTIVITY_MS - 1000);
    session.checkInactivity();
    expect(session.getState().status).toBe('unlocked');
    vi.advanceTimersByTime(1000);
    expect(session.getState()).toEqual(LOCKED);
  });

  it.each(['touch', 'checkInactivity'] as const)(
    '%s tras el plazo, con el timer retrasado, bloquea',
    async (method) => {
      const session = await unlockedSession();
      vi.setSystemTime(Date.now() + INACTIVITY_MS);
      session[method]();
      expect(session.getState()).toEqual(LOCKED);
    },
  );

  it('el timer se desarma al bloquear', async () => {
    const session = await unlockedSession();
    session.lock();
    expect(vi.getTimerCount()).toBe(0);
  });
});
