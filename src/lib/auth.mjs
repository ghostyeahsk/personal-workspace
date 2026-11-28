import crypto from 'node:crypto';

const COOKIE_NAME = 'pw_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export function createAuthHelper({ password = '', secret = '' } = {}) {
  const activePassword = (password || '').trim();
  const signingSecret =
    (secret || '').trim() ||
    crypto.createHash('sha256').update(`pw-session-key:${activePassword || 'local'}`).digest('hex');

  function isEnabled() {
    return activePassword.length > 0;
  }

  function verifyPassword(candidate) {
    if (!isEnabled()) return true;
    if (typeof candidate !== 'string') return false;
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(activePassword).digest();
    return crypto.timingSafeEqual(a, b);
  }

  function signToken(now = Date.now()) {
    const payload = Buffer.from(JSON.stringify({ iat: now, exp: now + TOKEN_TTL_MS })).toString('base64url');
    const sig = crypto.createHmac('sha256', signingSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyToken(token, now = Date.now()) {
    if (!isEnabled()) return true;
    if (typeof token !== 'string' || !token.includes('.')) return false;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;

    const expected = crypto.createHmac('sha256', signingSecret).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }

    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      return typeof data.exp === 'number' && data.exp > now;
    } catch {
      return false;
    }
  }

  function parseCookies(cookieHeader = '') {
    const cookies = {};
    if (!cookieHeader) return cookies;
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) cookies[k] = decodeURIComponent(v);
    }
    return cookies;
  }

  function isRequestAuthenticated(req) {
    if (!isEnabled()) return true;
    const cookies = parseCookies(req.headers.cookie || '');
    return verifyToken(cookies[COOKIE_NAME]);
  }

  function buildSessionCookie(token) {
    const maxAge = Math.floor(TOKEN_TTL_MS / 1000);
    return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
  }

  function buildClearCookie() {
    return `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
  }

  return {
    COOKIE_NAME,
    isEnabled,
    verifyPassword,
    signToken,
    verifyToken,
    isRequestAuthenticated,
    buildSessionCookie,
    buildClearCookie,
  };
}
