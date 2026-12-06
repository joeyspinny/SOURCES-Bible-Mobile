/**
 * Resolves a local public asset path (e.g. "/images/...", "/models/...",
 * "/pixel-map/...", "/bible-text/...", "/lexicon/...", "/search-index/...")
 * against Vite's configured `import.meta.env.BASE_URL` so the app works both
 * at root ("/") and under any GitHub Pages repository subpath ("/<repo>/").
 *
 * External URLs (`http://`, `https://`, `//`), data/blob URIs, fragment refs,
 * and paths already prefixed with `BASE_URL` are returned untouched.
 */
export function assetUrl(path: string): string {
  if (!path) return '';
  const trimmed = path.trim();
  if (!trimmed) return '';

  if (/^(https?:|data:|blob:|mailto:|tel:|\/\/|#)/i.test(trimmed)) {
    return trimmed;
  }

  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  if (normalizedBase !== '/' && trimmed.startsWith(normalizedBase)) {
    return trimmed;
  }

  const relativePath = trimmed.replace(/^\.?\//, '');
  return `${normalizedBase}${relativePath}`;
}
