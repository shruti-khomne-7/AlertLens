import Deployment from '../models/deployment.model.js';
import Incident from '../models/incident.model.js';
import IncidentEvent from '../models/incident-event.model.js';

function lookbackMilliseconds() {
  const minutes = Number(process.env.DEPLOYMENT_LOOKBACK_MINUTES ?? 60);
  return minutes * 60 * 1000;
}

async function createAssociation(incident, deployment, session) {
  if (session) {
    const existing = await IncidentEvent.findOne({
      incidentId: incident._id,
      deploymentId: deployment._id,
      type: 'deployment_associated',
    }).session(session);
    if (existing) return null;
  }

  try {
    const [event] = await IncidentEvent.create(
      [{
        incidentId: incident._id,
        deploymentId: deployment._id,
        type: 'deployment_associated',
        occurredAt: deployment.deployedAt,
        details: {
          version: deployment.version,
          deployedAt: deployment.deployedAt,
          possibleContributor: true,
          minutesBeforeIncident: Math.round((incident.firstAlertAt - deployment.deployedAt) / 60000),
          evidence: 'Matching service and environment; deployment preceded the first alert within the configured lookback.',
        },
      }],
      session ? { session } : undefined,
    );
    return event;
  } catch (error) {
    if (error.code !== 11000) throw error;
    return null;
  }
}

export async function associateDeploymentWithIncidents(deployment, session) {
  const start = new Date(deployment.deployedAt.getTime() - lookbackMilliseconds());
  const incidents = await Incident.find({
    service: deployment.service,
    environment: deployment.environment,
    firstAlertAt: { $gte: deployment.deployedAt, $lte: new Date(deployment.deployedAt.getTime() + lookbackMilliseconds()) },
  }).session(session ?? null);
  const events = [];

  for (const incident of incidents) {
    if (deployment.deployedAt < start || deployment.deployedAt > incident.firstAlertAt) continue;
    const event = await createAssociation(incident, deployment, session);
    if (event) events.push(event);
  }
  return events;
}

export async function ingestDeployment(input, session) {
  const deployedAt = input.deployedAt;
  const identity = { source: input.source, externalId: input.externalId };
  const update = {
    $setOnInsert: {
      ...input,
      service: input.service.toLowerCase(),
      environment: input.environment.toLowerCase(),
    },
  };
  let inserted;
  try {
    const result = await Deployment.updateOne(identity, update, { upsert: true, session });
    inserted = result.upsertedCount === 1;
  } catch (error) {
    if (session || error.code !== 11000) throw error;
    inserted = false;
  }
  const deployment = await Deployment.findOne(identity).session(session ?? null);
  if (!deployment) throw new Error('Deployment persistence returned no matching record');
  const events = await associateDeploymentWithIncidents(deployment, session);
  return { deployment, inserted, associatedIncidentCount: events.length };
}

export async function associateRecentDeployments(incident, session) {
  const start = new Date(incident.firstAlertAt.getTime() - lookbackMilliseconds());
  const deployments = await Deployment.find({
    service: incident.service,
    environment: incident.environment,
    deployedAt: { $gte: start, $lte: incident.firstAlertAt },
  }).session(session ?? null);
  const events = [];
  for (const deployment of deployments) {
    const event = await createAssociation(incident, deployment, session);
    if (event) events.push(event);
  }
  return events;
}
