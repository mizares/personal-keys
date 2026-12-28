import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionErrorCode } from '../src/state/session';
import { UnlockedPlaceholder } from '../src/ui/UnlockedPlaceholder';
import { UnlockScreen } from '../src/ui/unlock/UnlockScreen';

type State = Parameters<typeof UnlockScreen>[0]['state'];

const FILE = { name: 'personal.kdbx' };

const ALERTS: [Exclude<SessionErrorCode, 'INVALID_CREDENTIALS'>, string, string][] = [
  ['not-found', 'No se encuentra la bóveda', 'Puede que el archivo se haya movido o borrado. Elige dónde está ahora.'],
  ['INVALID_FILE', 'El archivo no es una bóveda válida', 'Puede estar dañado o a medio sincronizar. Prueba de nuevo o elige otro.'],
  ['UNSUPPORTED_FORMAT', 'Formato no compatible', 'Personal Keys abre bóvedas KDBX 3.1 y 4.'],
  ['permission-denied', 'Sin permiso para leer la bóveda', 'Revisa los permisos del archivo en macOS o elige otro.'],
  ['read-failed', 'No se puede leer la bóveda', 'Comprueba que el archivo esté disponible en este Mac y prueba de nuevo.'],
  ['pick-failed', 'No se pudo elegir el archivo', 'Vuelve a intentarlo.'],
  ['no-vault', 'No hay ninguna bóveda elegida', 'Elige tu archivo de bóveda.'],
  ['UNKNOWN', 'No se puede abrir la bóveda', 'Ha ocurrido un error inesperado. Prueba de nuevo.'],
];

const WRONG_PASSWORD = 'Contraseña incorrecta. Inténtalo de nuevo.';
const EMPTY_ALERT = '<div class="pk-unlock__alert" role="alert"></div>';

function render(state: State): string {
  return renderToStaticMarkup(
    createElement(UnlockScreen, { state, onPick: () => {}, onUnlock: () => {} }),
  );
}

/** The opening tag and text of every button, in document order. */
function buttons(html: string): { tag: string; text: string }[] {
  return [...html.matchAll(/(<button[^>]*>)(.*?)<\/button>/g)].map(([, tag, content]) => ({
    tag: tag!,
    text: content!.replace(/<svg.*?<\/svg>/g, ''),
  }));
}

const labels = (html: string) => buttons(html).map((button) => button.text).filter(Boolean);
const input = (html: string) => html.match(/<input[^>]*>/)?.[0] ?? '';
const disabled = (tag: string) => tag.includes(' disabled=""');

describe('UnlockScreen states', () => {
  it('shows only the brand and footer while loading', () => {
    const html = render({ status: 'loading' });

    expect(html).toContain('Personal Keys</h1>');
    expect(html).toContain('<span>mizares</span>');
    expect(html).toContain(EMPTY_ALERT);
    expect(buttons(html)).toEqual([]);
    expect(input(html)).toBe('');
    expect(html).not.toContain('pk-unlock__vault');
    expect(html).not.toContain('mz-button__spinner');
  });

  it('asks for a vault when there is none', () => {
    const html = render({ status: 'no-vault', error: null });

    expect(html).toContain('Elige tu archivo de bóveda para empezar');
    expect(labels(html)).toEqual(['Elegir bóveda']);
    expect(buttons(html)[0]!.tag).toContain('mz-button--primary');
    expect(input(html)).toBe('');
    expect(html).toContain(EMPTY_ALERT);
  });

  it('shows the file and the password form when locked', () => {
    const html = render({ status: 'locked', file: FILE, error: null });

    expect(html).toContain('<span>personal.kdbx</span>');
    expect(html).toContain('Contraseña maestra</label>');
    expect(labels(html)).toEqual(['Desbloquear', 'Cambiar bóveda']);
    expect(buttons(html).some((button) => disabled(button.tag))).toBe(false);
    expect(disabled(input(html))).toBe(false);
    expect(html).not.toContain('aria-busy');
    expect(html).not.toContain('aria-invalid');
    expect(html).toContain(EMPTY_ALERT);
    expect(html).toContain('<div id="pk-password-message" class="mz-field__help" role="alert"></div>');
  });

  it('keeps the primary button enabled and busy while unlocking', () => {
    const html = render({ status: 'unlocking', file: FILE });
    const [eye, primary, secondary] = buttons(html);

    expect(html).toContain('<span>personal.kdbx</span>');
    expect(labels(html)).toEqual(['Desbloqueando…', 'Cambiar bóveda']);
    expect(primary!.tag).toContain('aria-busy="true"');
    expect(disabled(primary!.tag)).toBe(false);
    expect(disabled(eye!.tag)).toBe(true);
    expect(disabled(secondary!.tag)).toBe(true);
    expect(disabled(input(html))).toBe(true);
    expect(html).toContain('mz-button__spinner');
  });

  it('shows only the alert when the session failed', () => {
    const html = render({ status: 'failed' });

    expect(html).toContain('mz-alert mz-alert--error');
    expect(html).toContain('No se puede abrir la bóveda');
    expect(html).toContain(
      'El bloqueo automático no está disponible. Cierra Personal Keys y vuelve a abrirla.',
    );
    expect(buttons(html)).toEqual([]);
    expect(input(html)).toBe('');
  });

  it('shows the provisional screen when unlocked', () => {
    const html = renderToStaticMarkup(
      createElement(UnlockedPlaceholder, { fileName: FILE.name, onLock: () => {} }),
    );

    expect(html).toContain('<span>personal.kdbx</span>');
    expect(html).toContain('Bóveda desbloqueada');
    expect(labels(html)).toEqual(['Bloquear']);
    expect(html).not.toContain('autofocus');
  });
});

describe('UnlockScreen errors', () => {
  it('puts the wrong password message under the field', () => {
    const html = render({ status: 'locked', file: FILE, error: 'INVALID_CREDENTIALS' });

    expect(input(html)).toContain('aria-invalid="true"');
    expect(input(html)).toContain('aria-describedby="pk-password-message"');
    expect(html.indexOf(WRONG_PASSWORD)).toBeGreaterThan(html.indexOf('<input'));
    expect(html).toContain(EMPTY_ALERT);
  });

  it.each(ALERTS)('shows %s above the field when locked', (error, title, text) => {
    const html = render({ status: 'locked', file: FILE, error });

    expect(html).toContain('mz-alert mz-alert--error');
    expect(html).toContain(title);
    expect(html).toContain(text);
    expect(html.indexOf(text)).toBeLessThan(html.indexOf('<input'));
    expect(html).not.toContain('aria-invalid');
  });

  it.each(ALERTS)('shows %s above the button without a vault', (error, title, text) => {
    const html = render({ status: 'no-vault', error });

    expect(html).toContain(title);
    expect(html).toContain(text);
    expect(html.indexOf(text)).toBeLessThan(html.indexOf('<button'));
  });
});

describe('password field', () => {
  it('is hidden by default and out of reach of system text services', () => {
    const html = render({ status: 'locked', file: FILE, error: null });
    const tag = input(html).toLowerCase();

    expect(tag).toContain('type="password"');
    expect(tag).toContain('autocomplete="off"');
    expect(tag).toContain('autocapitalize="off"');
    expect(tag).toContain('autocorrect="off"');
    expect(tag).toContain('spellcheck="false"');
    expect(tag).not.toContain('value=');
    expect(tag).not.toContain('name=');
    expect(html).toContain('aria-label="Mostrar contraseña"');
  });
});
