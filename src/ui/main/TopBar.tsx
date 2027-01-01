import { useRef } from 'react';
import isotype from '../assets/isotype.png';
import { LockIcon, SearchIcon, XIcon } from '../icons';

type TopBarProps = {
  fileName: string;
  query: string;
  onQueryChange: (query: string) => void;
  onLock: () => void;
};

// Sin foco inicial: un Enter mantenido desde el desbloqueo bloquearía al instante.
export function TopBar({ fileName, query, onQueryChange, onLock }: TopBarProps) {
  const input = useRef<HTMLInputElement>(null);

  function clear() {
    onQueryChange('');
    input.current?.focus();
  }

  return (
    <header className="pk-bar">
      <div className="pk-bar__vault">
        <img src={isotype} width="32" height="32" alt="" />
        <span>{fileName}</span>
      </div>
      <div className="pk-search">
        <SearchIcon />
        <input
          ref={input}
          className="mz-field__input"
          type="text"
          aria-label="Buscar en la bóveda"
          placeholder="Buscar"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {query && (
          <button
            type="button"
            className="mz-icon-button"
            aria-label="Borrar la búsqueda"
            onClick={clear}
          >
            <XIcon />
          </button>
        )}
      </div>
      <button
        type="button"
        className="mz-button mz-button--secondary pk-bar__lock"
        aria-label="Bloquear"
        onClick={onLock}
      >
        <LockIcon />
        <span>Bloquear</span>
      </button>
    </header>
  );
}
