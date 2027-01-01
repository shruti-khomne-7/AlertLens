import { Router } from 'express';
import { getSummary } from '../controllers/dashboard.controller.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();

router.get('/summary', requireAuthentication, getSummary);

export default router;
