import { randomUUID } from 'node:crypto';
import { KNOWLEDGE_CORE_OPERATIONS } from '../../src/composition/knowledgeCoreOperations.mjs';
import { logUiServerCatch } from './utils/catchLog.js';

export function knowledgeRequestOutcome(operation, input = {}) {
  const resources = Object.fromEntries(Object.entries(input).filter(([key, value]) =>
    ['knowledge_base_id', 'knowledgeBaseId', 'document_id', 'documentId', 'job_id', 'jobId', 'bucket_id', 'chunk_id', 'concept_id', 'suggestion_id', 'path'].includes(key)
    && typeof value === 'string'));
  return { outcome: 'result_unknown', operation, correlationId: randomUUID(), resources,
    recovery: { action: 'query_original_owner', owner: 'knowledge', automaticReplay: false }, retryable: false };
}

export function isKnowledgeMutation(operation) {
  return KNOWLEDGE_CORE_OPERATIONS[operation]?.write === true;
}

export function sendKnowledgeRequestError(res, error, unknown) {
  logUiServerCatch('knowledge.request', error);
  if (unknown) {
    const message = 'Knowledge write result is unknown. Query the original owner before another write.';
    return res.status(503).json({ detail: message, outcome: 'result_unknown', error: {
      code: 'RESULT_UNKNOWN', message, details: unknown, retryable: false,
    } });
  }
  return res.status(error.status || 503).json({ detail: error.status ? error.message : 'Knowledge service unavailable' });
}
