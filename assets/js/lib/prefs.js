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

/** Editor mode: set localStorage 'editor-mode' to '1' to get the "Show original" switch, the
 * hidden-note stubs and the source notes back. Learners never see them; the check scripts use it. */
export const editorMode = () => getPref('editor-mode') === '1';

/** Reading view per guide: 'clean' (default) or 'original' (editor mode only). */
export const readingViewKey = (slug) => `reading-view:${slug}`;
