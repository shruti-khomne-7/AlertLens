import { ingestDeployment } from '../services/deployment.service.js';

export async function ingest(request, response) {
  const result = await ingestDeployment(request.validated.body);
  response.status(result.inserted ? 201 : 200).json({
    deployment: {
      id: result.deployment._id.toString(),
      source: result.deployment.source,
      externalId: result.deployment.externalId,
      service: result.deployment.service,
      environment: result.deployment.environment,
      version: result.deployment.version,
      deployedAt: result.deployment.deployedAt,
    },
    deduplicated: !result.inserted,
    associatedIncidentCount: result.associatedIncidentCount,
  });
}
