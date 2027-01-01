import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { demoCredentials, demoDatabase } from '../src/config/assessment-demo.js';
import { bootstrapDemoViewer, createUser } from '../src/services/auth.service.js';
import connectToDatabase from '../src/services/database.service.js';

let mongo;

beforeAll(async () => {
  vi.stubEnv('ASSESSMENT_DEMO', 'true');
  vi.stubEnv('DEPLOYMENT_LOOKBACK_MINUTES', '1');
  mongo = await MongoMemoryReplSet.create({ binary: { version: '7.0.14' }, replSet: { count: 1 } });
  await expect(connectToDatabase(mongo.getUri('other_db'), { requiredDatabase: demoDatabase }))
    .rejects.toThrow('dedicated MongoDB database');
  await connectToDatabase(mongo.getUri(demoDatabase), { requiredDatabase: demoDatabase });
  await bootstrapDemoViewer();
  await bootstrapDemoViewer();
}, 300_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await mongoose.disconnect();
  await mongo?.stop();
});

it('isolates and correlates one fixed demo scenario even when judges click concurrently', async () => {
  const access = await request(app).get('/api/assessment-demo/access');
  expect(access.status).toBe(200);
  expect(access.body).toEqual(demoCredentials);
  const generate = (agent) => agent.post('/api/assessment-demo/incident').send({});
  expect((await generate(request(app))).status).toBe(401);

  const ordinary = { email: 'ordinary@example.test', password: 'Ordinary-viewer-fixture-01!' };
  await createUser({ ...ordinary, displayName: 'Ordinary viewer', role: 'viewer' });
  const otherViewer = request.agent(app);
  expect((await otherViewer.post('/api/auth/login').send(ordinary)).status).toBe(200);
  expect((await generate(otherViewer)).status).toBe(403);

  const judge = request.agent(app);
  const login = await judge.post('/api/auth/login').send(access.body);
  expect(login.status).toBe(200);
  expect(login.body.user).toMatchObject({ role: 'viewer', assessmentDemo: true });
  expect((await judge.get('/api/auth/users')).status).toBe(403);
  expect((await judge.post('/api/assessment-demo/incident')).status).toBe(415);
  const before = await judge.get('/api/dashboard/summary');
  const runs = await Promise.all([generate(judge), generate(judge)]);
  expect(runs.map((run) => run.status).sort()).toEqual([200, 201]);
  const incidentId = runs[0].body.incidentId;
  expect(runs[1].body.incidentId).toBe(incidentId);
  expect((await generate(judge)).body).toEqual({ incidentId, generated: false });

  const detail = await judge.get(`/api/incidents/${incidentId}`);
  expect(detail.status).toBe(200);
  expect(detail.body.incident).toMatchObject({ alertCount: 2, severity: 'critical', environment: 'assessment-demo' });
  expect(detail.body.alerts.map((alert) => alert.occurrenceCount).sort()).toEqual([1, 2]);
  expect(detail.body.alerts.every((alert) => alert.labels.synthetic === 'true')).toBe(true);
  expect(detail.body.events.map((event) => event.type).sort())
    .toEqual(['alert_linked', 'created', 'deployment_associated']);
  expect(detail.body.events.find((event) => event.type === 'deployment_associated').deploymentId.version)
    .toBe('v2.18.4-demo');
  expect((await judge.patch(`/api/incidents/${incidentId}/status`).send({})).status).toBe(403);
  const after = await judge.get('/api/dashboard/summary');
  expect(after.body.openIncidents).toBe(before.body.openIncidents + 1);
  expect(after.body.firingAlerts).toBe(before.body.firingAlerts + 2);

  vi.stubEnv('ASSESSMENT_DEMO', 'false');
  expect((await request(app).get('/api/assessment-demo/access')).status).toBe(404);
  expect((await judge.get('/api/auth/me')).status).toBe(401);
  expect((await request(app).post('/api/auth/login').send(demoCredentials)).status).toBe(401);
});
