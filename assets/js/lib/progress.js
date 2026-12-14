import { useEffect, useState } from './preact.js';

/*
 * Reading progress kept in localStorage (this device only; nothing is sent anywhere):
 *   topics[slug] = { read: 0..1 furthest point reached, done: bool, section: last section id, at: ms }
 *   last         = slug of the guide opened most recently
 */
const KEY = 'roadmap-progress-v1';
const EVENT = 'roadmap-progress';
let cache = null;

function read() {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    cache = {};
  }
  if (!cache.topics || typeof cache.topics !== 'object') cache.topics = {};
  return cache;
}

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // storage full or disabled: progress just isn't remembered
  }
  window.dispatchEvent(new Event(EVENT));
}

export const topicProgress = (slug) => read().topics[slug] || { read: 0, done: false };
export const lastTopic = () => read().last || null;

export function recordVisit(slug) {
  const p = read();
  if (p.last === slug) return;
  p.last = slug;
  write();
}

export function recordReading(slug, fraction, section) {
  const p = read();
  const t = (p.topics[slug] ||= { read: 0, done: false });
  const value = Math.round(Math.min(1, Math.max(0, fraction)) * 100) / 100;
  let changed = false;
  if (value > (t.read || 0)) {
    t.read = value;
    changed = true;
  }
  if (section && section !== t.section) {
    t.section = section;
    changed = true;
  }
  if (changed) {
    t.at = Date.now();
    write();
  }
}

export function setDone(slug, done) {
  const p = read();
  const t = (p.topics[slug] ||= { read: 0, done: false });
  t.done = !!done;
  t.at = Date.now();
  write();
}

export function resetProgress() {
  cache = { topics: {} };
  write();
}

/** Re-renders the caller whenever progress changes (in this tab or another one). */
export function useProgress() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const onChange = () => setTick((n) => n + 1);
    const onStorage = (e) => {
      if (e.key !== KEY) return;
      cache = null;
      onChange();
    };
    window.addEventListener(EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return read();
}
