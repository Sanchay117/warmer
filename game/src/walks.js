// The walk someone left behind: where they stepped, the words they chose, and when they sat down.
// For now it lives in this browser. Later the same record goes on Sui, where the clock can't be argued with.
export const WORDS = ['I kept it lit for you.', 'Rest first. Then walk.', 'Someone did this for me.', 'It is green over there. Go.', 'You were never far.'];
const KEY = 'warmer.walk';

export const loadWalk = () => { try { const w = JSON.parse(localStorage.getItem(KEY)); return w?.steps?.length > 60 ? w : null; } catch { return null; } };
export const saveWalk = ({ steps, words }) => { try { if (steps.length > 60) localStorage.setItem(KEY, JSON.stringify({ steps, words, at: Date.now() })); } catch { /* private window */ } };
export const waited = w => {
  if (!w) return 'the first to stay';
  const m = Math.max(1, Math.round((Date.now() - w.at) / 60000)), h = Math.round(m / 60), d = Math.round(h / 24), n = (k, u) => `waited ${k} ${u}${k === 1 ? '' : 's'}`;
  return m < 60 ? n(m, 'minute') : h < 48 ? n(h, 'hour') : n(d, 'day');
};
