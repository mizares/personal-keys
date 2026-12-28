import { useEffect, useRef, useState } from 'react';

const NOTICE_MS = 5000;

export type ActionStatus =
  | { ok: true; key: string; message: string }
  | { ok: false; title: string };

/** Outcome of the last copy or open. Rejections are dropped, never logged. */
export function useFieldActions() {
  const [status, setStatus] = useState<ActionStatus | null>(null);
  // Solo cuenta el resultado de la última acción.
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      latest.current++;
      clearTimeout(timer.current);
    },
    [],
  );

  function settle(next: ActionStatus): void {
    clearTimeout(timer.current);
    setStatus(next);
    if (next.ok) timer.current = setTimeout(() => setStatus(null), NOTICE_MS);
  }

  function run(result: Promise<void>, done: ActionStatus | null, failure: string): void {
    const action = ++latest.current;
    // El error se va ya. Un aviso de copia sigue hasta que lo sustituya otro:
    // quitarlo aquí movería la columna bajo el puntero.
    setStatus((current) => (current?.ok === false ? null : current));
    result.then(
      () => {
        if (action === latest.current && done) settle(done);
      },
      () => {
        if (action === latest.current) settle({ ok: false, title: failure });
      },
    );
  }

  return {
    status,
    trackCopy(key: string, message: string, result: Promise<void>): void {
      run(result, { ok: true, key, message }, 'No se pudo copiar');
    },
    trackOpen(result: Promise<void>): void {
      run(result, null, 'No se pudo abrir la URL');
    },
  };
}
