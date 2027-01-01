import { Router } from 'express';
import { ingest } from '../controllers/deployment.controller.js';
import requireIngestionKey from '../middleware/ingestion-authentication.js';
import validateRequest from '../middleware/validate-request.js';
import { deploymentIngestionSchema } from '../validators/deployment.validator.js';

const router = Router();

router.post('/', requireIngestionKey, validateRequest(deploymentIngestionSchema), ingest);

export default router;
