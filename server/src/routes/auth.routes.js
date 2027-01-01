import { Router } from 'express';
import { addUser, currentUser, getUsers, login, logout } from '../controllers/auth.controller.js';
import { requireAuthentication, requireRoles } from '../middleware/authentication.js';
import loginRateLimit from '../middleware/login-rate-limit.js';
import validateRequest from '../middleware/validate-request.js';
import { createUserSchema, loginSchema } from '../validators/auth.validator.js';

const router = Router();

router.post('/login', loginRateLimit, validateRequest(loginSchema), login);
router.post('/logout', requireAuthentication, logout);
router.get('/me', requireAuthentication, currentUser);
router.get('/users', requireAuthentication, requireRoles('admin', 'responder'), getUsers);
router.post('/users', requireAuthentication, requireRoles('admin'), validateRequest(createUserSchema), addUser);

export default router;
