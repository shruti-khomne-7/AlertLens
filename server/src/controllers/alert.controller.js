import { ingestAlert } from '../services/alert-ingestion.service.js';
import { correlateAlert } from '../services/incident-correlation.service.js';
import { getAlertDetails, listAlerts } from '../services/incident-query.service.js';
import mongoose from 'mongoose';

export async function ingest(request, response) {
  const headerIdempotencyKey = request.get('idempotency-key')?.trim() || undefined;
  if (headerIdempotencyKey && headerIdempotencyKey.length > 300) {
    const error = new Error('Idempotency-Key must be at most 300 characters');
    error.status = 400;
    throw error;
  }

  const result = await ingestAlert(
    request.validated.body,
    headerIdempotencyKey,
  );
  const incident = result.alert.status === 'firing'
    ? await correlateAlert(result.alert._id)
    : null;
  response.status(result.inserted ? 201 : 200).json({
    alert: {
      id: result.alert._id.toString(),
      source: result.alert.source,
      title: result.alert.title,
      service: result.alert.service,
      environment: result.alert.environment,
      severity: result.alert.severity,
      status: result.alert.status,
      firstSeenAt: result.alert.firstSeenAt,
      lastSeenAt: result.alert.lastSeenAt,
      occurrenceCount: result.alert.occurrenceCount,
      incidentId: incident?._id.toString() ?? result.alert.incidentId?.toString() ?? null,
    },
    deduplicated: !result.inserted,
  });
}

export async function getAlerts(request, response) {
  response.json(await listAlerts(request.validated.query));
}

export async function getAlert(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    response.status(400).json({ error: { message: 'Invalid alert id' } });
    return;
  }
  const alert = await getAlertDetails(request.params.id);
  if (!alert) {
    response.status(404).json({ error: { message: 'Alert not found' } });
    return;
  }
  response.json({ alert });
}
