import Alert from '../models/alert.model.js';
import Incident from '../models/incident.model.js';
import IncidentEvent from '../models/incident-event.model.js';
import { escapeSearch, paginate } from './pagination.service.js';

export async function listIncidents(filters) {
  const query = {};
  for (const field of ['status', 'severity', 'service', 'environment']) {
    if (filters[field]) query[field] = field === 'service' || field === 'environment'
      ? filters[field].toLowerCase()
      : filters[field];
  }
  if (filters.search) {
    const literal = new RegExp(escapeSearch(filters.search), 'i');
    query.$or = [{ title: literal }, { service: literal }, { environment: literal }, { correlationKey: literal }];
  }
  return paginate(Incident, query, filters.limit, filters.cursor);
}

export async function getIncidentDetails(id) {
  const incident = await Incident.findById(id).populate('assigneeId', 'displayName email role').lean();
  if (!incident) return null;
  const [alerts, events] = await Promise.all([
    Alert.find({ incidentId: id }).sort({ firstSeenAt: -1 }).limit(100).select('-rawPayload').lean(),
    IncidentEvent.find({ incidentId: id })
      .sort({ occurredAt: 1, _id: 1 })
      .limit(200)
      .populate('actorId', 'displayName email')
      .populate('alertId', 'title severity service environment firstSeenAt')
      .populate('deploymentId', 'service environment version deployedAt actor url')
      .lean(),
  ]);
  return { incident, alerts, events };
}

export async function listAlerts(filters) {
  const query = {};
  for (const field of ['status', 'severity', 'service', 'environment']) {
    if (filters[field]) query[field] = field === 'service' || field === 'environment'
      ? filters[field].toLowerCase()
      : filters[field];
  }

  if (filters.search) {
    const literal = new RegExp(escapeSearch(filters.search), 'i');
    query.$or = [{ title: literal }, { description: literal }, { source: literal }, { service: literal }];
  }
  return paginate(Alert, query, filters.limit, filters.cursor, '-rawPayload');
}

export async function getAlertDetails(id) {
  const alert = await Alert.findById(id)
    .select('-rawPayload')
    .populate('incidentId', 'title status severity service environment')
    .lean();
  return alert;
}
