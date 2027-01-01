import mongoose from 'mongoose';
import Alert from '../models/alert.model.js';
import Incident from '../models/incident.model.js';
import IncidentEvent from '../models/incident-event.model.js';
import { associateRecentDeployments } from './deployment.service.js';

const activeStatuses = ['open', 'acknowledged', 'investigating'];
const severityRank = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };

function incidentTitle(alert) {
  return `${alert.service}: ${alert.title}`;
}

async function correlateInTransaction(alertId, session) {
  const alert = await Alert.findById(alertId).session(session);
  if (!alert) throw new Error('Cannot correlate an alert that does not exist');
  if (alert.status !== 'firing') return null;
  if (alert.incidentId) return Incident.findById(alert.incidentId).session(session);

  const identity = {
    service: alert.service,
    environment: alert.environment,
    correlationKey: alert.correlationKey,
  };
  let incident = await Incident.findOne({ ...identity, status: { $in: activeStatuses } }).session(session);
  let created = false;

  if (!incident) {
    [incident] = await Incident.create(
      [{
        ...identity,
        title: incidentTitle(alert),
        status: 'open',
        severity: alert.severity,
        firstAlertAt: alert.firstSeenAt,
        lastAlertAt: alert.lastSeenAt,
        alertCount: 1,
      }],
      { session },
    );
    created = true;
  }

  const linkResult = await Alert.updateOne(
    { _id: alert._id, incidentId: null },
    { $set: { incidentId: incident._id } },
    { session },
  );
  if (linkResult.modifiedCount === 0) {
    return Incident.findById(alert.incidentId ?? (await Alert.findById(alert._id).session(session)).incidentId).session(session);
  }

  if (!created) incident.alertCount += 1;
  if (alert.lastSeenAt > incident.lastAlertAt) incident.lastAlertAt = alert.lastSeenAt;
  if (alert.firstSeenAt < incident.firstAlertAt) incident.firstAlertAt = alert.firstSeenAt;
  if (severityRank[alert.severity] > severityRank[incident.severity]) incident.severity = alert.severity;
  incident.version += 1;
  await incident.save({ session });

  await IncidentEvent.create(
    [{
      incidentId: incident._id,
      type: created ? 'created' : 'alert_linked',
      alertId: alert._id,
      occurredAt: alert.lastSeenAt,
      details: { alertTitle: alert.title, severity: alert.severity },
    }],
    { session },
  );
  await associateRecentDeployments(incident, session);
  return incident;
}

export async function correlateAlert(alertId, transaction) {
  if (transaction) return correlateInTransaction(alertId, transaction);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      let incident;
      await session.withTransaction(async () => {
        incident = await correlateInTransaction(alertId, session);
      });
      return incident;
    } catch (error) {
      if (error.code !== 11000 || attempt > 0) throw error;
      const alert = await Alert.findById(alertId);
      if (alert?.incidentId) return Incident.findById(alert.incidentId);
    } finally {
      await session.endSession();
    }
  }
  throw new Error('Could not safely correlate alert after a duplicate-key race');
}
