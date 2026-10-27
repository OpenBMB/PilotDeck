export function createPublicModelInvokerClient(binding) {
    return Object.freeze({
        resolveModel: (requestedModelId, signal) => binding.resolveModel(requestedModelId, signal),
        invoke: (request, options) => binding.invoke(request, options),
    });
}
/** Domain adapters must keep these namespaces distinct. */
export const PUBLIC_HOST_TASK_DOMAINS = Object.freeze({
    sopPreview: "sop_preview",
    sopApiJob: "sop_api_job",
    knowledgeIngest: "knowledge_ingest",
    fileExtract: "file_extract",
});
