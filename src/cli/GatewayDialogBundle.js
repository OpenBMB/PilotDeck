import { AttachmentResolver, } from "../context/index.js";
import { UploadStore, } from "../gateway/dialog/UploadStore.js";
import { GatewayAttachmentTurnComposer } from "../gateway/dialog/GatewayAttachmentTurnComposer.js";
import { createDialogProjectRegistry, } from "../gateway/dialog/projectRegistry.js";
import { describeWebProject, listWebProjects, } from "../web/server/listProjects.js";
import { GatewayUploadedAttachmentBundle } from "./GatewayUploadedAttachmentBundle.js";
/**
 * Application composition for dialog projects, browser uploads, and
 * model-visible attachments. Each provider remains the source of truth for
 * its own state: project metadata comes from the web catalog, UploadStore
 * owns artifact retention, AttachmentResolver owns model projection, and the
 * turn composer owns only the resulting Gateway input projection.
 */
export class GatewayDialogBundle {
    projects;
    uploads;
    uploadedAttachments;
    attachmentResolver;
    attachmentTurnComposer;
    constructor(options) {
        const projectCatalog = {
            list: () => listWebProjects({
                pilotHome: options.pilotHome,
                sessionCatalog: options.sessionCatalog,
            }),
            describe: (input) => describeWebProject(input.projectKey, {
                pilotHome: options.pilotHome,
                sessionCatalog: options.sessionCatalog,
            }),
        };
        this.projects = createDialogProjectRegistry({
            pilotHome: options.pilotHome,
            listProjects: async () => (await projectCatalog.list()).projects,
        });
        this.uploads = options.uploadLifecycle ?? new UploadStore({
            listProjects: this.projects.listProjectKeys,
            resolveProject: this.projects.resolveProjectKey,
        });
        this.uploadedAttachments = new GatewayUploadedAttachmentBundle({
            provider: this.uploads,
        });
        this.attachmentResolver = new AttachmentResolver({
            ...(options.attachmentPort ? { attachmentPort: options.attachmentPort } : {}),
        });
        this.attachmentTurnComposer = new GatewayAttachmentTurnComposer({
            attachmentResolver: this.attachmentResolver,
        });
        this.listProjects = projectCatalog.list;
        this.describeProject = projectCatalog.describe;
    }
    listProjects;
    describeProject;
}
