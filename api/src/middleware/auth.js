import { adminAuth } from '../config/firebase.js';
import { HttpError } from './errors.js';

// Exige "Authorization: Bearer <ID token do Firebase>" e preenche req.user.
export async function requireAuth(req, res, next) {
  try {
    const match = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
    if (!match) {
      throw new HttpError(401, 'unauthorized', 'Envie o cabeçalho Authorization: Bearer <token>.');
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(match[1]);
    } catch (e) {
      const code = (e && e.code) || '';
      if (code === 'auth/id-token-expired') {
        throw new HttpError(401, 'token_expired', 'Sessão expirada. Faça login novamente.');
      }
      // Falha de rede/infra ao verificar não é culpa do cliente: vira erro 500.
      if (code === 'auth/internal-error' || code.startsWith('app/')) throw e;
      throw new HttpError(401, 'invalid_token', 'Token inválido.');
    }

    req.user = { uid: decoded.uid, email: decoded.email || null };
    next();
  } catch (e) {
    next(e);
  }
}