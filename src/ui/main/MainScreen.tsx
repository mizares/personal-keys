import { useLayoutEffect, useRef, useState } from 'react';
import type { EntrySummary, GroupView } from '../../core/types';
import { ChevronLeftIcon, FolderIcon, MousePointerClickIcon } from '../icons';
import type { LoadCustomIcon } from '../VaultIcon';
import { EmptyState } from './EmptyState';
import { countText, EntryList, EntryTile, titleText } from './EntryList';
import { GroupList } from './GroupList';
import { findGroup, groupPaths } from './groups';
import { TopBar } from './TopBar';
import './main.css';

/** Column on screen in the one-column layout. */
type Step = 'groups' | 'entries' | 'detail';

/** Where the focus goes after a move between columns. */
type FocusRequest = { column: Step; to: 'back' | 'row' };

type MainScreenProps = {
  fileName: string;
  onLock: () => void;
  // Lecturas de la sesión: devuelven `null` si la bóveda ya está bloqueada.
  groupTree: () => GroupView | null;
  entries: (groupId: string) => EntrySummary[] | null;
  search: (query: string) => EntrySummary[] | null;
  customIcon: LoadCustomIcon;
};

/** Every piece of state lives here, so locking discards it all. */
export function MainScreen({
  fileName,
  onLock,
  groupTree,
  entries,
  search,
  customIcon,
}: MainScreenProps) {
  const [pickedGroupId, setGroupId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('groups');
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const screen = useRef<HTMLElement>(null);

  // Cada movimiento crea una petición nueva. Al montar no hay ninguna.
  useLayoutEffect(() => {
    if (!focus) return;
    const column = screen.current?.querySelector(`.pk-col--${focus.column}`);
    // En tres columnas los botones de volver no se muestran: `focus()` no hace
    // nada y el foco sigue en la fila.
    const target =
      focus.to === 'back'
        ? column?.querySelector<HTMLElement>('.pk-back')
        : // La fila actual puede estar dentro de un grupo contraído.
          (column?.querySelector<HTMLElement>('[aria-current="true"]') ??
          column?.querySelector<HTMLElement>('button'));
    target?.focus();
  }, [focus]);

  const root = groupTree();
  const searching = query.trim() !== '';
  const groupId = pickedGroupId ?? root?.id ?? '';
  const visible = (searching ? search(query) : entries(groupId)) ?? [];
  const selected = visible.find((entry) => entry.id === selectedId) ?? null;
  // La selección solo dura mientras la entrada siga en la lista.
  if (selectedId !== null && !selected) setSelectedId(null);

  if (!root) return null;

  const paths = groupPaths(root);
  const title = searching ? 'Toda la bóveda' : (findGroup(root, groupId)?.name ?? '');
  // Sin entrada no hay detalle que mostrar ni botón para salir de él.
  const shownStep = step === 'detail' && !selected ? 'entries' : step;

  function move(next: Step, to: FocusRequest['to']) {
    setStep(next);
    setFocus({ column: next, to });
  }

  function pickGroup(id: string) {
    setGroupId(id);
    setQuery('');
    setSelectedId(null);
    move('entries', 'back');
  }

  function toggleGroup(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  // Escribir cambia de paso, pero nunca mueve el foco.
  function changeQuery(next: string) {
    setQuery(next);
    if (next.trim()) setStep('entries');
  }

  function pickEntry(id: string) {
    setSelectedId(id);
    move('detail', 'back');
  }

  function backToGroups() {
    setQuery('');
    move('groups', 'row');
  }

  return (
    <main className="pk-main" ref={screen}>
      <div className="pk-main__grid" data-step={shownStep}>
        <TopBar fileName={fileName} query={query} onQueryChange={changeQuery} onLock={onLock} />
        <GroupList
          root={root}
          expanded={expanded}
          currentId={searching ? null : groupId}
          onPick={pickGroup}
          onToggle={toggleGroup}
          customIcon={customIcon}
        />
        <EntryList
          // Otra lista empieza desde arriba, sin el desplazamiento de la anterior.
          key={searching ? 'search' : `group-${groupId}`}
          title={title}
          entries={visible}
          selectedId={selectedId}
          query={searching ? query : null}
          paths={paths}
          onPick={pickEntry}
          onBack={backToGroups}
          customIcon={customIcon}
        />
        <section className="pk-col pk-col--detail pk-detail" aria-label="Detalle">
          {selected ? (
            <>
              <div className="pk-detail__back">
                <button
                  type="button"
                  className="mz-icon-button pk-back"
                  aria-label="Volver a las entradas"
                  onClick={() => move('entries', 'row')}
                >
                  <ChevronLeftIcon />
                </button>
                <span className="pk-ellipsis" aria-hidden="true">
                  {title}
                </span>
              </div>
              <div className="pk-detail__scroll">
                <div className="pk-detail__inner">
                  <header className="pk-detail__head">
                    <EntryTile icon={selected.icon} large customIcon={customIcon} />
                    <div>
                      <h1>{titleText(selected.title)}</h1>
                      <p className="pk-detail__path">
                        <FolderIcon />
                        <span className="pk-ellipsis">{paths.get(selected.groupId)}</span>
                      </p>
                    </div>
                  </header>
                </div>
              </div>
            </>
          ) : (
            <EmptyState
              icon={MousePointerClickIcon}
              title="Ninguna entrada elegida"
              text="Elige una entrada de la lista para ver sus datos."
            />
          )}
        </section>
      </div>
      {/* Siempre montada y fuera de las columnas ocultables, para que se anuncie. */}
      <p className="pk-sr-only" role="status">
        {searching && (visible.length > 0 ? countText(visible.length, true) : 'Sin resultados')}
      </p>
    </main>
  );
}
