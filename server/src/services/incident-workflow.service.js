import mongoose from 'mongoose';
import Incident from '../models/incident.model.js';
import IncidentEvent from '../models/incident-event.model.js';
import User from '../models/user.model.js';

const transitions = {
  open: ['acknowledged', 'investigating', 'resolved'],
  acknowledged: ['open', 'investigating', 'resolved'],
  investigating: ['open', 'acknowledged', 'resolved'],
  resolved: [],
};

async function mutateIncident(id, expectedVersion, actorId, change, event) {
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await Incident.findOneAndUpdate(
        { _id: id, version: expectedVersion },
        { $set: change, $inc: { version: 1 } },
        { returnDocument: 'after', runValidators: true, session },
      );
      if (!updated) {
        const exists = await Incident.exists({ _id: id }).session(session);
        const error = new Error(exists ? 'Incident changed; refresh and retry' : 'Incident not found');
        error.status = exists ? 409 : 404;
        throw error;
      }
      await IncidentEvent.create(
        [{
          incidentId: updated._id,
          type: event.type,
          actorId,
          details: event.details,
          occurredAt: new Date(),
        }],
        { session },
      );
    });
    return updated;
  } finally {
    await session.endSession();
  }
}

export async function changeIncidentStatus(id, actor, status, expectedVersion) {
  const current = await Incident.findById(id).select('status');
  if (!current) {
    const error = new Error('Incident not found');
    error.status = 404;
    throw error;
  }
  if (!transitions[current.status].includes(status)) {
    const error = new Error(`Cannot transition incident from ${current.status} to ${status}`);
    error.status = 409;
    throw error;
  }
  return mutateIncident(
    id,
    expectedVersion,
    actor.id,
    { status, resolvedAt: status === 'resolved' ? new Date() : null, resolvedBy: status === 'resolved' ? actor.id : null },
    { type: 'status_changed', details: { from: current.status, to: status } },
  );
}

export async function assignIncident(id, actor, userId, expectedVersion) {
  if (userId) {
    const assignee = await User.findOne({ _id: userId, disabledAt: null }).select('_id');
    if (!assignee) {
      const error = new Error('Assignee not found or disabled');
      error.status = 400;
      throw error;
    }
  }
  return mutateIncident(
    id,
    expectedVersion,
    actor.id,
    { assigneeId: userId },
    { type: 'assigned', details: { assigneeId: userId } },
  );
}

export async function addIncidentNote(id, actor, note, expectedVersion) {
  return mutateIncident(
    id,
    expectedVersion,
    actor.id,
    {},
    { type: 'note_added', details: { note } },
  );
}
