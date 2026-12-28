import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installTriggers } from '../src/state/triggers';

const session = { touch: vi.fn(), lock: vi.fn(), checkInactivity: vi.fn() };
let win: EventTarget;
let doc: EventTarget;
let cleanup: () => void;

type KeyInit = Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>>;

function keydown(key: string, modifiers: KeyInit = {}): Event {
  const event = Object.assign(new Event('keydown', { cancelable: true }), {
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...modifiers,
  });
  win.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  session.touch.mockReset();
  session.lock.mockReset();
  session.checkInactivity.mockReset();
  win = new EventTarget();
  doc = new EventTarget();
  cleanup = installTriggers(session, win, doc);
});

describe('actividad', () => {
  it.each(['pointerdown', 'wheel'])('%s llama a touch', (type) => {
    win.dispatchEvent(new Event(type));
    expect(session.touch).toHaveBeenCalledTimes(1);
  });

  it('keydown llama a touch sin bloquear ni anular la tecla', () => {
    const event = keydown('a');
    expect(session.touch).toHaveBeenCalledTimes(1);
    expect(session.lock).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it.each(['pointermove', 'mousemove', 'scroll'])('%s no cuenta como actividad', (type) => {
    win.dispatchEvent(new Event(type));
    expect(session.touch).not.toHaveBeenCalled();
  });
});

describe('Cmd+L', () => {
  it.each(['l', 'L'])('con la tecla %s bloquea y anula la acción por defecto', (key) => {
    const event = keydown(key, { metaKey: true });
    expect(session.lock).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each([
    { name: 'l sin Cmd', key: 'l', modifiers: {} },
    { name: 'Ctrl+L', key: 'l', modifiers: { ctrlKey: true } },
    { name: 'Cmd+Ctrl+L', key: 'l', modifiers: { metaKey: true, ctrlKey: true } },
    { name: 'Cmd+Alt+L', key: 'l', modifiers: { metaKey: true, altKey: true } },
    { name: 'Cmd+Shift+L', key: 'l', modifiers: { metaKey: true, shiftKey: true } },
    { name: 'Cmd+K', key: 'k', modifiers: { metaKey: true } },
  ])('$name no bloquea', ({ key, modifiers }) => {
    const event = keydown(key, modifiers);
    expect(session.lock).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('regreso a la ventana', () => {
  it('focus y visibilitychange comprueban la inactividad sin contar como actividad', () => {
    win.dispatchEvent(new Event('focus'));
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(session.checkInactivity).toHaveBeenCalledTimes(2);
    expect(session.touch).not.toHaveBeenCalled();
  });
});

describe('limpieza', () => {
  it('quita todos los listeners', () => {
    cleanup();
    keydown('l', { metaKey: true });
    win.dispatchEvent(new Event('pointerdown'));
    win.dispatchEvent(new Event('wheel'));
    win.dispatchEvent(new Event('focus'));
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(session.touch).not.toHaveBeenCalled();
    expect(session.lock).not.toHaveBeenCalled();
    expect(session.checkInactivity).not.toHaveBeenCalled();
  });
});
