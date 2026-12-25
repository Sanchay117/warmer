// Only people belong in the real sky. So everything here that plays by itself asks first which sky the page is in. If it is the real one, or nobody can say, nothing it sends gets there: its own browser answers instead.
import { nets } from '../server/nets.js';

const REAL = Object.values(nets).map(n => n.sky).filter(Boolean);
export const isReal = async url => { try { const { sky } = await (await fetch(new URL('/api/valley', url), { signal: AbortSignal.timeout(9000) })).json(); return !sky || REAL.includes(sky); } catch { return true; } };

// For Chrome: which requests to stop on their way, and what to answer when one is a valley. Says whether it was one.
export const PATTERNS = { patterns: [{ urlPattern: '*/api/valley*' }] };
export const kept = (send, { requestId, request }) => { if (request.method !== 'POST') return false; send('Fetch.fulfillRequest', { requestId, responseCode: 501, body: Buffer.from('{"error":"A test player leaves nothing in the real sky."}').toString('base64') }); return true; };
