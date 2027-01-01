import Alert from '../models/alert.model.js';
import Incident from '../models/incident.model.js';

export async function getDashboardSummary() {
  const [openIncidents, firingAlerts, criticalIncidents, recentIncidents, severityRows] = await Promise.all([
    Incident.countDocuments({ status: { $ne: 'resolved' } }),
    Alert.countDocuments({ status: 'firing' }),
    Incident.countDocuments({ status: { $ne: 'resolved' }, severity: 'critical' }),
    Incident.find({ status: { $ne: 'resolved' } })
      .sort({ lastAlertAt: -1 })
      .limit(5)
      .select('title service environment severity status lastAlertAt alertCount')
      .lean(),
    Incident.aggregate([
      { $match: { status: { $ne: 'resolved' } } },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
  ]);
  const incidentsBySeverity = Object.fromEntries(severityRows.map(({ _id, count }) => [_id, count]));
  return { openIncidents, firingAlerts, criticalIncidents, recentIncidents, incidentsBySeverity };
}
