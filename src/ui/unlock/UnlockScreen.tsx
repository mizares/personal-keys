import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { SessionState } from '../../state/session';
import { CircleAlertIcon, LoaderCircleIcon, LockIcon } from '../icons';
import { ALERTS, FAILED_ALERT, WRONG_PASSWORD, type AlertMessage } from './messages';
import { PasswordField } from './PasswordField';
import { UnlockLayout } from './UnlockLayout';

const FIELD_ID = 'pk-password';
const MESSAGE_ID = 'pk-password-message';

type UnlockScreenProps = {
  state: Exclude<SessionState, { status: 'unlocked' }>;
  onPick: () => void;
  onUnlock: (password: string) => void;
};

/** Every session state except `unlocked`. */
export function UnlockScreen({ state, onPick, onUnlock }: UnlockScreenProps) {
  const { status } = state;
  const file = state.status === 'locked' || state.status === 'unlocking' ? state.file : null;
  const lockedFile = state.status === 'locked' ? state.file : null;
  const error = state.status === 'locked' || state.status === 'no-vault' ? state.error : null;
  const unlocking = status === 'unlocking';
  const wrongPassword = error === 'INVALID_CREDENTIALS';

  let alert: AlertMessage | null = null;
  if (status === 'failed') alert = FAILED_ALERT;
  else if (error && error !== 'INVALID_CREDENTIALS') alert = ALERTS[error];

  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  // Cambiar `key` crea un campo nuevo: se pierden de golpe el texto, la
  // visibilidad y el historial de deshacer. los `*Requests` pasan el foco al nuevo.
  const [field, setField] = useState({ key: 0, focusRequests: 0, toggleRequests: 0 });

  useEffect(() => {
    // Una contraseña escrita y sin enviar no puede quedar en un Mac desatendido.
    // El foco que estuviera en el campo o en el ojo vuelve a su sustituto, para
    // escribir al volver. El de cualquier otro control no se toca.
    const clear = () => {
      const active = document.activeElement;
      const hadInput = active !== null && active === input.current;
      const hadToggle = active !== null && active === toggle.current;
      setField(({ key, focusRequests, toggleRequests }) => ({
        key: key + 1,
        focusRequests: focusRequests + (hadInput ? 1 : 0),
        toggleRequests: toggleRequests + (hadToggle ? 1 : 0),
      }));
    };
    window.addEventListener('blur', clear);
    return () => window.removeEventListener('blur', clear);
  }, []);

  const previousStatus = useRef(status);
  useLayoutEffect(() => {
    if (previousStatus.current === 'unlocking' && status === 'locked') {
      setField((current) => ({
        ...current,
        key: current.key + 1,
        focusRequests: current.focusRequests + 1,
      }));
    }
    previousStatus.current = status;
  }, [status]);

  // `lockedFile` cambia al aparecer la pantalla bloqueada y al elegir un archivo.
  useLayoutEffect(() => {
    if (lockedFile) input.current?.focus();
  }, [lockedFile, field.focusRequests]);

  useLayoutEffect(() => {
    if (field.toggleRequests) toggle.current?.focus();
  }, [field.toggleRequests]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (status !== 'locked') return;
    const element = input.current;
    if (!element?.value) {
      element?.focus();
      return;
    }
    // La contraseña pasa del DOM al desbloqueo sin guardarse en React.
    onUnlock(element.value);
  }

  function pick() {
    if (!unlocking) onPick();
  }

  let subtitle = null;
  if (file) {
    subtitle = (
      <>
        <LockIcon />
        <span>{file.name}</span>
      </>
    );
  } else if (status === 'no-vault') {
    subtitle = 'Elige tu archivo de bóveda para empezar';
  }

  return (
    <UnlockLayout subtitle={subtitle}>
      <form className="pk-unlock__form" noValidate onSubmit={submit}>
        {/* Las regiones vivas siguen montadas, vacías sin error, para que se anuncien. */}
        <div className="pk-unlock__alert" role="alert">
          {alert && (
            <div className="mz-alert mz-alert--error">
              <CircleAlertIcon className="mz-alert__icon" />
              <div className="mz-alert__body">
                <p className="mz-alert__title">{alert.title}</p>
                <p className="mz-alert__text">{alert.text}</p>
              </div>
            </div>
          )}
        </div>
        {file && (
          <>
            <div className="mz-field">
              <label className="mz-field__label" htmlFor={FIELD_ID}>
                Contraseña maestra
              </label>
              <PasswordField
                key={field.key}
                ref={input}
                toggleRef={toggle}
                id={FIELD_ID}
                describedBy={MESSAGE_ID}
                invalid={wrongPassword}
                disabled={unlocking}
              />
              <div id={MESSAGE_ID} className="mz-field__help" role="alert">
                {wrongPassword && (
                  <span className="mz-message mz-message--error">
                    <CircleAlertIcon className="mz-message__icon" />
                    <span>{WRONG_PASSWORD}</span>
                  </span>
                )}
              </div>
            </div>
            <div className="pk-unlock__actions">
              <button
                type="submit"
                className="mz-button mz-button--primary"
                aria-busy={unlocking || undefined}
              >
                {unlocking && <LoaderCircleIcon className="mz-button__spinner" />}
                {unlocking ? 'Desbloqueando…' : 'Desbloquear'}
              </button>
              <button
                type="button"
                className="mz-button mz-button--secondary"
                disabled={unlocking}
                onClick={pick}
              >
                Cambiar bóveda
              </button>
            </div>
          </>
        )}
        {status === 'no-vault' && (
          <div className="pk-unlock__actions">
            <button type="button" className="mz-button mz-button--primary" onClick={pick}>
              Elegir bóveda
            </button>
          </div>
        )}
      </form>
    </UnlockLayout>
  );
}
