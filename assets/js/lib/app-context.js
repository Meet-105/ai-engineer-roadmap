import { createContext, useContext } from './preact.js';

/** Derived manifest (see deriveManifest) shared by every page. */
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const listeners = new Set();
export const onOpenSearch = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const openSearch = () => listeners.forEach((fn) => fn());
