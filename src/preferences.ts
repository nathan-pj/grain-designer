// Preferences are optional. A full or unavailable browser store must never
// prevent rendering. Project data uses its existing persistence paths.
export const preferences = {
 getItem(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
 },
 setItem(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Keep the current in-memory preference. */ }
 },
};
