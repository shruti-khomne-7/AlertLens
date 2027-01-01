import { Router } from 'express';
import { getAlert, getAlerts, ingest } from '../controllers/alert.controller.js';
import requireIngestionKey from '../middleware/ingestion-authentication.js';
import validateRequest from '../middleware/validate-request.js';
import { alertIngestionSchema } from '../validators/alert.validator.js';
import { requireAuthentication } from '../middleware/authentication.js';
import { alertListSchema } from '../validators/incident.validator.js';

const router = Router();

router.post('/', requireIngestionKey, validateRequest(alertIngestionSchema), ingest);
router.get('/', requireAuthentication, validateRequest(alertListSchema, 'query'), getAlerts);
router.get('/:id', requireAuthentication, getAlert);

export default router;
