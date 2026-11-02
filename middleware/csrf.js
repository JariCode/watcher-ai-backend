import crypto from 'crypto';

const csrfCookieName = 'csrfToken';
const csrfHeaderName = 'x-csrf-token';
const stateChangingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const isProduction = process.env.NODE_ENV === 'production';

export const csrfCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? 'none' : 'lax',
  partitioned: isProduction,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export function issueCsrfToken(req, res) {
  // Käytetään olemassa olevaa tokenia uudelleen, jotta usea välilehti
  // ei ylikirjoita toistensa tokenia (muuten toisen välilehden pyynnöt saisivat 403).
  const existing = req.cookies[csrfCookieName];
  if (typeof existing === 'string' && /^[a-f0-9]{64}$/.test(existing)) {
    return existing;
  }

  const token = crypto.randomBytes(32).toString('hex');
  res.cookie(csrfCookieName, token, csrfCookieOptions);
  return token;
}

export default function csrfProtection(req, res, next) {
  if (!stateChangingMethods.has(req.method)) {
    return next();
  }

  const cookieToken = req.cookies[csrfCookieName];
  const headerToken = req.get(csrfHeaderName);

  if (typeof cookieToken !== 'string' || typeof headerToken !== 'string') {
    return res.status(403).json({ error: 'CSRF-tarkistus epäonnistui.' });
  }

  // Verrataan puskureiden pituutta (ei merkkijonojen), koska ei-ASCII-merkit
  // voivat tuottaa saman merkkimäärän mutta eri tavumäärän ja timingSafeEqual heittäisi virheen.
  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);

  if (
    cookieBuffer.length !== headerBuffer.length
    || !crypto.timingSafeEqual(cookieBuffer, headerBuffer)
  ) {
    return res.status(403).json({ error: 'CSRF-tarkistus epäonnistui.' });
  }

  return next();
}