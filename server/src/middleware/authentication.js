import { findSessionUser } from '../services/auth.service.js';

export function readSessionToken(request) {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('alertlens_session='));
  return cookie?.slice('alertlens_session='.length) ?? null;
}

export async function requireAuthentication(request, _response, next) {
  try {
    const user = await findSessionUser(readSessionToken(request));
    if (!user) {
      const error = new Error('Authentication required');
      error.status = 401;
      throw error;
    }
    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRoles(...roles) {
  return function roleGuard(request, _response, next) {
    if (!request.user || !roles.includes(request.user.role)) {
      const error = new Error('Insufficient permissions');
      error.status = request.user ? 403 : 401;
      next(error);
      return;
    }
    next();
  };
}
