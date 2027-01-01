const attempts = new Map();
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 10;

export function resetLoginAttempts() {
  attempts.clear();
}

export default function loginRateLimit(request, _response, next) {
  const now = Date.now();
  const key = request.ip;
  const record = attempts.get(key);
  if (!record || record.resetAt <= now) {
    if (attempts.size > 5000) {
      for (const [ip, value] of attempts) {
        if (value.resetAt <= now) attempts.delete(ip);
      }
    }
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    next();
    return;
  }

  if (record.count >= MAX_ATTEMPTS) {
    const error = new Error('Too many login attempts');
    error.status = 429;
    next(error);
    return;
  }
  record.count += 1;
  next();
}
