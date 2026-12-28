import { useEffect, useState, type ButtonHTMLAttributes } from 'react';

const HOLD_KEYS = new Set([' ', 'Enter']);

export type HoldProps = ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * Which field is shown: only while its eye button is held. The state is the
 * field's key, never its text. In doubt, it hides.
 */
export function useHoldToReveal() {
  const [revealed, setRevealed] = useState<string | null>(null);

  useEffect(() => {
    const hide = () => setRevealed(null);
    const hideIfHidden = () => {
      if (document.hidden) hide();
    };
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', hideIfHidden);
    return () => {
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', hideIfHidden);
    };
  }, []);

  /** Handlers of the eye button of one field. */
  function holdProps(key: string): HoldProps {
    const show = () => setRevealed(key);
    // Soltar o perder un ojo nunca oculta lo que muestra otro: al pulsar uno, el
    // que tenía el foco lo pierde después.
    const hide = () => setRevealed((current) => (current === key ? null : current));
    return {
      onPointerDown(event) {
        // En macOS, Ctrl+clic es el botón secundario.
        if (event.button !== 0 || event.ctrlKey) return;
        // Así llega la suelta aunque sea fuera del botón.
        event.currentTarget.setPointerCapture(event.pointerId);
        show();
      },
      onPointerUp: hide,
      onPointerCancel: hide,
      onLostPointerCapture(event) {
        if (event.target === event.currentTarget) hide();
      },
      // Con otro botón del ratón aún pulsado, soltar el principal no da `pointerup`.
      onPointerMove(event) {
        const released = (event.buttons & 1) === 0;
        if (released && event.currentTarget.hasPointerCapture(event.pointerId)) hide();
      },
      onKeyDown(event) {
        // Otra tecla oculta: con Cmd pulsada macOS puede no entregar el `keyup`.
        if (!HOLD_KEYS.has(event.key)) {
          hide();
          return;
        }
        // Sin clic ni desplazamiento de la columna.
        event.preventDefault();
        if (!event.repeat) show();
      },
      onKeyUp(event) {
        if (!HOLD_KEYS.has(event.key)) return;
        event.preventDefault();
        hide();
      },
      onBlur: hide,
      // Una pulsación larga con el dedo solo muestra.
      onContextMenu: (event) => event.preventDefault(),
    };
  }

  return { revealed, holdProps };
}
