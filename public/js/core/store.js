/** status: loading | guest | ready | error */
export const state = { status: "loading", user: null, profile: null, settings: null, error: null };
const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function setState(patch) { Object.assign(state, patch); listeners.forEach((fn) => fn(state)); }
