import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import app from '../src/app.js';
import Alert from '../src/models/alert.model.js';
import Deployment from '../src/models/deployment.model.js';
import Incident from '../src/models/incident.model.js';
import IncidentEvent from '../src/models/incident-event.model.js';
import Session from '../src/models/session.model.js';
import User from '../src/models/user.model.js';
import connectToDatabase from '../src/services/database.service.js';
import { bootstrapAdmin, createUser } from '../src/services/auth.service.js';
import { resetLoginAttempts } from '../src/middleware/login-rate-limit.js';

let mongo;
let adminCookie;

const apiKey = 'test-ingestion-key-with-more-than-thirty-two-characters';
const adminPassword = 'test-only-password-that-is-long-enough';

function alertPayload(overrides = {}) {
  return {
    source: 'test-monitor',
    externalId: 'alert-event-1',
    title: 'Checkout latency exceeded 500ms',
    description: 'p95 latency is 800ms',
    service: 'checkout',
    environment: 'production',
    severity: 'high',
    labels: { team: 'payments' },
    ...overrides,
  };
}

async function postAlert(overrides = {}, idempotencyKey = 'request-1') {
  return request(app)
    .post('/api/alerts')
    .set('x-alertlens-key', apiKey)
    .set('idempotency-key', idempotencyKey)
    .send(alertPayload(overrides));
}

async function login(email = 'admin@example.test', password = adminPassword) {
  return request(app).post('/api/auth/login').send({ email, password });
}

beforeAll(async () => {
  process.env.INGESTION_API_KEY = apiKey;
  process.env.DEPLOYMENT_LOOKBACK_MINUTES = '60';
  mongo = await MongoMemoryReplSet.create({
    binary: { version: '7.0.14' },
    replSet: { count: 1 },
  });
  await connectToDatabase(mongo.getUri());
  await bootstrapAdmin('admin@example.test', adminPassword);
}, 300_000);

beforeEach(async () => {
  resetLoginAttempts();
  await Promise.all([
    Alert.deleteMany({}),
    Deployment.deleteMany({}),
    Incident.deleteMany({}),
    IncidentEvent.deleteMany({}),
    Session.deleteMany({}),
  ]);
  const response = await login();
  expect(response.status).toBe(200);
  adminCookie = response.headers['set-cookie'][0].split(';')[0];
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

it('revokes a production session on logout', async () => {
  const previousMode = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const response = await login();
    expect(response.status).toBe(200);
    const header = response.headers['set-cookie'][0];
    expect(['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/'].every((flag) => header.includes(flag))).toBe(true);
    const cookie = header.split(';')[0];
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(logout.status).toBe(204);
    expect(logout.headers['set-cookie'][0].includes('Secure')).toBe(true);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
  } finally {
    if (previousMode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousMode;
  }
});

describe('persisted alert and incident workflows', () => {
  it('deduplicates retries, counts occurrences once per delivery, and creates one incident', async () => {
    const first = await postAlert();
    const retry = await postAlert();

    expect(first.status, JSON.stringify(first.body)).toBe(201);
    expect(retry.status).toBe(200);
    expect(retry.body.deduplicated).toBe(true);
    expect(retry.body.alert.id).toBe(first.body.alert.id);
    expect(retry.body.alert.incidentId).toBe(first.body.alert.incidentId);
    expect(await Alert.countDocuments()).toBe(1);
    expect(await Incident.countDocuments()).toBe(1);
    expect((await Alert.findOne()).occurrenceCount).toBe(2);
    expect((await Incident.findOne()).alertCount).toBe(1);
  });

  it('recovers concurrent duplicate deliveries to one alert and one active incident', async () => {
    const responses = await Promise.all([
      postAlert({}, 'parallel-retry'),
      postAlert({}, 'parallel-retry'),
      postAlert({}, 'parallel-retry'),
    ]);

    expect(responses.every((response) => [200, 201].includes(response.status))).toBe(true);
    expect(await Alert.countDocuments()).toBe(1);
    expect(await Incident.countDocuments()).toBe(1);
    expect((await Incident.findOne()).alertCount).toBe(1);
  });

  it('correlates concurrent distinct alerts into one incident with an accurate count', async () => {
    const responses = await Promise.all([
      postAlert({ externalId: 'distinct-a', correlationKey: 'same-group' }, 'distinct-a'),
      postAlert({ externalId: 'distinct-b', correlationKey: 'same-group' }, 'distinct-b'),
    ]);

    expect(responses.every((response) => response.status === 201)).toBe(true);
    expect(responses[0].body.alert.incidentId).toBe(responses[1].body.alert.incidentId);
    expect(await Incident.countDocuments()).toBe(1);
    expect((await Incident.findOne()).alertCount).toBe(2);
    expect(await Alert.countDocuments()).toBe(2);
  });

  it('groups matching service/environment/correlation keys and keeps different services separate', async () => {
    const first = await postAlert({ externalId: 'a', correlationKey: 'database-pool' }, 'a');
    const second = await postAlert({ externalId: 'b', correlationKey: 'database-pool' }, 'b');
    const other = await postAlert({ externalId: 'c', service: 'catalog', correlationKey: 'database-pool' }, 'c');

    expect(second.body.alert.incidentId).toBe(first.body.alert.incidentId);
    expect(other.body.alert.incidentId).not.toBe(first.body.alert.incidentId);
    expect(await Incident.countDocuments()).toBe(2);
  });

  it('associates only matching deployments inside the preceding lookback window', async () => {
    const incidentAt = new Date();
    const recent = new Date(incidentAt.getTime() - 59 * 60 * 1000);
    const old = new Date(incidentAt.getTime() - 61 * 60 * 1000);
    const farDeployment = await request(app)
      .post('/api/deployments')
      .set('x-alertlens-key', apiKey)
      .send({
        source: 'test-ci',
        externalId: 'old-deploy',
        service: 'checkout',
        environment: 'production',
        version: 'v1',
        deployedAt: old,
      });
    const nearDeployment = await request(app)
      .post('/api/deployments')
      .set('x-alertlens-key', apiKey)
      .send({
        source: 'test-ci',
        externalId: 'recent-deploy',
        service: 'checkout',
        environment: 'production',
        version: 'v2',
        deployedAt: recent,
      });
    const result = await postAlert({
      externalId: 'window-test',
      occurredAt: incidentAt.toISOString(),
    }, 'window-test');

    expect(farDeployment.status).toBe(201);
    expect(nearDeployment.status).toBe(201);
    expect(result.status).toBe(201);
    const evidence = await IncidentEvent.find({ incidentId: result.body.alert.incidentId, type: 'deployment_associated' });
    expect(evidence).toHaveLength(1);
    expect(evidence[0].deploymentId.toString()).toBe(nearDeployment.body.deployment.id);
    expect(evidence[0].details.possibleContributor).toBe(true);
  });

  it('uses optimistic concurrency for status transitions and preserves notes in the timeline', async () => {
    const ingested = await postAlert();
    const incidentId = ingested.body.alert.incidentId;
    const incident = await Incident.findById(incidentId);

    const changed = await request(app)
      .patch(`/api/incidents/${incidentId}/status`)
      .set('cookie', adminCookie)
      .send({ status: 'acknowledged', expectedVersion: incident.version });
    const stale = await request(app)
      .patch(`/api/incidents/${incidentId}/status`)
      .set('cookie', adminCookie)
      .send({ status: 'investigating', expectedVersion: incident.version });
    const noted = await request(app)
      .post(`/api/incidents/${incidentId}/notes`)
      .set('cookie', adminCookie)
      .send({ note: 'Checking upstream dependency health.', expectedVersion: changed.body.incident.version });
    const details = await request(app).get(`/api/incidents/${incidentId}`).set('cookie', adminCookie);

    expect(changed.status).toBe(200);
    expect(stale.status).toBe(409);
    expect(noted.status).toBe(201);
    expect(details.body.events.some((event) => event.details.note === 'Checking upstream dependency health.')).toBe(true);
  });

  it('denies viewer mutations and rejects invalid search cursors', async () => {
    const viewerPassword = 'viewer-test-password-is-long-enough';
    await createUser({
      email: 'viewer@example.test',
      displayName: 'Viewer',
      password: viewerPassword,
      role: 'viewer',
    });
    const viewerLogin = await login('viewer@example.test', viewerPassword);
    const viewerCookie = viewerLogin.headers['set-cookie'][0].split(';')[0];
    const incident = await postAlert({}, 'viewer-target');
    const denied = await request(app)
      .patch(`/api/incidents/${incident.body.alert.incidentId}/status`)
      .set('cookie', viewerCookie)
      .send({ status: 'acknowledged', expectedVersion: 1 });
    const badCursor = await request(app)
      .get('/api/incidents?cursor=not-valid')
      .set('cookie', adminCookie);

    expect(denied.status).toBe(403);
    expect(badCursor.status).toBe(400);
  });

  it('allows administrator user provisioning and denies it to responder and viewer roles', async () => {
    const viewerPassword = 'viewer-test-password-is-long-enough';
    const responderPassword = 'responder-test-password-is-long-enough';
    await createUser({
      email: 'provision-viewer@example.test',
      displayName: 'Provision Viewer',
      password: viewerPassword,
      role: 'viewer',
    });
    await createUser({
      email: 'provision-responder@example.test',
      displayName: 'Provision Responder',
      password: responderPassword,
      role: 'responder',
    });
    const viewerLogin = await login('provision-viewer@example.test', viewerPassword);
    const responderLogin = await login('provision-responder@example.test', responderPassword);
    const adminCreate = await request(app)
      .post('/api/auth/users')
      .set('cookie', adminCookie)
      .send({
        email: 'created-by-admin@example.test',
        displayName: 'Created By Admin',
        password: 'created-user-password-is-long-enough',
        role: 'responder',
      });
    const viewerCreate = await request(app)
      .post('/api/auth/users')
      .set('cookie', viewerLogin.headers['set-cookie'][0].split(';')[0])
      .send({
        email: 'created-by-viewer@example.test',
        displayName: 'Created By Viewer',
        password: 'created-user-password-is-long-enough',
        role: 'responder',
      });
    const responderCreate = await request(app)
      .post('/api/auth/users')
      .set('cookie', responderLogin.headers['set-cookie'][0].split(';')[0])
      .send({
        email: 'created-by-responder@example.test',
        displayName: 'Created By Responder',
        password: 'created-user-password-is-long-enough',
        role: 'viewer',
      });

    expect(adminCreate.status).toBe(201);
    expect(adminCreate.body.user.role).toBe('responder');
    expect(viewerCreate.status).toBe(403);
    expect(responderCreate.status).toBe(403);
    expect(await User.findOne({ email: 'created-by-admin@example.test' })).not.toBeNull();
    expect(await User.findOne({ email: 'created-by-viewer@example.test' })).toBeNull();
    expect(await User.findOne({ email: 'created-by-responder@example.test' })).toBeNull();
  });

  it('rejects unauthenticated ingestion and malformed alert payloads', async () => {
    const unauthorized = await request(app).post('/api/alerts').send(alertPayload());
    const invalid = await request(app)
      .post('/api/alerts')
      .set('x-alertlens-key', apiKey)
      .send({ ...alertPayload(), severity: 'urgent' });

    expect(unauthorized.status).toBe(401);
    expect(invalid.status).toBe(400);
    expect(await Alert.countDocuments()).toBe(0);
  });

  it('paginates alert results without repeating records', async () => {
    for (const [index, title] of ['alpha', 'beta', 'gamma'].entries()) {
      await postAlert({
        externalId: `page-${index}`,
        title,
        correlationKey: `group-${index}`,
      }, `page-${index}`);
    }

    const first = await request(app).get('/api/alerts?limit=2').set('cookie', adminCookie);
    const second = await request(app)
      .get(`/api/alerts?limit=2&cursor=${encodeURIComponent(first.body.nextCursor)}`)
      .set('cookie', adminCookie);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body.items).toHaveLength(2);
    expect(second.body.items).toHaveLength(1);
    expect(new Set([...first.body.items, ...second.body.items].map(({ _id }) => _id)).size).toBe(3);
  });
});
