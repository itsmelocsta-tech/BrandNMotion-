import { createPublicKey, randomBytes, verify } from 'node:crypto';
export const OWNER_EMAIL = 'itsmelocsta@gmail.com';
const COOKIE = '__Host-bnm-owner';
const NONCE = '__Host-bnm-nonce';
const GOOGLE_KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
let cachedKeys = [];
let cacheUntil = 0;
export const clientId = () => {
  const value = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
  return /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value) ? value : '';
};
export function cookieValue(req, key) {
  const header = req.headers?.cookie || '';
  if (typeof header !== 'string') return '';
  return header.split(';').map(v => v.trim()).find(v => v.startsWith(key+'='))?.slice(key.length+1) || '';
}
function cookie(name, value, age) {
  return name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
}
export function loginChallenge(res) {
  const nonce = randomBytes(32).toString('base64url');
  res.setHeader('Set-Cookie', cookie(NONCE, nonce, 600));
  return nonce;
}
export function sameOrigin(req) {
  const allowed = ['https://brandnmotion-studio.vercel.app', process.env.BNM_ORIGIN, process.env.VERCEL_URL ? 'https://'+process.env.VERCEL_URL : '', process.env.VERCEL_BRANCH_URL ? 'https://'+process.env.VERCEL_BRANCH_URL : ''].filter(Boolean);
  return allowed.includes(req.headers?.origin);
}
async function getKey(kid) {
  if (Date.now() >= cacheUntil) {
    const response = await fetch(GOOGLE_KEYS, {redirect:'error', signal:AbortSignal.timeout(5000)});
    if (!response.ok) throw Error('Identity keys unavailable');
    const data = await response.json();
    if (!Array.isArray(data.keys)) throw Error('Invalid identity keys');
    cachedKeys = data.keys;
    const seconds = Number((response.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 60);
    cacheUntil = Date.now() + Math.min(3600, seconds)*1000;
  }
  return cachedKeys.find(k => k.kid === kid && k.kty === 'RSA' && (!k.alg || k.alg === 'RS256'));
}
export async function verifyOwner(token, nonce, keyLookup = getKey) {
  try {
    const audience = clientId();
    if (!audience || typeof token !== 'string' || token.length > 3800 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
    const [head, body, signature] = token.split('.');
    const h = JSON.parse(Buffer.from(head, 'base64url'));
    const p = JSON.parse(Buffer.from(body, 'base64url'));
    const now = Math.floor(Date.now()/1000);
    if (h.alg !== 'RS256' || typeof h.kid !== 'string' || !h.kid || h.kid.length > 128 ||
       !['accounts.google.com','https://accounts.google.com'].includes(p.iss) || p.aud !== audience ||
       (p.azp !== undefined && p.azp !== audience) ||
       !Number.isInteger(p.exp) || p.exp <= now || !Number.isInteger(p.iat) || p.iat > now+60 ||
       (p.nbf !== undefined && (!Number.isInteger(p.nbf) || p.nbf > now)) ||
       typeof p.sub !== 'string' || !p.sub || p.email !== OWNER_EMAIL || p.email_verified !== true ||
       (nonce !== undefined && (!nonce || p.nonce !== nonce))) return null;
    const jwk = await keyLookup(h.kid);
    if (!jwk || !verify('RSA-SHA256', Buffer.from(head+'.'+body), createPublicKey({key:jwk,format:'jwk'}), Buffer.from(signature,'base64url'))) return null;
    return {email: OWNER_EMAIL, sub:p.sub, exp:p.exp};
  } catch { return null; }
}
export async function ownerFromRequest(req) {
  return verifyOwner(cookieValue(req, COOKIE));
}
export function setSession(res, token, owner) {
  res.setHeader('Set-Cookie', [cookie(COOKIE, token, Math.max(0, Math.min(3600, owner.exp-Math.floor(Date.now()/1000)))), cookie(NONCE,'',0)]);
}
export function clearSession(res) {
  res.setHeader('Set-Cookie', [cookie(COOKIE,'',0),cookie(NONCE,'',0)]);
}
export async function requireOwner(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (!clientId()) {res.status(503).json({error:'Owner sign-in is awaiting Google OAuth configuration.'});return false;}
  if (!await ownerFromRequest(req)) {res.status(401).json({error:'Sign in with the authorized owner account.'});return false;}
  return true;
}
export function zeroSpend(res) {
  return res.status(403).json({error:'Zero-spend mode: external paid provider requests are disabled.',code:'ZERO_SPEND'});
}
