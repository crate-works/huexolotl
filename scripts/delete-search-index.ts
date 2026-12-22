import { confirm } from '@inquirer/prompts';
import { Client } from '@opensearch-project/opensearch';
import { config } from '../src/configuration.ts';
import { logger } from '../src/logger.ts';
import { deleteSearchIndex } from '../src/search-backend.ts';

const index = config.search.entityIndex;
const confirmed = await confirm({ message: `Delete the OpenSearch index "${index}"?`, default: false });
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
