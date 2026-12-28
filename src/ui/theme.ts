const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Sets `data-theme` on `root` from the system preference and keeps it in step
 * with it. Returns the function that stops following it.
 */
export function installTheme(
  win: Pick<Window, 'matchMedia'>,
  root: Pick<Element, 'setAttribute'>,
): () => void {
  const query = win.matchMedia(DARK_QUERY);
  const apply = () => root.setAttribute('data-theme', query.matches ? 'dark' : 'light');
  apply();
  query.addEventListener('change', apply);
  return () => query.removeEventListener('change', apply);
}
