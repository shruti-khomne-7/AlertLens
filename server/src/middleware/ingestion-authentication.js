import { createHash, timingSafeEqual } from 'node:crypto';

export default function requireIngestionKey(request, _response, next) {
  const supplied = request.get('x-alertlens-key');
  const configured = process.env.INGESTION_API_KEY;
  if (!configured) {
    const error = new Error('Alert ingestion is not configured');
    error.status = 503;
    next(error);
    return;
  }

  const suppliedHash = createHash('sha256').update(supplied ?? '').digest();
  const configuredHash = createHash('sha256').update(configured).digest();
  if (!supplied || !timingSafeEqual(suppliedHash, configuredHash)) {
    const error = new Error('Invalid ingestion credentials');
    error.status = 401;
    next(error);
    return;
  }
  next();
}
