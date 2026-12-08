import {expect, it} from 'vitest';
import {deploymentCatalogue} from '../src/deployment-catalogue.js';

it('requires build-verified production assets and refuses variable overrides', () => {
  expect(()=>deploymentCatalogue({NODE_ENV:'production'},null)).toThrow('requires');
  expect(deploymentCatalogue({},null)).toBeUndefined(); // Local/test compatibility only.
  const baked={reviewed:true};
  expect(deploymentCatalogue({NODE_ENV:'production'},baked)).toBe(baked);
  for (const key of ['WFI_WORKFLOW_CATALOGUE_GZIP_BASE64','WFI_WORKFLOW_CATALOGUE_GZIP_BASE64_8']) {
    expect(()=>deploymentCatalogue({[key]:'replacement'},baked)).toThrow('Remove workflow catalogue');
  }
});
