import type { EntrySummary, IconRef } from '../../core/types';
import { ChevronLeftIcon, FolderOpenIcon, SearchXIcon } from '../icons';
import { VaultIcon, type LoadCustomIcon } from '../VaultIcon';
import { EmptyState } from './EmptyState';

export function titleText(title: string | null): string {
  if (title === null) return 'Título protegido';
  return title || 'Sin título';
}

function usernameText(username: string | null): string {
  if (username === null) return 'Usuario protegido';
  return username || 'Sin usuario';
}

export function countText(count: number, searching: boolean): string {
  const noun = searching ? 'resultado' : 'entrada';
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

type EntryTileProps = { icon: IconRef; large?: boolean; customIcon: LoadCustomIcon };

export function EntryTile({ icon, large, customIcon }: EntryTileProps) {
  const classes = ['pk-tile', large && 'pk-tile--lg', icon.kind === 'custom' && 'pk-tile--custom'];
  return (
    <span className={classes.filter(Boolean).join(' ')}>
      <VaultIcon icon={icon} fallback="key" customIcon={customIcon} />
    </span>
  );
}

type EntryListProps = {
  title: string;
  entries: EntrySummary[];
  selectedId: string | null;
  /** The typed query while searching, `null` when showing a group. */
  query: string | null;
  /** Group id → path, shown instead of the username in search results. */
  paths: ReadonlyMap<string, string>;
  onPick: (entryId: string) => void;
  onBack: () => void;
  customIcon: LoadCustomIcon;
};

export function EntryList({
  title,
  entries,
  selectedId,
  query,
  paths,
  onPick,
  onBack,
  customIcon,
}: EntryListProps) {
  const searching = query !== null;
  return (
    <section className="pk-col pk-col--entries" aria-label="Entradas">
      <header className="pk-col__head">
        <button
          type="button"
          className="mz-icon-button pk-back"
          aria-label="Volver a los grupos"
          onClick={onBack}
        >
          <ChevronLeftIcon />
        </button>
        <h2 className="pk-ellipsis">{title}</h2>
        {entries.length > 0 && <span>{countText(entries.length, searching)}</span>}
      </header>
      {entries.length > 0 ? (
        <ul className="pk-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="pk-entry"
                aria-current={entry.id === selectedId || undefined}
                onClick={() => onPick(entry.id)}
              >
                <EntryTile icon={entry.icon} customIcon={customIcon} />
                <span className="pk-entry__text">
                  <span
                    className={
                      entry.title === null
                        ? 'pk-entry__title pk-ellipsis is-protected'
                        : 'pk-entry__title pk-ellipsis'
                    }
                  >
                    {titleText(entry.title)}
                  </span>
                  <span className="pk-entry__sub pk-ellipsis">
                    {searching ? paths.get(entry.groupId) : usernameText(entry.username)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : searching ? (
        <EmptyState
          icon={SearchXIcon}
          title="Sin resultados"
          text={`No hay entradas con «${query.trim()}». La búsqueda no mira la papelera ni los campos protegidos.`}
        />
      ) : (
        <EmptyState icon={FolderOpenIcon} title="Grupo vacío" text="Este grupo no tiene entradas." />
      )}
    </section>
  );
}
