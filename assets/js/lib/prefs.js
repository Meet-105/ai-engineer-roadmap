/** Small localStorage wrapper for UI preferences; failures (private mode, quota) are ignored. */
export function getPref(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setPref(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // not remembered, but the current page still works
  }
}

/** Reading view per guide: 'clean' (default) or 'original'. */
export const readingViewKey = (slug) => `reading-view:${slug}`;
