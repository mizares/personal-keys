import { useState, type Ref } from 'react';
import { EyeIcon, EyeOffIcon } from '../icons';

type PasswordFieldProps = {
  ref: Ref<HTMLInputElement>;
  toggleRef: Ref<HTMLButtonElement>;
  id: string;
  describedBy: string;
  invalid: boolean;
  disabled: boolean;
};

/**
 * Uncontrolled password input with the eye: the text never enters React. To
 * empty and hide it, the parent changes its `key`.
 */
export function PasswordField({
  ref,
  toggleRef,
  id,
  describedBy,
  invalid,
  disabled,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="pk-password">
      <input
        ref={ref}
        id={id}
        className="mz-field__input"
        type={visible ? 'text' : 'password'}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        disabled={disabled}
      />
      <button
        ref={toggleRef}
        type="button"
        className="mz-icon-button"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        disabled={disabled}
        onClick={() => setVisible(!visible)}
      >
        {visible ? (
          <EyeOffIcon className="mz-icon-button__icon" />
        ) : (
          <EyeIcon className="mz-icon-button__icon" />
        )}
      </button>
    </div>
  );
}
