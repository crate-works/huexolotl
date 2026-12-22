import { Client } from '@opensearch-project/opensearch';
import { config } from '../src/configuration.ts';
import { logger } from '../src/logger.ts';
import { deleteSearchIndex } from '../src/search-backend.ts';
import { confirmDestructiveAction } from './confirmation.ts';

const index = config.search.entityIndex;
const confirmed = await confirmDestructiveAction(`Delete the OpenSearch index "${index}"?`);
if (!confirmed) {
  logger.info({ index }, 'OpenSearch index deletion cancelled');
  process.exit(1);
}

const opensearch = new Client({ node: config.opensearchUrl });
try {
  await deleteSearchIndex(opensearch);
  logger.info({ index }, 'Deleted the OpenSearch index');
} finally {
  await opensearch.close();
}
