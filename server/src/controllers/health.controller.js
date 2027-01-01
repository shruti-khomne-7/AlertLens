import { getDatabaseHealth } from '../services/database.service.js';

export function getHealth(_request, response) {
  const database = getDatabaseHealth();
  const healthy = database.connected;

  response.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'error',
    database,
  });
}
