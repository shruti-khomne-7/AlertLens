import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import healthRoutes from './routes/health.routes.js';
import errorHandler from './middleware/error-handler.js';
import notFoundHandler from './middleware/not-found-handler.js';
import authRoutes from './routes/auth.routes.js';
import alertRoutes from './routes/alert.routes.js';
import deploymentRoutes from './routes/deployment.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import assessmentDemoRoutes from './routes/assessment-demo.routes.js';

const app = express();
// Render terminates TLS at its ingress. Trust the immediate proxy only.
if (process.env.RENDER === 'true') app.set('trust proxy', 1);
const clientBuildPath = fileURLToPath(new URL('../../client/dist', import.meta.url));

app.use(express.json({ limit: '256kb' }));
if (existsSync(clientBuildPath)) {
  app.use(express.static(clientBuildPath));
  app.get('/', (_request, response) => response.sendFile(fileURLToPath(new URL('../../client/dist/index.html', import.meta.url))));
}
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/deployments', deploymentRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/assessment-demo', assessmentDemoRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
