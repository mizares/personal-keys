import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { EntrySummary, GroupView, IconRef } from '../src/core/types';
import { LockIcon } from '../src/ui/icons';
import { KEEPASS_ICONS } from '../src/ui/keepassIcons';
import { EntryList } from '../src/ui/main/EntryList';
import { GroupList } from '../src/ui/main/GroupList';
import {
  branchRows,
  findGroup,
  groupPaths,
  rootRows,
  splitRecycleBin,
} from '../src/ui/main/groups';
import { MainScreen } from '../src/ui/main/MainScreen';
import { TopBar } from '../src/ui/main/TopBar';

const ICON: IconRef = { kind: 'standard', index: 48, name: 'Folder' };

function group(id: string, extra: Partial<GroupView> = {}): GroupView {
  return {
    id,
    name: id,
    icon: ICON,
    isRecycleBin: false,
    entryCount: 0,
    children: [],
    ...extra,
  };
}

const bin = group('Papelera', {
  isRecycleBin: true,
  entryCount: 2,
  children: [group('Borrado')],
});
// La papelera va en medio y, en `nested`, dentro de otro grupo.
const tree = group('Raíz', {
  entryCount: 1,
  children: [
    group('Banca', { entryCount: 5, children: [group('Seguros', { children: [group('Hogar')] })] }),
    bin,
    group('Correo'),
  ],
});
const nested = group('Raíz', {
  children: [group('Banca', { children: [bin] }), group('Correo')],
});

const names = (rows: { group: GroupView; level: number }[]) =>
  rows.map((row) => `${row.level}:${row.group.id}`);

const noIcon = () => null;
const nothing = () => {};

describe('groups', () => {
  it.each([
    ['direct child', tree],
    ['nested', nested],
  ])('takes the recycle bin apart when it is a %s', (_, root) => {
    const split = splitRecycleBin(root);

    expect(split.recycleBin).toBe(bin);
    expect(findGroup(split.tree, 'Papelera')).toBeNull();
    expect(findGroup(split.tree, 'Correo')).not.toBeNull();
  });

  it('keeps the tree when there is no recycle bin', () => {
    const root = group('Raíz', { children: [group('Banca')] });

    expect(splitRecycleBin(root)).toEqual({ tree: root, recycleBin: null });
  });

  it('shares level 0 between the root and its children, all collapsed', () => {
    const { tree: pruned } = splitRecycleBin(tree);

    expect(names(rootRows(pruned, new Set()))).toEqual(['0:Raíz', '0:Banca', '0:Correo']);
  });

  it('adds a level for each expanded branch', () => {
    const { tree: pruned } = splitRecycleBin(tree);

    expect(names(rootRows(pruned, new Set(['Banca'])))).toEqual([
      '0:Raíz',
      '0:Banca',
      '1:Seguros',
      '0:Correo',
    ]);
    expect(names(rootRows(pruned, new Set(['Banca', 'Seguros'])))).toContain('2:Hogar');
    // Un descendiente desplegado sigue oculto si su padre está contraído.
    expect(names(rootRows(pruned, new Set(['Seguros'])))).not.toContain('2:Hogar');
    expect(names(branchRows(bin, new Set(['Papelera'])))).toEqual(['0:Papelera', '1:Borrado']);
  });

  it('builds paths from the child of the root, and the root name for itself', () => {
    const paths = groupPaths(tree);

    expect(paths.get('Raíz')).toBe('Raíz');
    expect(paths.get('Banca')).toBe('Banca');
    expect(paths.get('Hogar')).toBe('Banca / Seguros / Hogar');
    expect(paths.get('Borrado')).toBe('Papelera / Borrado');
  });
});

describe('keepassIcons', () => {
  it('draws the 69 standard icons, none empty', () => {
    expect(KEEPASS_ICONS).toHaveLength(69);
    for (const Standard of KEEPASS_ICONS) {
      expect(renderToStaticMarkup(createElement(Standard))).toMatch(/^<svg[^>]*><\w/);
    }
  });
});

describe('GroupList', () => {
  function render(currentId: string | null, expanded: string[] = [], root = tree): string {
    return renderToStaticMarkup(
      createElement(GroupList, {
        root,
        expanded: new Set(expanded),
        currentId,
        onPick: nothing,
        onToggle: nothing,
        customIcon: noIcon,
      }),
    );
  }

  /** The markup of one row, by the group name. */
  const row = (html: string, name: string) =>
    html.split('<li').find((part) => part.includes(`<span class="pk-ellipsis">${name}</span>`)) ??
    '';

  it('marks only the current group, and none while searching', () => {
    const html = render('Banca');

    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(row(html, 'Banca')).toContain('aria-current="true"');
    expect(render(null)).not.toContain('aria-current');
  });

  it('offers to expand only groups with children, never the root', () => {
    const html = render('Raíz');

    expect(row(html, 'Banca')).toContain('aria-label="Desplegar Banca" aria-expanded="false"');
    expect(row(html, 'Correo')).not.toContain('aria-expanded');
    expect(row(html, 'Raíz')).not.toContain('aria-expanded');
    expect(row(render('Raíz', ['Banca']), 'Banca')).toContain(
      'aria-label="Contraer Banca" aria-expanded="true"',
    );
  });

  it('shows the direct entry count, and nothing for zero', () => {
    const html = render('Raíz');

    expect(row(html, 'Banca')).toContain('<span class="pk-group__count">5</span>');
    expect(row(html, 'Correo')).toContain('<span class="pk-group__count"></span>');
  });

  it('puts the padlock on the root and the recycle bin last, after the divider', () => {
    const html = render('Raíz');
    const padlock = renderToStaticMarkup(createElement(LockIcon));
    const trash = renderToStaticMarkup(createElement(KEEPASS_ICONS[43]!));

    expect(row(html, 'Raíz')).toContain(padlock);
    expect(row(html, 'Papelera')).toContain(trash);
    expect(html.indexOf('pk-list__cut')).toBeGreaterThan(html.indexOf('>Correo<'));
    expect(html.indexOf('>Papelera<')).toBeGreaterThan(html.indexOf('pk-list__cut'));
    expect(render('Raíz', [], group('Raíz'))).not.toContain('pk-list__cut');
  });

  it('escapes group names', () => {
    const html = render('Raíz', [], group('Raíz', { children: [group('<b>"x"</b>')] }));

    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;b&gt;');
  });
});

describe('EntryList', () => {
  function entry(id: string, extra: Partial<EntrySummary> = {}): EntrySummary {
    return { id, groupId: 'Hogar', title: id, username: 'lucia', url: '', icon: ICON, ...extra };
  }

  function render(entries: EntrySummary[], query: string | null = null): string {
    return renderToStaticMarkup(
      createElement(EntryList, {
        title: 'Banca',
        entries,
        selectedId: 'uno',
        query,
        paths: groupPaths(tree),
        onPick: nothing,
        onBack: nothing,
        customIcon: noIcon,
      }),
    );
  }

  it('counts in singular and plural, and marks the selected entry', () => {
    expect(render([entry('uno')])).toContain('<span>1 entrada</span>');
    expect(render([entry('uno'), entry('dos')])).toContain('<span>2 entradas</span>');
    expect(render([entry('uno')], 'u')).toContain('<span>1 resultado</span>');
    expect(render([entry('uno'), entry('dos')], 'o')).toContain('<span>2 resultados</span>');
    expect(render([entry('uno'), entry('dos')]).match(/aria-current="true"/g)).toHaveLength(1);
  });

  it('names protected and empty titles and usernames', () => {
    const protectedHtml = render([entry('a', { title: null, username: null })]);
    const emptyHtml = render([entry('a', { title: '', username: '' })]);

    expect(protectedHtml).toContain('is-protected">Título protegido<');
    expect(protectedHtml).toContain('>Usuario protegido<');
    expect(emptyHtml).toContain('>Sin título<');
    expect(emptyHtml).toContain('>Sin usuario<');
    expect(emptyHtml).not.toContain('is-protected');
  });

  it('shows the group path instead of the username while searching', () => {
    const html = render([entry('a')], 'a');

    expect(html).toContain('>Banca / Seguros / Hogar<');
    expect(html).not.toContain('>lucia<');
    expect(render([entry('a', { groupId: 'Raíz' })], 'a')).toContain('>Raíz<');
  });

  it('explains an empty group and a search without results', () => {
    const emptyGroup = render([]);
    const noResults = render([], '  gimnasio ');

    expect(emptyGroup).toContain('<strong>Grupo vacío</strong>');
    expect(emptyGroup).not.toContain('<span>0');
    expect(noResults).toContain('<strong>Sin resultados</strong>');
    expect(noResults).toContain('«gimnasio»');
  });

  it('escapes entry texts and the query', () => {
    const html = render([entry('a', { title: '<img src=x>', username: '<i>' })]);

    expect(html).not.toContain('<img');
    expect(html).not.toContain('<i>');
    expect(render([], '<script>')).not.toContain('<script>');
  });
});

describe('TopBar', () => {
  function render(query: string): string {
    return renderToStaticMarkup(
      createElement(TopBar, {
        fileName: 'a&b.kdbx',
        query,
        onQueryChange: nothing,
        onLock: nothing,
      }),
    );
  }

  it('offers to clear the search only when there is text', () => {
    expect(render('')).not.toContain('Borrar la búsqueda');
    expect(render(' ')).toContain('aria-label="Borrar la búsqueda"');
  });

  it('takes no focus and keeps system text services away from the search', () => {
    const html = render('');
    const input = html.match(/<input[^>]*>/)![0].toLowerCase();

    expect(html).not.toContain('autofocus');
    for (const attribute of ['type="text"', 'autocomplete="off"', 'autocorrect="off"']) {
      expect(input).toContain(attribute);
    }
    expect(input).toContain('autocapitalize="off"');
    expect(input).toContain('spellcheck="false"');
    expect(html).toContain('<span>a&amp;b.kdbx</span>');
  });

  it('shows the isotype beside the file name and keeps the padlock on the lock button', () => {
    const html = render('');
    const padlock = renderToStaticMarkup(createElement(LockIcon));

    expect(html).toMatch(/<img[^>]* alt=""\/><span>a&amp;b\.kdbx<\/span>/);
    expect(html).toContain(`${padlock}<span>Bloquear</span>`);
    expect(html.split(padlock)).toHaveLength(2);
  });
});

describe('MainScreen', () => {
  function render(groupTree: () => GroupView | null): string {
    return renderToStaticMarkup(
      createElement(MainScreen, {
        fileName: 'personal.kdbx',
        onLock: nothing,
        groupTree,
        entries: () => [],
        search: () => [],
        entry: () => null,
        customIcon: noIcon,
        copy: async () => {},
        openUrl: async () => {},
      }),
    );
  }

  it('opens on the root, with no entry chosen and an empty live region', () => {
    const html = render(() => tree);

    expect(html).toContain('data-step="groups"');
    expect(html).toContain('<h2 class="pk-ellipsis">Raíz</h2>');
    expect(html).toContain('<strong>Ninguna entrada elegida</strong>');
    expect(html).toContain('<p class="pk-sr-only" role="status"></p>');
    expect(html).not.toContain('aria-expanded="true"');
    expect(html).not.toContain('autofocus');
  });

  it('shows nothing when the vault is already locked', () => {
    expect(render(() => null)).toBe('');
  });
});
