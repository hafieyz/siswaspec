// The site dictionary (i18n.js plus /i18n/{ms,en}.js) loads before the
// islands, so islands read their text from it the same way the plain scripts
// do. Without it (unit tests) a key comes back as itself.
type I18nApi = { t: (key: string, vars?: Record<string, string | number>) => string };

export function t(key: string, vars?: Record<string, string | number>): string {
  const api = (globalThis as { I18n?: I18nApi }).I18n;
  return api ? api.t(key, vars) : key;
}
