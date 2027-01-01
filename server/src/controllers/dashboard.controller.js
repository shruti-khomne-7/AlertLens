import { getDashboardSummary } from '../services/dashboard.service.js';

export async function getSummary(_request, response) {
  response.json(await getDashboardSummary());
}
