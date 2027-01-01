import { createHash } from 'node:crypto';
import Alert from '../models/alert.model.js';

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function normalizeAlert(input, headerIdempotencyKey) {
  const service = input.service.toLowerCase();
  const environment = input.environment.toLowerCase();
  const labels = Object.fromEntries(Object.entries(input.labels).sort(([a], [b]) => a.localeCompare(b)));
  const identity = {
    source: input.source,
    service,
    environment,
    title: input.title,
    severity: input.severity,
    labels,
    ...(input.externalId ? { externalId: input.externalId } : {}),
  };
  const idempotencyKey = headerIdempotencyKey
    ?? input.idempotencyKey
    ?? input.externalId
    ?? input.fingerprint
    ?? digest(stableStringify(identity));
  const fingerprint = input.fingerprint ?? digest(stableStringify(identity));
  const correlationKey = input.correlationKey
    ?? labels.correlation_key
    ?? input.title
      .toLowerCase()
      .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, '{id}')
      .replace(/\b\d+(?:\.\d+)?\b/g, '{n}')
      .replace(/\s+/g, ' ')
      .trim();

  return {
    source: input.source,
    externalId: input.externalId,
    idempotencyKey,
    title: input.title,
    description: input.description,
    service,
    environment,
    severity: input.severity,
    status: input.status,
    fingerprint,
    correlationKey,
    labels,
    firstSeenAt: input.occurredAt ?? new Date(),
    lastSeenAt: input.occurredAt ?? new Date(),
    rawPayload: input,
  };
}

export async function ingestAlert(input, headerIdempotencyKey, session) {
  const normalized = normalizeAlert(input, headerIdempotencyKey);
  const filter = { source: normalized.source, idempotencyKey: normalized.idempotencyKey };
  const { lastSeenAt, status, ...insertFields } = normalized;
  const update = {
    $setOnInsert: insertFields,
    $set: { lastSeenAt, status },
    $inc: { occurrenceCount: 1 },
  };
  let inserted = false;

  try {
    const result = await Alert.updateOne(filter, update, { upsert: true, session });
    inserted = result.upsertedCount === 1;
  } catch (error) {
    if (session || error.code !== 11000) throw error;
    await Alert.updateOne(filter, {
      $set: { lastSeenAt: normalized.lastSeenAt, status: normalized.status },
      $inc: { occurrenceCount: 1 },
    });
  }

  const alert = await Alert.findOne(filter).session(session ?? null).select('-rawPayload');
  if (!alert) throw new Error('Alert persistence returned no matching record');
  return { alert, inserted };
}
