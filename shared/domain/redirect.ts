/** Keeps a post-login redirect on this site; anything else becomes the home page. */
export function safeRedirect(target: unknown): string {
  if (typeof target !== 'string' || !target.startsWith('/')) return '/'
  // Browsers treat `//host` and `/\host` as another site, and drop control characters.
  if (/^\/[/\\]/.test(target) || [...target].some(c => c.charCodeAt(0) < 32)) return '/'
  return target
}
