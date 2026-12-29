import { CopyIcon, ExternalLinkIcon, EyeIcon, EyeOffIcon } from '../icons';
import { KEEPASS_ICONS } from '../keepassIcons';
import type { DetailField } from './detail';
import type { HoldProps } from './useHoldToReveal';

/** `check`, ya dibujado entre los iconos de KeePass. */
const CheckIcon = KEEPASS_ICONS[53]!;

/** Siempre diez puntos: no revelan la longitud. */
const DOTS = '•'.repeat(10);

type FieldProps = {
  field: DetailField;
  revealed: boolean;
  copied: boolean;
  hold: HoldProps;
  copy: (value: string) => Promise<void>;
  onCopy: (result: Promise<void>) => void;
  openUrl: (url: string) => Promise<void>;
  onOpen: (result: Promise<void>) => void;
};

export function Field({
  field,
  revealed,
  copied,
  hold,
  copy,
  onCopy,
  openUrl,
  onOpen,
}: FieldProps) {
  const { label, value, hidden, openable } = field;
  const masked = hidden && !revealed;
  const classes = [
    masked && 'is-hidden',
    !masked && field.code && 'is-code',
    !masked && field.multiline && 'is-notes',
    // Sin selección: Cmd+C copiaría sin ocultar ni limpiar el portapapeles.
    field.copy && 'is-locked',
  ];
  return (
    <div className="pk-field">
      <div className="pk-field__text">
        <dt>{label}</dt>
        <dd
          className={classes.filter(Boolean).join(' ') || undefined}
          aria-label={masked ? 'Oculto' : undefined}
        >
          {masked ? DOTS : value.protected ? value.value.getText() : value.text}
        </dd>
      </div>
      {hidden && (
        <button
          {...hold}
          type="button"
          className="mz-icon-button pk-reveal"
          aria-label={field.revealLabel}
        >
          {revealed ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      )}
      {openable !== null && (
        <button
          type="button"
          className="mz-icon-button"
          aria-label="Abrir en el navegador"
          onClick={() => onOpen(openUrl(openable))}
        >
          <ExternalLinkIcon />
        </button>
      )}
      {field.copy && (
        <button
          type="button"
          className={copied ? 'mz-icon-button is-done' : 'mz-icon-button'}
          aria-label={copied ? 'Copiado' : field.copy.label}
          onClick={() => onCopy(copy(value.protected ? value.value.getText() : value.text))}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </button>
      )}
    </div>
  );
}
