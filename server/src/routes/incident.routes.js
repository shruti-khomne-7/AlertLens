import { Router } from 'express';
import {
  addNote,
  getIncident,
  getIncidents,
  updateAssignment,
  updateStatus,
} from '../controllers/incident.controller.js';
import { requireAuthentication, requireRoles } from '../middleware/authentication.js';
import validateRequest from '../middleware/validate-request.js';
import {
  assignmentSchema,
  incidentListSchema,
  noteSchema,
  statusChangeSchema,
} from '../validators/incident.validator.js';

const router = Router();
const responders = requireRoles('admin', 'responder');

router.use(requireAuthentication);
router.get('/', validateRequest(incidentListSchema, 'query'), getIncidents);
router.get('/:id', getIncident);
router.patch('/:id/status', responders, validateRequest(statusChangeSchema), updateStatus);
router.patch('/:id/assignee', responders, validateRequest(assignmentSchema), updateAssignment);
router.post('/:id/notes', responders, validateRequest(noteSchema), addNote);

export default router;
