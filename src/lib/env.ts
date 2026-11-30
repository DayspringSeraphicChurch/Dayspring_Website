// Server-side settings. Read at request time on Vercel (process.env), with the build-time value as fallback.
export const env = (name: string): string | undefined =>
  (typeof process !== 'undefined' && process.env?.[name]) || (import.meta.env as Record<string, string | undefined>)[name] || undefined;
