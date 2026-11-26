// Login único: una sola contraseña compartida (APP_PASSWORD, variable de
// entorno en Vercel) protege toda la app. No hay usuarios/contraseñas por
// persona — después del login se elige un perfil (ver /api/me, /api/profile),
// que es solo identificación para la vista, no una segunda capa de seguridad.
// Usa Web Crypto (crypto.subtle) a propósito: el middleware corre en el
// runtime Edge, que no tiene el módulo `crypto` de Node.
export const SESSION_COOKIE_NAME = 'kj_session';
export const PROFILE_COOKIE_NAME = 'kj_profile';
const SESSION_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 días
export const SESSION_MAX_AGE_SECONDS = Math.floor(SESSION_TTL_MS / 1000);

async function hmac(message, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function checkPassword(password) {
  const secret = process.env.APP_PASSWORD;
  if (!secret || typeof password !== 'string' || !password) return false;
  return timingSafeEqual(password, secret);
}

export async function createSessionToken() {
  const secret = process.env.APP_PASSWORD;
  if (!secret) throw new Error('Falta APP_PASSWORD en el entorno');
  const exp = Date.now() + SESSION_TTL_MS;
  const sig = await hmac(String(exp), secret);
  return `${exp}.${sig}`;
}

export async function verifySessionToken(token) {
  const secret = process.env.APP_PASSWORD;
  if (!secret || !token || typeof token !== 'string') return false;
  const [expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!exp || Number.isNaN(exp) || Date.now() > exp) return false;
  const expected = await hmac(expStr, secret);
  return timingSafeEqual(sig || '', expected);
}
