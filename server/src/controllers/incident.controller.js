import mongoose from 'mongoose';
import { getIncidentDetails, listIncidents } from '../services/incident-query.service.js';
import { addIncidentNote, assignIncident, changeIncidentStatus } from '../services/incident-workflow.service.js';

function requireValidId(id) {
  if (!mongoose.isValidObjectId(id)) {
    const error = new Error('Invalid incident id');
    error.status = 400;
    throw error;
  }
}

export async function getIncidents(request, response) {
  response.json(await listIncidents(request.validated.query));
}

export async function getIncident(request, response) {
  requireValidId(request.params.id);
  const details = await getIncidentDetails(request.params.id);
  if (!details) {
    response.status(404).json({ error: { message: 'Incident not found' } });
    return;
  }
  response.json(details);
}

export async function updateStatus(request, response) {
  requireValidId(request.params.id);
  const { status, expectedVersion } = request.validated.body;
  const incident = await changeIncidentStatus(request.params.id, request.user, status, expectedVersion);
  response.json({ incident });
}

export async function updateAssignment(request, response) {
  requireValidId(request.params.id);
  const { userId, expectedVersion } = request.validated.body;
  const incident = await assignIncident(request.params.id, request.user, userId, expectedVersion);
  response.json({ incident });
}

export async function addNote(request, response) {
  requireValidId(request.params.id);
  const { note, expectedVersion } = request.validated.body;
  const incident = await addIncidentNote(request.params.id, request.user, note, expectedVersion);
  response.status(201).json({ incident });
}
