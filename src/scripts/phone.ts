/** Looks like a number someone can call: 10 to 15 digits, with an optional + and the usual spaces, dots, dashes or brackets. */
export const isPhone = (v: string) => /^\+?[\d\s().-]+$/.test(v.trim()) && /^\d{10,15}$/.test(v.replace(/\D/g, ''));
