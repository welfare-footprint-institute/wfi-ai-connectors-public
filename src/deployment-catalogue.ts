/** The production image carries its reviewed catalogue, not editable workflow text in variables. */
import { workflowCatalogueInputFromEnvironment } from './workflow-mcp.js';
import committed from './deployment-catalogue.json' with {type:'json'};

export function deploymentCatalogue(env: NodeJS.ProcessEnv, baked: unknown = committed): unknown {
  if (baked === null) {
    if (env.NODE_ENV === 'production') throw new Error('Production requires the build-verified catalogue');
    return workflowCatalogueInputFromEnvironment(env);
  }
  if (Object.keys(env).some(k => k.startsWith('WFI_WORKFLOW_CATALOGUE'))) {
    throw new Error('Remove workflow catalogue variables; this image uses reviewed build assets');
  }
  return baked;
}
