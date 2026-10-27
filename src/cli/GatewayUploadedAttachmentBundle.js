import { logCaughtError } from "../composition/catchLogging.js";
/**
 * Acquires verified upload artifact leases and maps them onto Gateway attachment
 * inputs. Upload lifetime, project authorization, and integrity checking stay
 * with the injected provider; this consumer only owns exact lease release.
 */
export class GatewayUploadedAttachmentBundle {
    options;
    constructor(options) {
        this.options = options;
    }
    async resolve(input) {
        const acquired = [];
        try {
            for (const upload of input.uploads) {
                acquired.push({
                    uploadId: upload.uploadId,
                    lease: await this.options.provider.acquireAttachmentLease(upload.uploadId, input.projectKey, upload.attachmentIds),
                });
            }
        }
        catch (error) {
            logCaughtError("cli/GatewayUploadedAttachmentBundle.GatewayUploadedAttachmentBundle.resolve:44", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            await releaseLeases(acquired);
            throw error;
        }
        let releasePromise;
        return {
            attachments: acquired.flatMap(({ uploadId, lease }) => lease.attachments.map((attachment) => ({
                type: attachment.mimeType?.startsWith("image/") ? "image" : "file",
                name: attachment.name,
                path: attachment.path,
                mimeType: attachment.mimeType,
                bytes: attachment.bytes,
                metadata: {
                    uploadId,
                    attachmentId: attachment.attachmentId,
                    relativePath: attachment.relativePath,
                    sha256: attachment.sha256,
                },
            }))),
            release: () => {
                releasePromise ??= releaseLeases(acquired);
                return releasePromise;
            },
        };
    }
}
async function releaseLeases(leases) {
    const failures = [];
    for (const { lease } of [...leases].reverse()) {
        try {
            await lease.release();
        }
        catch (error) {
            logCaughtError("cli/GatewayUploadedAttachmentBundle.releaseLeases:77", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            failures.push(error);
        }
    }
    if (failures.length === 1)
        throw failures[0];
    if (failures.length > 1)
        throw new AggregateError(failures, "Failed to release uploaded attachment leases.");
}
