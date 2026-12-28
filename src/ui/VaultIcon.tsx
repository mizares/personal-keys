import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { IconRef } from '../core/types';
import { KEEPASS_ICONS } from './keepassIcons';

export type LoadCustomIcon = (iconId: string) => Uint8Array | null;

/** Standard icons shown while a custom one is not available. */
const FALLBACKS = { folder: 48, key: 0 };

type VaultIconProps = {
  icon: IconRef;
  fallback: keyof typeof FALLBACKS;
  /** Must keep its identity between renders, or the image is decoded again. */
  customIcon: LoadCustomIcon;
};

/** A KeePass icon: the standard drawing or the image stored in the vault. */
export function VaultIcon({ icon, fallback, customIcon }: VaultIconProps) {
  if (icon.kind === 'standard') {
    const Standard = KEEPASS_ICONS[icon.index]!;
    return <Standard />;
  }
  // Con `key`, otro icono empieza de cero y nunca muestra el dibujo del anterior.
  return (
    <CustomIcon
      key={icon.id}
      id={icon.id}
      fallback={FALLBACKS[fallback]}
      customIcon={customIcon}
    />
  );
}

type CustomIconProps = { id: string; fallback: number; customIcon: LoadCustomIcon };

// La CSP bloquea las imágenes `blob:` y `data:`: los bytes se decodifican y se
// dibujan en un canvas.
function CustomIcon({ id, fallback, customIcon }: CustomIconProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);

  useEffect(() => {
    const bytes = customIcon(id);
    if (!bytes) return;
    let stale = false;
    let decoded: ImageBitmap | null = null;
    createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>])).then(
      (bitmap) => {
        if (stale) {
          bitmap.close();
          return;
        }
        decoded = bitmap;
        setImage(bitmap);
      },
      // Una imagen que no se puede decodificar deja el icono estándar.
      () => {},
    );
    return () => {
      stale = true;
      if (decoded) {
        decoded.close();
        setImage(null);
      }
    };
  }, [id, customIcon]);

  useLayoutEffect(() => {
    if (image && canvas.current) draw(canvas.current, image);
  }, [image]);

  if (!image) {
    const Fallback = KEEPASS_ICONS[fallback]!;
    return <Fallback />;
  }
  return <canvas ref={canvas} aria-hidden="true" />;
}

/** Fits the image in the square that CSS gives the canvas, at the screen's density. */
function draw(canvas: HTMLCanvasElement, image: ImageBitmap): void {
  // El ancho calculado existe también con la columna oculta, donde `clientWidth` es 0.
  const size = Math.round((parseFloat(getComputedStyle(canvas).width) || 24) * devicePixelRatio);
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;
  const scale = size / Math.max(image.width, image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
}
