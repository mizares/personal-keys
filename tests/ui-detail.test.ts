import { ProtectedValue } from 'kdbxweb';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EntryDetail as Entry, FieldValue } from '../src/core/types';
import { ActionNotice } from '../src/ui/main/ActionNotice';
import {
  dateTexts,
  detailFields,
  expiredText,
  formatDate,
  openableUrl,
  type DetailField,
} from '../src/ui/main/detail';
import { EntryDetail } from '../src/ui/main/EntryDetail';
import { Field } from '../src/ui/main/Field';

const plain = (text: string): FieldValue => ({ protected: false, text });
const secret = (text: string): FieldValue => ({
  protected: true,
  value: ProtectedValue.fromString(text),
});

function entry(extra: Partial<Entry> = {}): Entry {
  return {
    id: 'uno',
    groupId: 'banca',
    icon: { kind: 'standard', index: 0, name: 'Key' },
    title: plain('Banco'),
    username: plain(''),
    password: plain(''),
    url: plain(''),
    notes: plain(''),
    customFields: [],
    tags: [],
    created: new Date(0),
    modified: new Date(0),
    expires: null,
    ...extra,
  };
}

const done = async () => {};
const nothing = () => {};

function renderDetail(value: Entry): string {
  return renderToStaticMarkup(
    createElement(EntryDetail, {
      entry: value,
      path: 'Banca',
      customIcon: () => null,
      copy: done,
      openUrl: done,
    }),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('no leaks', () => {
  it('neither decrypts nor renders a hidden value', () => {
    const value = entry({
      title: secret('zz-title'),
      username: secret('zz-user'),
      password: secret('zz-password'),
      url: secret('https://zz-url.test'),
      notes: secret('zz-notes'),
      customFields: [{ name: 'PIN', value: secret('zz-pin') }],
    });
    const getText = vi.spyOn(ProtectedValue.prototype, 'getText');
    const html = renderDetail(value);

    expect(html).not.toContain('zz-');
    expect(getText).not.toHaveBeenCalled();
    expect(html.match(/aria-label="Oculto">••••••••••</g)).toHaveLength(6);
    expect(html).not.toContain('Abrir en el navegador');
  });

  it('hides a password that the file does not protect', () => {
    const getText = vi.spyOn(ProtectedValue.prototype, 'getText');
    const html = renderDetail(entry({ password: plain('zz-password') }));

    expect(html).not.toContain('zz-');
    expect(html).toContain('aria-label="Oculto">••••••••••<');
    expect(getText).not.toHaveBeenCalled();
  });
});

describe('detailFields', () => {
  const keys = (fields: DetailField[]) => fields.map((field) => field.key);

  it('leaves out empty fields, plain and protected, without decrypting', () => {
    const value = entry({
      title: secret(''),
      password: secret(''),
      notes: secret(''),
      customFields: [
        { name: 'a', value: plain('') },
        { name: 'b', value: secret('') },
      ],
    });
    const getText = vi.spyOn(ProtectedValue.prototype, 'getText');

    expect(detailFields(value)).toEqual({ main: [], custom: [] });
    expect(getText).not.toHaveBeenCalled();
  });

  it('keeps the order, with a protected title first', () => {
    const all = { username: plain('u'), password: plain('p'), url: plain('x'), notes: plain('n') };

    expect(keys(detailFields(entry({ ...all, title: secret('t') })).main)).toEqual([
      'title',
      'username',
      'password',
      'url',
      'notes',
    ]);
    expect(keys(detailFields(entry(all)).main)).not.toContain('title');
  });

  it('keys custom fields by position, even with repeated or standard names', () => {
    const { custom } = detailFields(
      entry({
        customFields: ['password', 'PIN', 'PIN'].map((name) => ({ name, value: plain('1') })),
      }),
    );

    expect(keys(custom)).toEqual(['custom-0', 'custom-1', 'custom-2']);
  });

  it('gives each field its notice and accessible names', () => {
    const { main, custom } = detailFields(
      entry({
        title: secret('t'),
        username: plain('u'),
        password: plain('p'),
        url: plain('x'),
        notes: secret('n'),
        customFields: [{ name: 'PIN', value: plain('1') }],
      }),
    );
    const fields = [...main, ...custom];

    expect(fields.map((field) => field.copy?.notice)).toEqual([
      'Título copiado.',
      'Usuario copiado.',
      'Contraseña copiada.',
      'URL copiada.',
      'Notas copiadas.',
      'Campo «PIN» copiado.',
    ]);
    expect(fields.map((field) => field.copy?.label)).toEqual([
      'Copiar título',
      'Copiar usuario',
      'Copiar contraseña',
      'Copiar URL',
      'Copiar notas',
      'Copiar PIN',
    ]);
    expect(fields.map((field) => field.revealLabel)).toEqual(
      ['el título', 'el usuario', 'la contraseña', 'la URL', 'las notas', 'PIN'].map(
        (name) => `Mantén pulsado para mostrar ${name}`,
      ),
    );
  });
});

describe('openableUrl', () => {
  it.each(['http://example.com', 'https://example.com:8443/a?b#c', 'HTTPS://example.com'])(
    'opens %s',
    (url) => {
      expect(openableUrl(url)).toBe(url);
    },
  );

  it.each([
    'file:///Applications/Calculator.app',
    'cmd://calc',
    'javascript:alert(1)',
    'ejemplo.test',
    'https://',
    '',
  ])('does not open %j', (url) => {
    expect(openableUrl(url)).toBeNull();
  });
});

describe('dates', () => {
  const now = new Date(2026, 11, 28, 12);
  const before = new Date(2024, 8, 30);
  const after = new Date(2027, 5, 1);

  it('writes them in Spanish', () => {
    expect(formatDate(before)).toBe('30 sep 2024');
    expect(formatDate(new Date(2021, 2, 3))).toBe('3 mar 2021');
  });

  it('warns about an expiry that is not after now', () => {
    expect(expiredText(before, now)).toBe('Caducó el 30 sep 2024.');
    expect(expiredText(now, now)).toBe('Caducó el 28 dic 2026.');
    expect(expiredText(after, now)).toBeNull();
    expect(expiredText(null, now)).toBeNull();
    expect(expiredText(new Date(0), now)).toBeNull();
  });

  it('lists the dates there are, and the expiry only while pending', () => {
    const dates = { created: new Date(2021, 2, 3), modified: new Date(2026, 10, 14) };

    expect(dateTexts({ ...dates, expires: after }, now)).toEqual([
      'Creada el 3 mar 2021',
      'Modificada el 14 nov 2026',
      'Caduca el 1 jun 2027',
    ]);
    expect(dateTexts({ ...dates, expires: before }, now)).toHaveLength(2);
    expect(dateTexts({ ...dates, expires: now }, now)).toHaveLength(2);
    expect(dateTexts({ created: new Date(0), modified: new Date(0), expires: null }, now)).toEqual(
      [],
    );
  });
});

describe('Field', () => {
  function render(value: Partial<Entry>, state: { revealed?: boolean; copied?: boolean } = {}) {
    const { main, custom } = detailFields(entry(value));
    return renderToStaticMarkup(
      createElement(Field, {
        field: [...main, ...custom][0]!,
        revealed: false,
        copied: false,
        hold: {},
        copy: done,
        onCopy: nothing,
        openUrl: done,
        onOpen: nothing,
        ...state,
      }),
    );
  }

  const names = (html: string) =>
    [...html.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map((match) => match[1]);

  it('always draws ten dots, whatever the length', () => {
    for (const length of [1, 40]) {
      expect(render({ password: secret('x'.repeat(length)) })).toContain('>••••••••••<');
    }
  });

  it('shows the value only when revealed, keeping the name of the eye button', () => {
    const value = { password: secret('zz-password') };
    const hidden = render(value);
    const revealed = render(value, { revealed: true });

    expect(names(hidden)).toEqual([
      'Mantén pulsado para mostrar la contraseña',
      'Copiar contraseña',
    ]);
    expect(names(revealed)).toEqual(names(hidden));
    expect(revealed).toContain('<dd class="is-code is-locked">zz-password</dd>');
    expect(revealed).not.toContain('Oculto');
  });

  it('turns the copy button into a check once copied', () => {
    const html = render({ username: plain('lucia') }, { copied: true });

    expect(names(html)).toEqual(['Copiado']);
    expect(html).toContain('mz-icon-button is-done');
  });

  it('offers to open a web URL, and only to copy the others', () => {
    const web = render({ url: plain('https://example.com') });

    expect(names(web)).toEqual(['Abrir en el navegador', 'Copiar URL']);
    expect(web).not.toContain('<a ');
    expect(names(render({ url: plain('file:///tmp') }))).toEqual(['Copiar URL']);
  });

  it('leaves plain notes selectable and without buttons', () => {
    const html = render({ notes: plain('nota') });

    expect(names(html)).toEqual([]);
    expect(html).toContain('<dd class="is-notes">nota</dd>');
  });

  it('reveals and copies protected notes', () => {
    const html = render({ notes: secret('nota') });

    expect(names(html)).toEqual(['Mantén pulsado para mostrar las notas', 'Copiar notas']);
    expect(html).toContain('is-locked');
  });

  it('uses monospace for protected custom fields only', () => {
    const field = (value: FieldValue) =>
      render({ customFields: [{ name: 'PIN', value }] }, { revealed: true });

    expect(field(secret('1234'))).toContain('is-code');
    expect(field(plain('1234'))).not.toContain('is-code');
  });
});

describe('EntryDetail', () => {
  it('warns about an expired entry', () => {
    const html = renderDetail(entry({ expires: new Date(2024, 8, 30) }));

    expect(html).toContain('>Entrada caducada<');
    expect(html).toContain('>Caducó el 30 sep 2024.<');
    expect(html).not.toContain('Caduca el');
    expect(renderDetail(entry())).not.toContain('Entrada caducada');
  });

  it('names a protected or empty title in the header', () => {
    expect(renderDetail(entry({ title: secret('t') }))).toContain('<h1>Título protegido</h1>');
    expect(renderDetail(entry({ title: plain('') }))).toContain('<h1>Sin título</h1>');
  });

  it('renders no empty block', () => {
    const html = renderDetail(entry());

    for (const absent of ['pk-fields', 'pk-section', 'pk-tags', 'pk-dates']) {
      expect(html).not.toContain(absent);
    }
  });

  it('keeps both live regions mounted without a notice', () => {
    const html = renderDetail(entry());

    expect(html).toContain('<div role="status"></div><div role="alert"></div>');
    expect(html).not.toContain('has-toast');
  });

  it('escapes every value', () => {
    const html = renderDetail(
      entry({
        title: plain('<b>t'),
        username: plain('<b>u'),
        notes: plain('<b>n'),
        customFields: [{ name: '<b>name', value: plain('<b>v') }],
        tags: ['<b>tag'],
      }),
    );

    expect(html).not.toContain('<b>');
  });
});

describe('ActionNotice', () => {
  const render = (status: Parameters<typeof ActionNotice>[0]['status']) =>
    renderToStaticMarkup(createElement(ActionNotice, { status }));

  it('announces a copy politely, with the clipboard deadline', () => {
    const html = render({ ok: true, key: 'password', message: 'Contraseña copiada.' });

    expect(html).toContain('Contraseña copiada. Se borrará del portapapeles en 20 segundos.');
    expect(html).toContain('<div role="alert"></div>');
  });

  it('announces a failure as an alert', () => {
    const html = render({ ok: false, title: 'No se pudo copiar' });

    expect(html).toContain('<div role="status"></div>');
    expect(html).toContain('>No se pudo copiar<');
    expect(html).toContain('>Vuelve a intentarlo.<');
  });
});
