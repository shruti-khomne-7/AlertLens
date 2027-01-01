import { Router } from 'express';
import { demoCredentials, isAssessmentDemoEnabled } from '../config/assessment-demo.js';
import { requireAuthentication } from '../middleware/authentication.js';
import { generateDemoIncident } from '../services/assessment-demo.service.js';

const router = Router();

router.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  if (!isAssessmentDemoEnabled()) return response.sendStatus(404);
  next();
});

router.get('/access', (_request, response) => response.json(demoCredentials));

router.post('/incident', requireAuthentication, async (request, response) => {
  if (!request.user.assessmentDemo || request.user.role !== 'viewer') return response.sendStatus(403);
  if (!request.is('application/json')) return response.sendStatus(415);
  const result = await generateDemoIncident();
  response.status(result.generated ? 201 : 200).json(result);
});

export default router;
