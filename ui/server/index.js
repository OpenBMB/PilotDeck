#!/usr/bin/env node
import { logUiServerCatch } from "./utils/catchLog.js";
import { createWorkspaceFileUploadHandler, createWorkspaceUploadCheckHandler } from './services/workspaceFileUpload.js';
import { createBackgroundSessionForwarder, createSessionActivityRegistry } from './session-activity.js';
import '../../scripts/check-node-runtime.mjs';
// Load environment variables before other imports execute
import { assertRequiredPilotDeckEnv } from './load-env.js';
// Install global fetch proxy (PILOTDECK_PROXY / HTTPS_PROXY) before any network calls
import { installGlobalProxy } from './utils/proxy.js';
installGlobalProxy();

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { dirname } from 'path';


const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const installMode = fs.existsSync(path.join(__dirname, '..', '..', '.git')) ? 'git' : 'npm';
const serverInstanceId = crypto.randomUUID();
const serverStartedAt = new Date().toISOString();
const serverPid = process.pid;

// ANSI color codes for terminal output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    cyan: '\x1b[36m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    dim: '\x1b[2m',
};

const c = {
    info: (text) => `${colors.cyan}${text}${colors.reset}`,
    ok: (text) => `${colors.green}${text}${colors.reset}`,
    warn: (text) => `${colors.yellow}${text}${colors.reset}`,
    tip: (text) => `${colors.blue}${text}${colors.reset}`,
    bright: (text) => `${colors.bright}${text}${colors.reset}`,
    dim: (text) => `${colors.dim}${text}${colors.reset}`,
};

assertRequiredPilotDeckEnv();
console.log('SERVER_PORT from runtime config:', process.env.SERVER_PORT);

import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { WebSocketServer, WebSocket } from 'ws';
import bcrypt from 'bcrypt';
import os from 'os';
import http from 'http';
import cors from 'cors';
import { promises as fsPromises } from 'fs';
import { spawn } from 'child_process';
import pty from 'node-pty';
import fetch from 'node-fetch';
import mime from 'mime-types';
import JSZip from 'jszip';
import { readPermissionSettings } from './services/permissionSettings.js';
import { regenerateLastMessageTransaction } from './services/regenerateLastMessage.js';
import { getDefaultPtyShell } from './utils/defaultShell.js';
import { pickNativeFolder } from './utils/nativeFolderPicker.js';
import { browseDirectories } from './utils/browseDirectories.js';
import { getOpenUrlSpawnCommand } from './utils/processSpawn.js';
import { TerminalSessionRegistry } from './services/terminalSessionRegistry.js';
import { createNodeTerminalPtyPort } from './services/terminalPtyPort.js';
import { createWebSocketSendOwner } from './services/webSocketSendOwner.js';
import { createWebChatRequestOwner } from './services/webChatRequestOwner.js';
import { createWebHttpRequestOwner } from './services/webHttpRequestOwner.js';
import { createProjectUpdateScheduler } from './projectUpdateScheduler.js';

import { getProjectsSnapshot, getProjectCronJobsOverview, getSessions, renameProject, deleteSession, deleteProject, addProjectManually, extractProjectDirectory, clearProjectDirectoryCache, searchConversations } from './projects.js';
import {
    runChatViaGateway,
    replaceLastTurnViaGateway,
    finalizeLastTurnReplacementViaGateway,
    abortViaGateway,
    decidePermissionViaGateway,
    grantSessionPermissionViaGateway,
    getSessionActivityViaGateway,
    getActiveSessionIdsViaGateway,
    elicitationRespondViaGateway,
    userDialogCommandViaGateway,
    getRouterDashboardData,
    getRouterSessionStats,
    getRouterStatsSummary,
    getPilotDeckGateway,
    getPilotDeckHostCapabilities,
    isGatewayUnavailableError,
    registerAlwaysOnNotificationForwarding,
    disposeGatewayChatOperations,
    registerSessionInputNotificationForwarding,
    getSessionTokenBudget,
    getInputQueueStateViaGateway,
    enqueueInputViaGateway,
    deleteQueuedInputViaGateway,
    moveQueuedInputToFrontViaGateway,
    pauseInputQueueViaGateway,
    resumeInputQueueViaGateway,
    steerQueuedInputViaGateway,
} from './pilotdeck-bridge.js';
import sessionManager from './sessionManager.js';
import gitRoutes from './routes/git.js';
import authRoutes from './routes/auth.js';
import mcpRoutes from './routes/mcp.js';
import taskmasterRoutes from './routes/taskmaster.js';
import memoryRoutes, { MEMORY_DASHBOARD_DIR } from './routes/memory.js';
import mcpUtilsRoutes from './routes/mcp-utils.js';
import commandsRoutes from './routes/commands.js';
import skillsRoutes from './routes/skills.js';
import uploadsRoutes from './routes/uploads.js';
import modelsRoutes, { createSessionModelHandlers } from './routes/models.js';
import settingsRoutes from './routes/settings.js';
import configRoutes from './routes/config.js';
import gatewayRoutes from './routes/gateway.js';
import { createCronUpdateHandler } from './routes/cron-jobs.js';
import {
    OFFICE_PREVIEW_SERVICE_BUILTIN,
    OFFICE_PREVIEW_SERVICE_LIBREOFFICE,
    convertOfficeDocumentToPdf,
    getConfiguredOfficePreviewSettings,
    getConfiguredOfficePreviewService,
    getLibreOfficeCandidateStatuses,
    getLibreOfficeStatus,
} from './services/officePreview.js';
import {
    SPREADSHEET_PREVIEW_EXTENSIONS,
    getSpreadsheetInteractivePreview,
    getSpreadsheetPreviewManifest,
    getSpreadsheetSheetPreviewPdf,
} from './services/spreadsheetPreview.js';
import { startPilotDeckConfigWatcher, stopPilotDeckConfigWatcher } from './services/pilotdeckConfigWatcher.js';
import { getAlwaysOnDashboardEvents } from './services/always-on-events.js';
import agentRoutes from './routes/agent.js';
import updateRoutes from './routes/update.js';
import projectsRoutes, { WORKSPACES_ROOT, validateWorkspacePath } from './routes/projects.js';
import onboardingRoutes from './routes/onboarding.js';
import userRoutes from './routes/user.js';
import pluginsRoutes from './routes/plugins.js';
import messagesRoutes from './routes/messages.js';
import sopRoutes from './routes/sop.js';
import { createModuleRuntimeRouter, readModuleConfig } from './routes/modules.js';
import { createKnowledgeCapabilitiesRouter } from './routes/knowledge-capabilities.js';
import { createKnowledgeUiRouter } from './routes/knowledge-ui.js';
import { closeMemoryServices, startMemoryScheduler, stopMemoryScheduler } from './services/memoryService.js';
import { createNormalizedMessage, createOptimisticUserFrames } from './pilotdeck-message.js';
import { startEnabledPluginServers, stopAllPlugins, getPluginPort } from './utils/plugin-process-manager.js';
import { initializeDatabase, sessionNamesDb, applyCustomSessionNames, userDb } from './database/db.js';
import { configureWebPush } from './services/vapid-keys.js';
import { runtimeCoordination } from './services/runtimeCoordination.js';

import { runServerStartupBeforeListen, startServerAfterStartup } from './services/server-startup.js';
import { startLocalKnowledgeRuntime } from '../../src/composition/localKnowledgeRuntime.mjs';
import { validateApiKey, authenticateToken, authenticateWebSocket } from './middleware/auth.js';
import { DISABLE_LOCAL_AUTH, IS_PLATFORM } from './constants/config.js';
import { getConnectableHost } from '../shared/networkHosts.js';
import { contentDispositionAttachment } from './utils/downloadHeaders.js';
import { createSessionWatchRegistry } from './session-watch-registry.js';
import { isPathInsideOrEqual } from './utils/pathSafety.js';
import { ProjectFileService, WorkspaceBoundaryError } from '../../src/adapters/web/projectFiles.js';
import { isVirtualProjectPath, resolvePilotHome } from './utils/pilotPaths.js';

// PilotDeck-only mode: chat execution always goes through src/gateway via
// cursor-cli, openai-codex, gemini-cli) has been removed.
const VALID_PROVIDERS = ['pilotdeck'];

async function requireRealProjectFilesystem(req, res, next) {
    try {
        const projectRoot = await extractProjectDirectory(req.params.projectName);
        if (isVirtualProjectPath(projectRoot, resolvePilotHome(process.env), process.env)) {
            return res.status(403).json({
                error: {
                    code: 'PROJECT_PATH_FORBIDDEN',
                    message: 'Project file operations are unavailable for General conversations.',
                },
            });
        }
        return next();
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:173", error);
        return res.status(404).json({
            error: {
                code: 'PROJECT_NOT_FOUND',
                message: error instanceof Error ? error.message : 'Project not found',
            },
        });
    }
}

// File-system watchers for the chat transcript root maintained by
// PilotDeck. Provider-specific watchers (.pilotdeck) were dropped along with the four provider adapters.
// .gemini) were dropped along with the four provider adapters.
const PROVIDER_WATCH_PATHS = [
    {
        provider: 'pilotdeck',
        rootPath: path.join(
            process.env.PILOT_HOME || path.join(os.homedir(), '.pilotdeck'),
            'projects',
        ),
    },
];
const WATCHER_IGNORED_PATTERNS = [
    '**/node_modules/**',
    '**/.git/**',
    '**/dist/**',
    '**/build/**',
    '**/*.tmp',
    '**/*.swp',
    '**/.DS_Store'
];
const WATCHER_DEBOUNCE_MS = 300;
let projectsWatchers = [];
let projectUpdateScheduler = null;
const connectedClients = new Set();
const webSocketSends = createWebSocketSendOwner();
const webChatRequests = createWebChatRequestOwner();
const sessionActivityRegistry = createSessionActivityRegistry();
function broadcastSessionActivity(frame, userId) {
    const activity = sessionActivityRegistry.receive(userId, frame);
    if (!activity) return;
    const payload = JSON.stringify({type: 'session-activity', activity});
    for (const client of connectedClients) {
        if (client.readyState === WebSocket.OPEN && (client.__pilotdeckUserId ?? null) === userId) client.send(payload);
    }
}
const sessionWatchRegistry = createSessionWatchRegistry();
registerAlwaysOnNotificationForwarding(connectedClients, createBackgroundSessionForwarder({
    // This installation is single-user (including authenticated OSS mode).
    // Resolve its persisted owner, never the set of currently connected watchers.
    getUserId: () => userDb.getFirstUser()?.id,
    broadcastActivity: broadcastSessionActivity,
    forwardToWatchers: broadcastToSessionWatchers,
}), broadcastGatewayNotification);

function broadcastGatewayNotification(name, payload) {
    const message = JSON.stringify({ type: name, payload });
    for (const client of connectedClients) {
        if (client.readyState === WebSocket.OPEN) client.send(message);
    }
}

function normalizeSessionId(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}

function broadcastChatFrame(frame, originWs, userId) {
    broadcastSessionActivity(frame, userId);
    const payload = JSON.stringify(frame);
    const delivered = new Set();
    const frameSessionId = normalizeSessionId(frame?.sessionId);

    if (frameSessionId) {
        const watchers = sessionWatchRegistry.getWatchers(frameSessionId);
        watchers.forEach((client) => {
            if (client.readyState !== WebSocket.OPEN) return;
            if ((client.__pilotdeckUserId ?? null) !== userId) return;
            client.send(payload);
            delivered.add(client);
        });
    }

    if (originWs.readyState === WebSocket.OPEN && !delivered.has(originWs)) {
        originWs.send(payload);
        delivered.add(originWs);
    }

    // Reconnect fail-safe: if the origin websocket closed and no watcher
    // received the frame yet, fan out to same-user sockets.
    if (delivered.size === 0) {
        connectedClients.forEach((client) => {
            if (client.readyState !== WebSocket.OPEN) return;
            if ((client.__pilotdeckUserId ?? null) !== userId) return;
            client.send(payload);
        });
    }
}

function broadcastToSessionWatchers(sessionId, frame, userId, excludeWs = null) {
    const normalizedSessionId = normalizeSessionId(sessionId);
    if (!normalizedSessionId) return;
    const payload = JSON.stringify(frame);
    const watchers = sessionWatchRegistry.getWatchers(normalizedSessionId);
    watchers.forEach((client) => {
        if (client === excludeWs) return;
        if (client.readyState !== WebSocket.OPEN) return;
        // `undefined` denotes a gateway-originated event with no submitting
        // user. Its recipient set is already constrained by the session watch.
        if (userId !== undefined && (client.__pilotdeckUserId ?? null) !== userId) return;
        client.send(payload);
    });
}

registerSessionInputNotificationForwarding((sessionId, frame) => {
    broadcastToSessionWatchers(sessionId, frame, undefined);
});

// Broadcast progress to all connected WebSocket clients
function broadcastProgress(progress) {
    const message = JSON.stringify({
        type: 'loading_progress',
        ...progress
    });
    connectedClients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

// Broadcasts ~/.pilotdeck/pilotdeck.yaml reload events (from UI saves or external file edits)
// to every connected WebSocket client so open Settings tabs refresh instantly.
function broadcastConfigReloaded(payload) {
    const message = JSON.stringify({ type: 'config:reloaded', ...payload });
    connectedClients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
    runtimeCoordination.publishConfigurationState();
}
process.on('pilotdeck:config-broadcast', broadcastConfigReloaded);


async function setupProjectsWatcher() {
    const chokidar = (await import('chokidar')).default;

    await projectUpdateScheduler?.dispose();

    await Promise.all(
        projectsWatchers.map(async (watcher) => {
            try {
                await watcher.close();
            } catch (error) {
                console.error('[WARN] Failed to close watcher:', error);
            }
        })
    );
    projectsWatchers = [];

    const scheduler = createProjectUpdateScheduler({
        debounceMs: WATCHER_DEBOUNCE_MS,
        scan: () => {
            clearProjectDirectoryCache();
            return getProjectsSnapshot(broadcastProgress);
        },
        publish: (snapshot, { eventType, filePath, provider, rootPath }) => {
            const updateMessage = JSON.stringify({
                type: 'projects_updated',
                projects: snapshot.projects,
                projectListRevision: snapshot.revision,
                timestamp: new Date().toISOString(),
                changeType: eventType,
                changedFile: path.relative(rootPath, filePath),
                watchProvider: provider,
            });
            connectedClients.forEach(client => {
                if (client.readyState === WebSocket.OPEN) client.send(updateMessage);
            });
        },
        onError: (error) => console.error('[ERROR] Error handling project changes:', error),
    });
    projectUpdateScheduler = scheduler;
    const debouncedUpdate = (eventType, filePath, provider, rootPath) => {
        scheduler.schedule({ eventType, filePath, provider, rootPath });
    };

    for (const { provider, rootPath } of PROVIDER_WATCH_PATHS) {
        try {
            // chokidar v4 emits ENOENT via the "error" event for missing roots and will not auto-recover.
            // Ensure provider folders exist before creating the watcher so watching stays active.
            await fsPromises.mkdir(rootPath, { recursive: true });

            // Initialize chokidar watcher with optimized settings
            const watcher = chokidar.watch(rootPath, {
                ignored: WATCHER_IGNORED_PATTERNS,
                persistent: true,
                ignoreInitial: true, // Don't fire events for existing files on startup
                followSymlinks: false,
                depth: 10, // Reasonable depth limit
                awaitWriteFinish: {
                    stabilityThreshold: 100, // Wait 100ms for file to stabilize
                    pollInterval: 50
                }
            });

            // Set up event listeners
            watcher
                .on('add', (filePath) => debouncedUpdate('add', filePath, provider, rootPath))
                .on('change', (filePath) => debouncedUpdate('change', filePath, provider, rootPath))
                .on('unlink', (filePath) => debouncedUpdate('unlink', filePath, provider, rootPath))
                .on('addDir', (dirPath) => debouncedUpdate('addDir', dirPath, provider, rootPath))
                .on('unlinkDir', (dirPath) => debouncedUpdate('unlinkDir', dirPath, provider, rootPath))
                .on('error', (error) => {
                    console.error(`[ERROR] ${provider} watcher error:`, error);
                })
                .on('ready', () => {
                });

            projectsWatchers.push(watcher);
        } catch (error) {
            console.error(`[ERROR] Failed to setup ${provider} watcher for ${rootPath}:`, error);
        }
    }

    if (projectsWatchers.length === 0) {
        console.error('[ERROR] Failed to setup any provider watchers');
    }
}


const app = express();
const webHttpRequests = createWebHttpRequestOwner(app);
app.locals.restartInstanceInfo = {
    instanceId: serverInstanceId,
    startedAt: serverStartedAt,
    pid: serverPid
};
const server = http.createServer(app);

const terminalSessions = new TerminalSessionRegistry();
const terminalPty = createNodeTerminalPtyPort(pty);
const SHELL_URL_PARSE_BUFFER_LIMIT = 32768;
const ANSI_ESCAPE_SEQUENCE_REGEX = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1B\\))/g;
const TRAILING_URL_PUNCTUATION_REGEX = /[)\]}>.,;:!?]+$/;

function stripAnsiSequences(value = '') {
    return value.replace(ANSI_ESCAPE_SEQUENCE_REGEX, '');
}

function normalizeDetectedUrl(url) {
    if (!url || typeof url !== 'string') return null;

    const cleaned = url.trim().replace(TRAILING_URL_PUNCTUATION_REGEX, '');
    if (!cleaned) return null;

    try {
        const parsed = new URL(cleaned);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return null;
        }
        return parsed.toString();
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:427", __pilotdeckCaught);
        return null;
    }
}

function extractUrlsFromText(value = '') {
    const directMatches = value.match(/https?:\/\/[^\s<>"'`\\\x1b\x07]+/gi) || [];

    // Handle wrapped terminal URLs split across lines by terminal width.
    const wrappedMatches = [];
    const continuationRegex = /^[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+$/;
    const lines = value.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        const startMatch = line.match(/https?:\/\/[^\s<>"'`\\\x1b\x07]+/i);
        if (!startMatch) continue;

        let combined = startMatch[0];
        let j = i + 1;
        while (j < lines.length) {
            const continuation = lines[j].trim();
            if (!continuation) break;
            if (!continuationRegex.test(continuation)) break;
            combined += continuation;
            j++;
        }

        wrappedMatches.push(combined.replace(/\r?\n\s*/g, ''));
    }

    return Array.from(new Set([...directMatches, ...wrappedMatches]));
}

function shouldAutoOpenUrlFromOutput(value = '') {
    const normalized = value.toLowerCase();
    return (
        normalized.includes('browser didn\'t open') ||
        normalized.includes('open this url') ||
        normalized.includes('continue in your browser') ||
        normalized.includes('press enter to open') ||
        normalized.includes('open_url:')
    );
}

// Single WebSocket server that handles both paths
const wss = new WebSocketServer({
    server,
    // Finish owned socket retirement within the supervisor's shutdown grace.
    closeTimeout: 5_000,
    verifyClient: (info) => {
        console.log('WebSocket connection attempt to:', info.req.url);

        // Platform / no-login mode: allow connection without token
        if (IS_PLATFORM || DISABLE_LOCAL_AUTH) {
            const user = authenticateWebSocket(null); // Returns first DB user
            if (!user) {
                console.log('[WARN] WebSocket auth bypass: No user found in database');
                return false;
            }
            info.req.user = user;
            console.log('[OK] WebSocket authenticated (bypass) for user:', user.username);
            return true;
        }

        // Normal mode: verify token
        // Extract token from query parameters or headers
        const url = new URL(info.req.url, 'http://localhost');
        const token = url.searchParams.get('token') ||
            info.req.headers.authorization?.split(' ')[1];

        // Verify token
        const user = authenticateWebSocket(token);
        if (!user) {
            console.log('[WARN] WebSocket authentication failed');
            return false;
        }

        // Store user info in the request for later use
        info.req.user = user;
        console.log('[OK] WebSocket authenticated for user:', user.username);
        return true;
    }
});

// Make WebSocket server available to routes
app.locals.wss = wss;

app.use(cors({ exposedHeaders: ['X-Refreshed-Token'] }));
app.use(express.json({
    limit: '50mb',
    type: (req) => {
        // Skip multipart/form-data requests (for file uploads like images)
        const contentType = req.headers['content-type'] || '';
        if (contentType.includes('multipart/form-data')) {
            return false;
        }
        return contentType.includes('json');
    }
}));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Public health check endpoint (no authentication required)
app.get('/health', (req, res) => {
    const instanceInfo = req.app.locals.restartInstanceInfo || {};
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        installMode,
        instanceId: instanceInfo.instanceId,
        startedAt: instanceInfo.startedAt,
        pid: instanceInfo.pid
    });
});

// Optional API key validation (if configured)
app.use('/api', validateApiKey);

// Authentication routes (public)
app.use('/api/auth', authRoutes);

// Gateway-owned project file discovery. Keep this before the generic project
// router so `/files` cannot be consumed as a project name.
app.get('/api/projects/files', authenticateToken, async (req, res) => {
    try {
        const gateway = await getPilotDeckGateway();
        const serverInfo = await gateway.describeServer();
        if (!serverInfo.capabilities?.includes('project_files_list')) {
            return res.status(501).json({
                error: { code: 'CAPABILITY_UNAVAILABLE', message: 'project_files_list is unavailable.' },
            });
        }
        const result = await gateway.projectFilesList({
            projectKey: typeof req.query.projectKey === 'string' ? req.query.projectKey : '',
            query: typeof req.query.query === 'string' ? req.query.query : undefined,
            cursor: typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
            limit: req.query.limit === undefined ? undefined : Number(req.query.limit),
            includeDirs: req.query.includeDirs === undefined
                ? undefined
                : String(req.query.includeDirs) !== 'false',
        });
        return res.json(result);
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:566", error);
        const code = typeof error?.code === 'string' ? error.code : 'gateway_request_failed';
        const statuses = {
            PROJECT_NOT_FOUND: 404,
            PROJECT_PATH_FORBIDDEN: 403,
            INVALID_CURSOR: 400,
            INVALID_LIMIT: 400,
            INVALID_QUERY: 400,
            FILE_INDEX_LIMIT: 422,
            CAPABILITY_UNAVAILABLE: 501,
        };
        return res.status(statuses[code] || 500).json({
            error: {
                code,
                message: error instanceof Error ? error.message : String(error),
                ...(error?.details ? { details: error.details } : {}),
                ...(req.id ? { requestId: req.id } : {}),
            },
        });
    }
});

// Projects API Routes (protected)
app.use('/api/projects', authenticateToken, projectsRoutes);

// Git API Routes (protected)
app.use('/api/git', authenticateToken, gitRoutes);

// MCP API Routes (protected)
app.use('/api/mcp', authenticateToken, mcpRoutes);

// TaskMaster API Routes (protected)
app.use('/api/taskmaster', authenticateToken, taskmasterRoutes);

// Memory API Routes (protected)
app.use('/api/memory', authenticateToken, memoryRoutes);

// MCP utilities
app.use('/api/mcp-utils', authenticateToken, mcpUtilsRoutes);

// Commands API Routes (protected)
app.use('/api/commands', authenticateToken, commandsRoutes);

// Skills API Routes (protected) — list/edit/install skills surfaced in the
// top-right Skills tab. Backed by bundled skills, ~/.pilotdeck/skills/, and
// project-level .pilotdeck/skills/ via PilotDeck plugin runtime.
app.use('/api/skills', authenticateToken, skillsRoutes);
app.use('/api/uploads', authenticateToken, uploadsRoutes);
app.use('/api/models', authenticateToken, modelsRoutes);

// Settings API Routes (protected)
app.use('/api/settings', authenticateToken, settingsRoutes);

// PilotDeck unified YAML config routes (protected)
app.use('/api/config', authenticateToken, configRoutes);

// Versioned onboarding API. It remains behind the global /api API-key gate
// and the same JWT middleware as the rest of the local UI server.
app.use('/api/v1', authenticateToken, onboardingRoutes);

// Gateway IM channel setup routes (protected)
app.use('/api/gateway', authenticateToken, gatewayRoutes);

// User API Routes (protected)
app.use('/api/user', authenticateToken, userRoutes);

// Plugins API Routes (protected)
app.use('/api/plugins', authenticateToken, pluginsRoutes);

// Unified session messages route (protected) — PilotDeck-only.
const sessionModelHandlers = createSessionModelHandlers();
app.get('/api/sessions/model', authenticateToken, sessionModelHandlers.get);
app.put('/api/sessions/model', authenticateToken, sessionModelHandlers.set);
app.delete('/api/sessions/model', authenticateToken, sessionModelHandlers.clear);
app.use('/api/sessions', authenticateToken, messagesRoutes);
app.use('/api/sop', authenticateToken, sopRoutes);
app.use('/api/internal/km/capabilities', createKnowledgeCapabilitiesRouter({
  loadConfig: readModuleConfig, getGateway: getPilotDeckGateway,
  getHostCapabilities: getPilotDeckHostCapabilities, internal: true,
}));
app.use('/km-ui', createKnowledgeUiRouter({ loadConfig: readModuleConfig }));
app.use('/api/modules', authenticateToken, createModuleRuntimeRouter({ getHostCapabilities: getPilotDeckHostCapabilities }));

// Agent API Routes (uses API key authentication)
app.use('/api/agent', agentRoutes);

// Self-update API Routes (protected)
app.use('/api/update', authenticateToken, updateRoutes);

// Legacy four-provider config endpoints have been removed. The runtime
// model is read from PilotDeck config; fall back to a static stub so any
// older frontend code paths render without crashing.
app.get('/api/agents/runtime-config', authenticateToken, (_req, res) => {
    const permSettings = readPermissionSettings();
    res.json({
        pilotdeck: { provider: 'pilotdeck' },
        permissions: {
            skipPermissions: permSettings.skipPermissions,
            effectiveMode: permSettings.skipPermissions ? 'bypassPermissions' : 'default',
        },
    });
});

// Provider-specific endpoints removed by the PilotDeck-only migration.
// Returning a structured error keeps any stragglers in the UI from
// hanging on an unanswered fetch.
const PROVIDER_REMOVED_PATHS = ['/api/cursor', '/api/codex', '/api/gemini', '/api/cli'];
for (const removedPrefix of PROVIDER_REMOVED_PATHS) {
    app.use(removedPrefix, (_req, res) => {
        res.status(410).json({
            error: 'endpoint_removed',
            message: `Provider endpoint ${removedPrefix} was removed during the PilotDeck-only migration.`,
        });
    });
}

// PilotDeck routing dashboard. The `/api/ccr/*` URL family was kept for
// frontend back-compat (Dashboard tab + useRouterSettings) but the data
// now comes from `src/router/stats/TokenStatsCollector` via the

app.get('/api/ccr/dashboard', authenticateToken, (_req, res) => {
    try {
        res.json(getRouterDashboardData());
    } catch (error) {
        console.error('[router-dashboard] failed:', error);
        res.status(500).json({ error: error?.message || 'router-dashboard failed' });
    }
});

app.get('/api/always-on/events', authenticateToken, async (req, res) => {
    try {
        const limit = Number.parseInt(req.query?.limit || '', 10);
        const since = req.query?.since || undefined;
        const result = await getAlwaysOnDashboardEvents({
            limit: Number.isFinite(limit) ? limit : 200,
            since: typeof since === 'string' ? since : undefined,
        });
        res.json(result);
    } catch (error) {
        console.error('[always-on-events] failed:', error);
        res.status(500).json({ error: error?.message || 'always-on-events failed' });
    }
});

app.get('/api/always-on/cron-jobs', authenticateToken, async (_req, res) => {
    try {
        const result = await getProjectCronJobsOverview();
        res.json(result);
    } catch (error) {
        console.error('[always-on-cron-jobs] failed:', error);
        res.status(500).json({ error: error?.message || 'always-on-cron-jobs failed' });
    }
});

app.post('/api/always-on/cron-jobs', authenticateToken, async (req, res) => {
    try {
        const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
        const projectKey = typeof req.body?.projectKey === 'string' ? req.body.projectKey : '';
        const schedule = req.body?.schedule;
        const timezone = typeof req.body?.timezone === 'string' && req.body.timezone.trim()
            ? req.body.timezone.trim()
            : undefined;

        if (!message) {
            res.status(400).json({ error: 'Cron message is required.' });
            return;
        }
        if (!projectKey) {
            res.status(400).json({ error: 'Cron projectKey is required.' });
            return;
        }
        if (!schedule || typeof schedule !== 'object') {
            res.status(400).json({ error: 'Cron schedule is required.' });
            return;
        }

        const gateway = await getPilotDeckGateway();
        const result = await gateway.cronCreate({
            message,
            projectKey,
            schedule,
            timezone,
            channelKey: 'web',
        });
        res.json(result);
    } catch (error) {
        console.error('[always-on-cron-create] failed:', error);
        res.status(500).json({ error: error?.message || 'cron create failed' });
    }
});

app.patch('/api/always-on/cron-jobs/:taskId', authenticateToken, createCronUpdateHandler({ getGateway: getPilotDeckGateway }));

app.post('/api/always-on/cron-jobs/:taskId/run-now', authenticateToken, async (req, res) => {
    try {
        const gateway = await getPilotDeckGateway();
        const result = await gateway.cronRunNow({
            taskId: req.params.taskId,
            projectKey: req.body?.projectKey || req.query?.projectKey || undefined,
        });
        res.json(result);
    } catch (error) {
        console.error('[always-on-cron-run-now] failed:', error);
        res.status(500).json({ error: error?.message || 'cron run-now failed' });
    }
});

app.post('/api/always-on/cron-jobs/:taskId/stop', authenticateToken, async (req, res) => {
    try {
        const gateway = await getPilotDeckGateway();
        const result = await gateway.cronStop({
            taskId: req.params.taskId,
            projectKey: req.body?.projectKey || req.query?.projectKey || undefined,
        });
        res.json(result);
    } catch (error) {
        console.error('[always-on-cron-stop] failed:', error);
        res.status(500).json({ error: error?.message || 'cron stop failed' });
    }
});

app.delete('/api/always-on/cron-jobs/:taskId', authenticateToken, async (req, res) => {
    try {
        const gateway = await getPilotDeckGateway();
        const result = await gateway.cronDelete({
            taskId: req.params.taskId,
            projectKey: req.body?.projectKey || req.query?.projectKey || undefined,
            stopRunning: true,
        });
        res.json(result);
    } catch (error) {
        console.error('[always-on-cron-delete] failed:', error);
        res.status(500).json({ error: error?.message || 'cron delete failed' });
    }
});

app.get('/api/ccr/health', authenticateToken, (_req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        port: null,
        embedded: true,
        backend: 'pilotdeck-router',
    });
});

app.get('/api/ccr/config', authenticateToken, (_req, res) => {
    // The legacy CCR YAML schema is no longer the source of truth for
    // model routing — that lives in PilotDeck config now. Return null so
    // the legacy useRouterSettings hook simply renders the "no config"
    // empty state instead of a config editor.
    res.json(null);
});

app.get('/api/ccr/stats/summary', authenticateToken, (_req, res) => {
    try {
        res.json(getRouterStatsSummary());
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:818", error);
        res.status(500).json({ error: error?.message || 'router-stats-summary failed' });
    }
});

app.get('/api/ccr/stats/sessions/:sessionId', authenticateToken, (req, res) => {
    try {
        const stats = getRouterSessionStats(req.params.sessionId);
        if (!stats) {
            return res.status(404).json({ error: 'session_not_found' });
        }
        res.json(stats);
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:830", error);
        res.status(500).json({ error: error?.message || 'router-stats-session failed' });
    }
});

app.post('/api/ccr/stats/reset', authenticateToken, (_req, res) => {
    // Reset would require reaching into per-project TokenStatsCollector
    // instances; that is not exposed today. Surface a clear hint instead
    // of silently no-oping.
    res.status(501).json({
        error: 'not_implemented',
        message: 'Per-project router stats reset is not exposed yet; restart the PilotDeck server to clear in-memory state.',
    });
});

app.put('/api/ccr/config', authenticateToken, (_req, res) => {
    res.status(501).json({
        error: 'not_implemented',
        message: 'Routing configuration is owned by PilotDeck config (~/.pilotdeck/pilotdeck.yaml). Edit it directly via /api/config.',
    });
});

app.get('/memory-dashboard', authenticateToken, (req, res) => {
    const indexPath = path.join(MEMORY_DASHBOARD_DIR, 'index.html');
    if (!fs.existsSync(indexPath)) {
        res.status(404).type('text/plain').send('Memory dashboard assets not bundled.');
        return;
    }
    res.sendFile(indexPath);
});

app.use('/memory-dashboard', authenticateToken, express.static(MEMORY_DASHBOARD_DIR, {
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        }
    }
}));

// Hard 404 boundary: anything still asking for /memory-dashboard/* after the
// static middleware is a missing asset. Without this, the request would fall
// through to the SPA wildcard below and return the PilotDeck shell index.html,
// which the MemoryPanel iframe then renders — recursively nesting the entire
// app inside itself (see bug: "嵌套显示 + general memory 多次出现").
app.use('/memory-dashboard', (_req, res) => {
    res.status(404).type('text/plain').send('Not found in memory-dashboard.');
});

// Serve public files (like api-docs.html)
app.use(express.static(path.join(__dirname, '../public')));

// Static files served after API routes
// Add cache control: HTML files should not be cached, but assets can be cached
app.use(express.static(path.join(__dirname, '../dist'), {
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            // Prevent HTML caching to avoid service worker issues after builds
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        } else if (filePath.match(/\.(js|css|woff2?|ttf|eot|svg|png|jpg|jpeg|gif|ico)$/)) {
            // Cache static assets for 1 year (they have hashed names)
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
    }
}));

// API Routes (protected)
// /api/config endpoint removed - no longer needed
// Frontend now uses window.location for WebSocket URLs.
// /api/system/update was the V1 "Update available" banner backend; the
// VersionUpgradeModal that consumed it was removed during the V1 cleanup.

app.get('/api/projects', authenticateToken, async (req, res) => {
    try {
        const snapshot = await getProjectsSnapshot(broadcastProgress);
        res.setHeader('X-Projects-Revision', String(snapshot.revision));
        res.json(snapshot.projects);
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:910", error);
        if (isGatewayUnavailableError(error)) {
            return res.status(503).json({
                error: {
                    code: 'gateway_unavailable',
                    message: 'PilotDeck Gateway is restarting. Retry shortly.',
                },
            });
        }
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/projects/:projectName/sessions', authenticateToken, async (req, res) => {
    try {
        const { limit = 5, offset = 0 } = req.query;
        const result = await getSessions(req.params.projectName, parseInt(limit), parseInt(offset));
        applyCustomSessionNames(result.sessions, 'pilotdeck');
        res.json(result);
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:929", error);
        if (isGatewayUnavailableError(error)) {
            return res.status(503).json({
                error: {
                    code: 'gateway_unavailable',
                    message: 'PilotDeck Gateway is restarting. Retry shortly.',
                },
            });
        }
        res.status(500).json({ error: error.message });
    }
});

// Rename project endpoint
app.put('/api/projects/:projectName/rename', authenticateToken, async (req, res) => {
    try {
        const { displayName } = req.body;
        await renameProject(req.params.projectName, displayName);
        res.json({ success: true });
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:948", error);
        res.status(500).json({ error: error.message });
    }
});

// Delete session endpoint
app.delete('/api/projects/:projectName/sessions/:sessionId', authenticateToken, async (req, res) => {
    try {
        const { projectName, sessionId } = req.params;
        console.log(`[API] Deleting session: ${sessionId} from project: ${projectName}`);
        await deleteSession(projectName, sessionId, {
            sessionKind: req.query.sessionKind || null,
            parentSessionId: req.query.parentSessionId || null,
            relativeTranscriptPath: req.query.relativeTranscriptPath || null,
        });
        sessionNamesDb.deleteName(sessionId, 'pilotdeck');
        const userId = req.user?.id ?? req.user?.userId ?? null;
        const payload = JSON.stringify({ type: 'session-deleted', projectName, sessionId });
        connectedClients.forEach((client) => {
            if (client.readyState === WebSocket.OPEN && (client.__pilotdeckUserId ?? null) === userId) client.send(payload);
        });
        console.log(`[API] Session ${sessionId} deleted successfully`);
        res.json({ success: true });
    } catch (error) {
        console.error(`[API] Error deleting session ${req.params.sessionId}:`, error);
        res.status(500).json({ error: error.message });
    }
});

// Rename session endpoint
app.put('/api/sessions/:sessionId/rename', authenticateToken, async (req, res) => {
    try {
        const { sessionId } = req.params;
        const safeSessionId = String(sessionId).replace(/[^a-zA-Z0-9._-]/g, '');
        if (!safeSessionId || safeSessionId !== String(sessionId)) {
            return res.status(400).json({ error: 'Invalid sessionId' });
        }
        const { summary, provider } = req.body;
        if (!summary || typeof summary !== 'string' || summary.trim() === '') {
            return res.status(400).json({ error: 'Summary is required' });
        }
        if (summary.trim().length > 500) {
            return res.status(400).json({ error: 'Summary must not exceed 500 characters' });
        }
        if (!provider || !VALID_PROVIDERS.includes(provider)) {
            return res.status(400).json({ error: `Provider must be one of: ${VALID_PROVIDERS.join(', ')}` });
        }
        sessionNamesDb.setName(safeSessionId, provider, summary.trim());
        res.json({ success: true });
    } catch (error) {
        console.error(`[API] Error renaming session ${req.params.sessionId}:`, error);
        res.status(500).json({ error: error.message });
    }
});

// Delete project endpoint (force=true to delete with sessions)
app.delete('/api/projects/:projectName', authenticateToken, async (req, res) => {
    try {
        const { projectName } = req.params;
        const force = req.query.force === 'true';
        await deleteProject(projectName, force);
        res.json({ success: true });
    } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:1010", error);
        res.status(500).json({ error: error.message });
    }
});

// Create project endpoint
app.post('/api/projects/create', authenticateToken, async (req, res) => {
    try {
        const { path: projectPath } = req.body;

        if (!projectPath || !projectPath.trim()) {
            return res.status(400).json({ error: 'Project path is required' });
        }

        const project = await addProjectManually(projectPath.trim());
        res.json({ success: true, project });
    } catch (error) {
        console.error('Error creating project:', error);
        res.status(500).json({ error: error.message });
    }
});

// Search conversations content (SSE streaming)
app.get('/api/search/conversations', authenticateToken, async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const parsedLimit = Number.parseInt(String(req.query.limit), 10);
    const limit = Number.isNaN(parsedLimit) ? 50 : Math.max(1, Math.min(parsedLimit, 100));

    if (query.length < 2) {
        return res.status(400).json({ error: 'Query must be at least 2 characters' });
    }

    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
    });

    let closed = false;
    const abortController = new AbortController();
    req.on('close', () => { closed = true; abortController.abort(); });

    try {
        await searchConversations(query, limit, ({ projectResult, totalMatches, scannedProjects, totalProjects }) => {
            if (closed) return;
            if (projectResult) {
                res.write(`event: result\ndata: ${JSON.stringify({ projectResult, totalMatches, scannedProjects, totalProjects })}\n\n`);
            } else {
                res.write(`event: progress\ndata: ${JSON.stringify({ totalMatches, scannedProjects, totalProjects })}\n\n`);
            }
        }, abortController.signal);
        if (!closed) {
            res.write(`event: done\ndata: {}\n\n`);
        }
    } catch (error) {
        console.error('Error searching conversations:', error);
        if (!closed) {
            res.write(`event: error\ndata: ${JSON.stringify({ error: 'Search failed' })}\n\n`);
        }
    } finally {
        if (!closed) {
            res.end();
        }
    }
});

const normalizeWindowsDriveRoot = (inputPath) => {
    if (process.platform !== 'win32' || typeof inputPath !== 'string') {
        return inputPath;
    }

    const trimmedPath = inputPath.trim();
    return /^[A-Za-z]:$/.test(trimmedPath) ? `${trimmedPath}\\` : inputPath;
};

const expandWorkspacePath = (inputPath) => {
    if (!inputPath) return inputPath;
    const normalizedInput = normalizeWindowsDriveRoot(inputPath);
    if (normalizedInput === '~') {
        return WORKSPACES_ROOT;
    }
    if (normalizedInput.startsWith('~/') || normalizedInput.startsWith('~\\')) {
        return path.join(WORKSPACES_ROOT, normalizedInput.slice(2));
    }
    return normalizedInput;
};

const isWindowsDriveBrowserRoot = (inputPath) => {
    if (process.platform !== 'win32' || typeof inputPath !== 'string') {
        return false;
    }

    const trimmedPath = inputPath.trim();
    return trimmedPath === '/' || trimmedPath === '\\';
};

const getWindowsDriveSuggestions = async () => {
    if (process.platform !== 'win32') {
        return [];
    }

    const driveLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const driveChecks = driveLetters.map(async (letter) => {
        const drivePath = `${letter}:\\`;
        try {
            const stats = await fsPromises.stat(drivePath);
            if (!stats.isDirectory()) {
                return null;
            }
            return {
                path: drivePath,
                name: drivePath,
                type: 'drive',
            };
        } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:1125", error);
            return null;
        }
    });

    const drives = await Promise.all(driveChecks);
    return drives.filter(Boolean);
};

function resolvePathInProject(projectRoot, targetPath = '') {
    const resolved = path.isAbsolute(targetPath)
        ? path.resolve(targetPath)
        : path.resolve(projectRoot, targetPath);
    if (!isPathInsideOrEqual(projectRoot, resolved)) {
        return { valid: false, error: 'Path must be under project root' };
    }

    return { valid: true, resolved };
}

function createRouteRateLimiter({
    windowMs,
    maxRequests,
    keyPrefix,
    message = 'Too many requests',
}) {
    const buckets = new Map();

    return (req, res, next) => {
        const now = Date.now();
        const identity = req.user?.id || req.ip || 'anonymous';
        const key = `${keyPrefix}:${identity}`;
        const bucket = buckets.get(key);

        if (!bucket || now >= bucket.resetAt) {
            buckets.set(key, { count: 1, resetAt: now + windowMs });
            return next();
        }

        bucket.count += 1;
        if (bucket.count <= maxRequests) {
            return next();
        }

        const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({
            error: message,
            code: 'RATE_LIMITED',
        });
    };
}

function setPreviewContentType(res, filePath) {
    const mimeType = mime.lookup(filePath) || 'application/octet-stream';
    const charset = mimeType.startsWith('text/') || mimeType === 'application/javascript' || mimeType === 'application/json'
        ? '; charset=utf-8'
        : '';
    res.setHeader('Content-Type', `${mimeType}${charset}`);
}

function parseRangeHeader(rangeHeader, fileSize) {
    if (!rangeHeader) return null;
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
    if (!match) return { invalid: true };

    const [, startPart, endPart] = match;
    if (!startPart && !endPart) return { invalid: true };

    let start;
    let end;

    if (!startPart) {
        const suffixLength = Number.parseInt(endPart, 10);
        if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
            return { invalid: true };
        }
        start = Math.max(0, fileSize - suffixLength);
        end = fileSize - 1;
    } else {
        start = Number.parseInt(startPart, 10);
        end = endPart ? Number.parseInt(endPart, 10) : fileSize - 1;
    }

    if (
        !Number.isFinite(start)
        || !Number.isFinite(end)
        || start < 0
        || end < start
        || start >= fileSize
    ) {
        return { invalid: true };
    }

    return {
        start,
        end: Math.min(end, fileSize - 1),
    };
}

async function sha256File(filePath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);
        stream.on('data', (chunk) => hash.update(chunk));
        stream.on('error', reject);
        stream.on('end', () => resolve(hash.digest('hex')));
    });
}

async function streamFileWithRange(req, res, filePath, options = {}) {
    const stats = await fsPromises.stat(filePath);
    const fileSize = stats.size;
    const mimeType = options.mimeType || mime.lookup(filePath) || 'application/octet-stream';

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    if (options.cacheControl) {
        res.setHeader('Cache-Control', options.cacheControl);
    }
    if (options.pragma) {
        res.setHeader('Pragma', options.pragma);
    }
    if (options.downloadFilename) {
        res.setHeader('Content-Disposition', contentDispositionAttachment(options.downloadFilename));
    }

    if (fileSize === 0) {
        res.setHeader('Content-Length', '0');
        res.status(200).end();
        return;
    }

    const range = parseRangeHeader(req.headers.range, fileSize);
    if (range?.invalid) {
        res.status(416);
        res.setHeader('Content-Range', `bytes */${fileSize}`);
        res.end();
        return;
    }

    const streamOptions = range ? { start: range.start, end: range.end } : undefined;
    if (range) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${fileSize}`);
        res.setHeader('Content-Length', String(range.end - range.start + 1));
    } else {
        res.setHeader('Content-Length', String(fileSize));
    }

    if (req.method === 'HEAD') {
        res.end();
        return;
    }

    const fileStream = fs.createReadStream(filePath, streamOptions);
    fileStream.pipe(res);
    fileStream.on('error', (error) => {
        console.error('Error streaming file:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Error reading file' });
        } else {
            res.destroy(error);
        }
    });
}

const OFFICE_PDF_PREVIEW_EXTENSIONS = new Set([
    'doc', 'docx', 'wps',
    'xls', 'xlsx', 'et',
    'ppt', 'pptx', 'dps',
    'odt', 'ods', 'odp',
]);

const getFileExtension = (filePath) => path.extname(filePath).slice(1).toLowerCase();

const officePreviewStatusRateLimiter = createRouteRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 60,
    keyPrefix: 'office-preview-status',
    message: 'Too many Office preview status requests',
});

const officePreviewPdfRateLimiter = createRouteRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    keyPrefix: 'office-preview-pdf',
    message: 'Too many Office preview conversion requests',
});

const nativeFolderPickerRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many native folder picker requests',
        code: 'RATE_LIMITED',
    },
});

async function addDirectoryToZip(zip, directoryPath, rootPath) {
    const entries = await fsPromises.readdir(directoryPath, { withFileTypes: true });

    for (const entry of entries) {
        const absolutePath = path.join(directoryPath, entry.name);
        const relativePath = path.relative(rootPath, absolutePath).split(path.sep).join('/');

        if (!relativePath) {
            continue;
        }

        if (entry.isDirectory()) {
            zip.folder(relativePath);
            await addDirectoryToZip(zip, absolutePath, rootPath);
            continue;
        }

        if (entry.isFile()) {
            const [content, stats] = await Promise.all([
                fsPromises.readFile(absolutePath),
                fsPromises.stat(absolutePath),
            ]);
            zip.file(relativePath, content, { date: stats.mtime });
        }
    }
}

function getSafeZipFilename(projectName) {
    const safeName = String(projectName || 'project')
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
        .replace(/^\.+$/, 'project')
        .trim() || 'project';
    return `${safeName}.zip`;
}

// Browse filesystem endpoint for project suggestions - uses existing getFileTree
app.get('/api/browse-filesystem', authenticateToken, async (req, res) => {
    try {
        const { path: dirPath } = req.query;

        console.log('[API] Browse filesystem request for path:', dirPath);
        console.log('[API] WORKSPACES_ROOT is:', WORKSPACES_ROOT);
        // Default to home directory if no path provided
        const defaultRoot = WORKSPACES_ROOT;

        if (isWindowsDriveBrowserRoot(dirPath)) {
            const suggestions = await getWindowsDriveSuggestions();
            return res.json({
                path: '/',
                suggestions,
                rootsPath: '/',
            });
        }

        let targetPath = dirPath ? expandWorkspacePath(dirPath) : defaultRoot;

        // Resolve and normalize the path
        targetPath = path.resolve(targetPath);

        // Browsing a directory is read-only — we only list its children.
        // The actual workspace-selection validation happens in the
        // create-workspace / clone-progress endpoints, so we don't gate
        // browsing with validateWorkspacePath (which would block navigating
        // through forbidden directories like "/" to reach valid children).
        const resolvedPath = targetPath;

        // Security check - ensure path is accessible
        try {
            await fs.promises.access(resolvedPath);
            const stats = await fs.promises.stat(resolvedPath);

            if (!stats.isDirectory()) {
                return res.status(400).json({ error: 'Path is not a directory' });
            }
        } catch (err) {
      logUiServerCatch("ui.ui/server/index.js:1400", err);
            return res.status(404).json({ error: 'Directory not accessible' });
        }

        const directories = await browseDirectories(resolvedPath, req.query.showHidden === 'true');

        // Add common directories if browsing home directory
        const suggestions = [];
        let resolvedWorkspaceRoot = defaultRoot;
        try {
            resolvedWorkspaceRoot = await fsPromises.realpath(defaultRoot);
        } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:1411", error);
            // Use default root as-is if realpath fails
        }
        if (resolvedPath === resolvedWorkspaceRoot) {
            const commonDirs = ['Desktop', 'Documents', 'Projects', 'Development', 'Dev', 'Code', 'workspace'];
            const existingCommon = directories.filter(dir => commonDirs.includes(dir.name));
            const otherDirs = directories.filter(dir => !commonDirs.includes(dir.name));

            suggestions.push(...existingCommon, ...otherDirs);
        } else {
            suggestions.push(...directories);
        }

        res.json({
            path: resolvedPath,
            suggestions: suggestions,
            ...(process.platform === 'win32' ? { rootsPath: '/' } : {}),
        });

    } catch (error) {
        console.error('Error browsing filesystem:', error);
        res.status(500).json({ error: 'Failed to browse filesystem' });
    }
});

app.post('/api/browse-filesystem/native-folder', nativeFolderPickerRateLimiter, authenticateToken, async (req, res) => {
    req.setTimeout(0);
    res.setTimeout(0);

    try {
        const pickedPath = await pickNativeFolder();
        if (!pickedPath) {
            return res.json({ cancelled: true });
        }
        return res.json({ path: pickedPath });
    } catch (error) {
        console.error('Error opening native folder dialog:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to open native folder dialog',
        });
    }
});

app.post('/api/create-folder', authenticateToken, async (req, res) => {
    try {
        const { path: folderPath } = req.body;
        if (!folderPath) {
            return res.status(400).json({ error: 'Path is required' });
        }
        const expandedPath = expandWorkspacePath(folderPath);
        const resolvedInput = path.resolve(expandedPath);
        const validation = await validateWorkspacePath(resolvedInput);
        if (!validation.valid) {
            return res.status(403).json({ error: validation.error });
        }
        const targetPath = validation.resolvedPath || resolvedInput;
        const parentDir = path.dirname(targetPath);
        try {
            await fs.promises.access(parentDir);
        } catch (err) {
      logUiServerCatch("ui.ui/server/index.js:1470", err);
            return res.status(404).json({ error: 'Parent directory does not exist' });
        }
        try {
            await fs.promises.access(targetPath);
            return res.status(409).json({ error: 'Folder already exists' });
        } catch (err) {
      logUiServerCatch("ui.ui/server/index.js:1476", err);
            // Folder doesn't exist, which is what we want
        }
        try {
            await fs.promises.mkdir(targetPath, { recursive: false });
            res.json({ success: true, path: targetPath });
        } catch (mkdirError) {
      logUiServerCatch("ui.ui/server/index.js:1482", mkdirError);
            if (mkdirError.code === 'EEXIST') {
                return res.status(409).json({ error: 'Folder already exists' });
            }
            throw mkdirError;
        }
    } catch (error) {
        console.error('Error creating folder:', error);
        res.status(500).json({ error: 'Failed to create folder' });
    }
});

// Read file content endpoint
app.get('/api/projects/:projectName/file', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { filePath } = req.query;


        // Security: ensure the requested path is inside the project root
        if (!filePath) {
            return res.status(400).json({ error: 'Invalid file path' });
        }

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1506", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        // Handle both absolute and relative paths
        const resolved = path.isAbsolute(filePath)
            ? path.resolve(filePath)
            : path.resolve(projectRoot, filePath);
        if (!isPathInsideOrEqual(projectRoot, resolved)) {
            return res.status(403).json({ error: 'Path must be under project root' });
        }

        const content = await fsPromises.readFile(resolved, 'utf8');
        res.json({ content, path: resolved });
    } catch (error) {
        console.error('Error reading file:', error);
        if (error.code === 'ENOENT') {
            res.status(404).json({ error: 'File not found' });
        } else if (error.code === 'EACCES') {
            res.status(403).json({ error: 'Permission denied' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

// Serve raw file bytes for previews and downloads.
app.get('/api/projects/:projectName/files/content', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { path: filePath } = req.query;

        // Security: ensure the requested path is inside the project root
        if (!filePath) {
            return res.status(400).json({ error: 'Invalid file path' });
        }

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1544", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        const resolvedResult = resolvePathInProject(projectRoot, filePath);
        if (!resolvedResult.valid) {
            return res.status(403).json({ error: resolvedResult.error });
        }

        const resolved = resolvedResult.resolved;
        const stats = await fsPromises.stat(resolved).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1555", __pilotdeckCaught); return  null; });
        if (!stats?.isFile()) {
            return res.status(404).json({ error: 'File not found' });
        }

        const mimeType = mime.lookup(resolved) || 'application/octet-stream';
        if (req.method === 'HEAD' && (req.query.sha256 === '1' || req.query.sha256 === 'true')) {
            res.setHeader('X-PilotDeck-Content-SHA256', await sha256File(resolved));
        }
        await streamFileWithRange(req, res, resolved, {
            mimeType,
            downloadFilename: req.query.download ? path.basename(resolved) : null,
        });

    } catch (error) {
        console.error('Error serving binary file:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: error.message });
        }
    }
});

app.get('/api/office-preview/status', authenticateToken, officePreviewStatusRateLimiter, async (req, res) => {
    try {
        const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
        const configuredPreview = getConfiguredOfficePreviewSettings();
        const [libreOffice, candidates] = await Promise.all([
            getLibreOfficeStatus({ forceRefresh }),
            getLibreOfficeCandidateStatuses({ forceRefresh }),
        ]);
        res.json({
            service: configuredPreview.service,
            configuredBinaryPath: configuredPreview.binaryPath,
            libreOffice: {
                ...libreOffice,
                candidates,
            },
            supportedServices: [
                OFFICE_PREVIEW_SERVICE_BUILTIN,
                OFFICE_PREVIEW_SERVICE_LIBREOFFICE,
            ],
        });
    } catch (error) {
        console.error('Error reading Office preview status:', error);
        res.status(500).json({
            error: 'Failed to read Office preview status',
            code: 'OFFICE_PREVIEW_STATUS_FAILED',
        });
    }
});

// Convert Office files to PDF for lightweight read-only preview.
// This is an optional fallback for legacy Office/PPT formats; it only works
// when LibreOffice/soffice is available on the host.
app.get('/api/projects/:projectName/files/preview/pdf', authenticateToken, requireRealProjectFilesystem, officePreviewPdfRateLimiter, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { path: filePath } = req.query;
        const force = req.query.force === '1' || req.query.force === 'true';

        if (!filePath) {
            return res.status(400).json({ error: 'Invalid file path' });
        }

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1619", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        const resolvedResult = resolvePathInProject(projectRoot, filePath);
        if (!resolvedResult.valid) {
            return res.status(403).json({ error: resolvedResult.error });
        }

        const resolved = resolvedResult.resolved;
        const extension = getFileExtension(resolved);
        if (!OFFICE_PDF_PREVIEW_EXTENSIONS.has(extension)) {
            return res.status(400).json({ error: 'Unsupported Office preview format' });
        }

        const stats = await fsPromises.stat(resolved).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1635", __pilotdeckCaught); return  null; });
        if (!stats?.isFile()) {
            return res.status(404).json({ error: 'File not found' });
        }

        const officePreviewService = getConfiguredOfficePreviewService();
        if (officePreviewService !== OFFICE_PREVIEW_SERVICE_LIBREOFFICE) {
            return res.status(409).json({
                error: 'LibreOffice preview service is not selected',
                code: 'LIBREOFFICE_PREVIEW_NOT_SELECTED',
            });
        }

        const pdfPath = await convertOfficeDocumentToPdf(resolved, { force, projectRoot });
        await streamFileWithRange(req, res, pdfPath, {
            mimeType: 'application/pdf',
            cacheControl: 'no-store, no-cache, must-revalidate',
            pragma: 'no-cache',
        });
    } catch (error) {
        console.error('Error generating Office PDF preview:', error);
        if (!res.headersSent) {
            res.status(error.statusCode || 500).json({
                error: error.code === 'LIBREOFFICE_NOT_FOUND'
                    ? 'LibreOffice executable not found'
                    : error.code === 'OFFICE_PREVIEW_DISABLED'
                        ? 'Office preview service is disabled'
                        : 'Failed to generate Office PDF preview',
                code: error.code || 'OFFICE_PREVIEW_FAILED',
            });
        }
    }
});

// Preserve workbook semantics for spreadsheet previews. The manifest exposes
// visible worksheet tabs, while each worksheet is rendered as its own PDF so
// multi-page sheets remain grouped under one tab in the UI.
app.get('/api/projects/:projectName/files/preview/spreadsheet/manifest', authenticateToken, requireRealProjectFilesystem, officePreviewPdfRateLimiter, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { path: filePath } = req.query;
        const force = req.query.force === '1' || req.query.force === 'true';

        if (!filePath) {
            return res.status(400).json({ error: 'Invalid file path' });
        }

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1682", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }
        const resolvedResult = resolvePathInProject(projectRoot, filePath);
        if (!resolvedResult.valid) {
            return res.status(403).json({ error: resolvedResult.error });
        }
        const extension = getFileExtension(resolvedResult.resolved);
        if (!SPREADSHEET_PREVIEW_EXTENSIONS.has(extension)) {
            return res.status(400).json({ error: 'Unsupported spreadsheet preview format' });
        }
        if (
            extension !== 'xlsx'
            && getConfiguredOfficePreviewService() !== OFFICE_PREVIEW_SERVICE_LIBREOFFICE
        ) {
            return res.status(409).json({
                error: 'Legacy spreadsheet preview requires LibreOffice',
                code: 'LIBREOFFICE_PREVIEW_NOT_SELECTED',
            });
        }
        const manifest = await getSpreadsheetPreviewManifest(resolvedResult.resolved, { force });
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        return res.json(manifest);
    } catch (error) {
        console.error('Error reading spreadsheet preview manifest:', error);
        return res.status(error.statusCode || 500).json({
            error: error.message || 'Failed to read spreadsheet preview manifest',
            code: error.code || 'SPREADSHEET_PREVIEW_MANIFEST_FAILED',
        });
    }
});

app.get('/api/projects/:projectName/files/preview/spreadsheet/data', authenticateToken, requireRealProjectFilesystem, officePreviewPdfRateLimiter, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { path: filePath } = req.query;
        const force = req.query.force === '1' || req.query.force === 'true';

        if (!filePath) {
            return res.status(400).json({ error: 'Invalid file path' });
        }

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1725", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }
        const resolvedResult = resolvePathInProject(projectRoot, filePath);
        if (!resolvedResult.valid) {
            return res.status(403).json({ error: resolvedResult.error });
        }
        const extension = getFileExtension(resolvedResult.resolved);
        if (!SPREADSHEET_PREVIEW_EXTENSIONS.has(extension)) {
            return res.status(400).json({ error: 'Unsupported spreadsheet preview format' });
        }
        if (
            extension !== 'xlsx'
            && getConfiguredOfficePreviewService() !== OFFICE_PREVIEW_SERVICE_LIBREOFFICE
        ) {
            return res.status(409).json({
                error: 'Legacy spreadsheet preview requires LibreOffice',
                code: 'LIBREOFFICE_PREVIEW_NOT_SELECTED',
            });
        }

        const preview = await getSpreadsheetInteractivePreview(
            resolvedResult.resolved,
            { force },
        );
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        return res.json(preview);
    } catch (error) {
        console.error('Error generating interactive spreadsheet preview:', error);
        return res.status(error.statusCode || 500).json({
            error: error.statusCode
                ? error.message
                : 'Unable to generate spreadsheet preview. Please retry.',
            code: error.code || 'SPREADSHEET_INTERACTIVE_PREVIEW_FAILED',
        });
    }
});

app.get('/api/projects/:projectName/files/preview/spreadsheet/sheet', authenticateToken, requireRealProjectFilesystem, officePreviewPdfRateLimiter, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { path: filePath, sheet: sheetIndex } = req.query;
        const force = req.query.force === '1' || req.query.force === 'true';

        if (!filePath || sheetIndex === undefined) {
            return res.status(400).json({ error: 'File path and worksheet index are required' });
        }

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1774", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }
        const resolvedResult = resolvePathInProject(projectRoot, filePath);
        if (!resolvedResult.valid) {
            return res.status(403).json({ error: resolvedResult.error });
        }
        const extension = getFileExtension(resolvedResult.resolved);
        if (!SPREADSHEET_PREVIEW_EXTENSIONS.has(extension)) {
            return res.status(400).json({ error: 'Unsupported spreadsheet preview format' });
        }
        const officePreviewService = getConfiguredOfficePreviewService();
        if (officePreviewService !== OFFICE_PREVIEW_SERVICE_LIBREOFFICE) {
            return res.status(409).json({
                error: 'LibreOffice preview service is not selected',
                code: 'LIBREOFFICE_PREVIEW_NOT_SELECTED',
            });
        }

        const pdfPath = await getSpreadsheetSheetPreviewPdf(
            resolvedResult.resolved,
            Number(sheetIndex),
            { force },
        );
        await streamFileWithRange(req, res, pdfPath, {
            mimeType: 'application/pdf',
            cacheControl: 'no-store, no-cache, must-revalidate',
            pragma: 'no-cache',
        });
    } catch (error) {
        console.error('Error generating worksheet PDF preview:', error);
        if (!res.headersSent) {
            res.status(error.statusCode || 500).json({
                error: error.message || 'Failed to generate worksheet preview',
                code: error.code || 'SPREADSHEET_SHEET_PREVIEW_FAILED',
            });
        }
    }
});

// Serve project files through a stable project-root URL so generated HTML can
// load sibling CSS, JS and image assets with normal relative paths.
app.get('/api/projects/:projectName/preview/*', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const relativeFilePath = req.params[0] || 'index.html';

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1822", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        const resolvedResult = resolvePathInProject(projectRoot, relativeFilePath);
        if (!resolvedResult.valid) {
            return res.status(403).json({ error: resolvedResult.error });
        }

        let resolved = resolvedResult.resolved;
        let stats = await fsPromises.stat(resolved).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1833", __pilotdeckCaught); return  null; });
        if (stats?.isDirectory()) {
            resolved = path.join(resolved, 'index.html');
            stats = await fsPromises.stat(resolved).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1836", __pilotdeckCaught); return  null; });
        }

        if (!stats || !stats.isFile()) {
            return res.status(404).type('text/plain').send('Preview file not found.');
        }

        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        setPreviewContentType(res, resolved);
        fs.createReadStream(resolved).pipe(res);
    } catch (error) {
        console.error('Error serving project preview:', error);
        res.status(500).json({ error: error.message });
    }
});

// Download the complete project as a zip archive.
app.get('/api/projects/:projectName/download', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1856", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        const rootStats = await fsPromises.stat(projectRoot).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1861", __pilotdeckCaught); return  null; });
        if (!rootStats?.isDirectory()) {
            return res.status(404).json({ error: 'Project directory not found' });
        }

        const zip = new JSZip();
        await addDirectoryToZip(zip, projectRoot, projectRoot);

        const filename = getSafeZipFilename(projectName);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', contentDispositionAttachment(filename));

        const zipStream = zip.generateNodeStream({
            type: 'nodebuffer',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 },
        });
        zipStream.on('error', (error) => {
            console.error('Error streaming project zip:', error);
            if (!res.headersSent) {
                res.status(500).json({ error: 'Failed to generate project archive' });
            } else {
                res.end();
            }
        });
        zipStream.pipe(res);
    } catch (error) {
        console.error('Error downloading project archive:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: error.message });
        }
    }
});

// Save file content endpoint
app.put('/api/projects/:projectName/file', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { filePath, content } = req.body;


        // Security: ensure the requested path is inside the project root
        if (!filePath) {
            return res.status(400).json({ error: 'Invalid file path' });
        }

        if (content === undefined) {
            return res.status(400).json({ error: 'Content is required' });
        }

        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:1911", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        // Handle both absolute and relative paths
        const resolved = path.isAbsolute(filePath)
            ? path.resolve(filePath)
            : path.resolve(projectRoot, filePath);
        if (!isPathInsideOrEqual(projectRoot, resolved)) {
            return res.status(403).json({ error: 'Path must be under project root' });
        }

        const fileService = new ProjectFileService({ projectRoot });
        const safePath = await fileService.resolveSafeWriting(path.relative(projectRoot, resolved));
        await fsPromises.writeFile(safePath, content, 'utf8');

        res.json({
            success: true,
            path: resolved,
            message: 'File saved successfully'
        });
    } catch (error) {
        console.error('Error saving file:', error);
        if (error instanceof WorkspaceBoundaryError) {
            res.status(403).json({ error: 'Path must be under project root' });
        } else if (error.code === 'ENOENT') {
            res.status(404).json({ error: 'File or directory not found' });
        } else if (error.code === 'EACCES') {
            res.status(403).json({ error: 'Permission denied' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

app.get('/api/projects/:projectName/files', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {

        // Using fsPromises from import

        // Use extractProjectDirectory to get the actual project path
        let actualPath;
        try {
            actualPath = await extractProjectDirectory(req.params.projectName);
        } catch (error) {
            console.error('Error extracting project directory:', error);
            // Fallback to simple dash replacement
            actualPath = req.params.projectName.replace(/-/g, '/');
        }

        // Check if path exists
        try {
            await fsPromises.access(actualPath);
        } catch (e) {
      logUiServerCatch("ui.ui/server/index.js:1962", e);
            return res.status(404).json({ error: `Project path not found: ${actualPath}` });
        }

        const files = await getFileTree(actualPath, 10, 0, true);
        res.json(files);
    } catch (error) {
        console.error('[ERROR] File tree error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// ============================================================================
// FILE OPERATIONS API ENDPOINTS
// ============================================================================

/**
 * Validate that a path is within the project root
 * @param {string} projectRoot - The project root path
 * @param {string} targetPath - The path to validate
 * @returns {{ valid: boolean, resolved?: string, error?: string }}
 */
function validatePathInProject(projectRoot, targetPath) {
    const resolved = path.isAbsolute(targetPath)
        ? path.resolve(targetPath)
        : path.resolve(projectRoot, targetPath);
    if (!isPathInsideOrEqual(projectRoot, resolved)) {
        return { valid: false, error: 'Path must be under project root' };
    }
    return { valid: true, resolved };
}

/**
 * Validate filename - check for invalid characters
 * @param {string} name - The filename to validate
 * @returns {{ valid: boolean, error?: string }}
 */
function validateFilename(name) {
    if (!name || !name.trim()) {
        return { valid: false, error: 'Filename cannot be empty' };
    }
    // Check for invalid characters (Windows + Unix)
    const invalidChars = /[<>:"/\\|?*\x00-\x1f]/;
    if (invalidChars.test(name)) {
        return { valid: false, error: 'Filename contains invalid characters' };
    }
    // Check for reserved names (Windows)
    const reserved = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
    if (reserved.test(name)) {
        return { valid: false, error: 'Filename is a reserved name' };
    }
    // Check for dots only
    if (/^\.+$/.test(name)) {
        return { valid: false, error: 'Filename cannot be only dots' };
    }
    return { valid: true };
}

// POST /api/projects/:projectName/files/create - Create new file or directory
app.post('/api/projects/:projectName/files/create', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { path: parentPath, type, name } = req.body;

        // Validate input
        if (!name || !type) {
            return res.status(400).json({ error: 'Name and type are required' });
        }

        if (!['file', 'directory'].includes(type)) {
            return res.status(400).json({ error: 'Type must be "file" or "directory"' });
        }

        const nameValidation = validateFilename(name);
        if (!nameValidation.valid) {
            return res.status(400).json({ error: nameValidation.error });
        }

        // Get project root
        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:2041", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        // Build and validate target path
        const targetDir = parentPath || '';
        const targetPath = targetDir ? path.join(targetDir, name) : name;
        const validation = validatePathInProject(projectRoot, targetPath);
        if (!validation.valid) {
            return res.status(403).json({ error: validation.error });
        }

        const resolvedPath = validation.resolved;

        // Check if already exists
        try {
            await fsPromises.access(resolvedPath);
            return res.status(409).json({ error: `${type === 'file' ? 'File' : 'Directory'} already exists` });
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:2060", __pilotdeckCaught);
            // Doesn't exist, which is what we want
        }

        // Create file or directory
        if (type === 'directory') {
            await fsPromises.mkdir(resolvedPath, { recursive: false });
        } else {
            // Ensure parent directory exists
            const parentDir = path.dirname(resolvedPath);
            try {
                await fsPromises.access(parentDir);
            } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:2072", __pilotdeckCaught);
                await fsPromises.mkdir(parentDir, { recursive: true });
            }
            await fsPromises.writeFile(resolvedPath, '', 'utf8');
        }

        res.json({
            success: true,
            path: resolvedPath,
            name,
            type,
            message: `${type === 'file' ? 'File' : 'Directory'} created successfully`
        });
    } catch (error) {
        console.error('Error creating file/directory:', error);
        if (error.code === 'EACCES') {
            res.status(403).json({ error: 'Permission denied' });
        } else if (error.code === 'ENOENT') {
            res.status(404).json({ error: 'Parent directory not found' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

// PUT /api/projects/:projectName/files/rename - Rename file or directory
app.put('/api/projects/:projectName/files/rename', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { oldPath, newName } = req.body;

        // Validate input
        if (!oldPath || !newName) {
            return res.status(400).json({ error: 'oldPath and newName are required' });
        }

        const nameValidation = validateFilename(newName);
        if (!nameValidation.valid) {
            return res.status(400).json({ error: nameValidation.error });
        }

        // Get project root
        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:2114", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        // Validate old path
        const oldValidation = validatePathInProject(projectRoot, oldPath);
        if (!oldValidation.valid) {
            return res.status(403).json({ error: oldValidation.error });
        }

        const resolvedOldPath = oldValidation.resolved;

        // Check if old path exists
        try {
            await fsPromises.access(resolvedOldPath);
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:2130", __pilotdeckCaught);
            return res.status(404).json({ error: 'File or directory not found' });
        }

        // Build and validate new path
        const parentDir = path.dirname(resolvedOldPath);
        const resolvedNewPath = path.join(parentDir, newName);
        const newValidation = validatePathInProject(projectRoot, resolvedNewPath);
        if (!newValidation.valid) {
            return res.status(403).json({ error: newValidation.error });
        }

        // Check if new path already exists
        try {
            await fsPromises.access(resolvedNewPath);
            return res.status(409).json({ error: 'A file or directory with this name already exists' });
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:2146", __pilotdeckCaught);
            // Doesn't exist, which is what we want
        }

        // Rename
        await fsPromises.rename(resolvedOldPath, resolvedNewPath);

        res.json({
            success: true,
            oldPath: resolvedOldPath,
            newPath: resolvedNewPath,
            newName,
            message: 'Renamed successfully'
        });
    } catch (error) {
        console.error('Error renaming file/directory:', error);
        if (error.code === 'EACCES') {
            res.status(403).json({ error: 'Permission denied' });
        } else if (error.code === 'ENOENT') {
            res.status(404).json({ error: 'File or directory not found' });
        } else if (error.code === 'EXDEV') {
            res.status(400).json({ error: 'Cannot move across different filesystems' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

// DELETE /api/projects/:projectName/files - Delete file or directory
app.delete('/api/projects/:projectName/files', authenticateToken, requireRealProjectFilesystem, async (req, res) => {
    try {
        const { projectName } = req.params;
        const { path: targetPath, type } = req.body;

        // Validate input
        if (!targetPath) {
            return res.status(400).json({ error: 'Path is required' });
        }

        // Get project root
        const projectRoot = await extractProjectDirectory(projectName).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/index.js:2186", __pilotdeckCaught); return  null; });
        if (!projectRoot) {
            return res.status(404).json({ error: 'Project not found' });
        }

        // Validate path
        const validation = validatePathInProject(projectRoot, targetPath);
        if (!validation.valid) {
            return res.status(403).json({ error: validation.error });
        }

        const resolvedPath = validation.resolved;

        // Check if path exists and get stats
        let stats;
        try {
            stats = await fsPromises.stat(resolvedPath);
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:2203", __pilotdeckCaught);
            return res.status(404).json({ error: 'File or directory not found' });
        }

        // Prevent deleting the project root itself
        if (resolvedPath === path.resolve(projectRoot)) {
            return res.status(403).json({ error: 'Cannot delete project root directory' });
        }

        // Delete based on type
        if (stats.isDirectory()) {
            await fsPromises.rm(resolvedPath, { recursive: true, force: true });
        } else {
            await fsPromises.unlink(resolvedPath);
        }

        res.json({
            success: true,
            path: resolvedPath,
            type: stats.isDirectory() ? 'directory' : 'file',
            message: 'Deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting file/directory:', error);
        if (error.code === 'EACCES') {
            res.status(403).json({ error: 'Permission denied' });
        } else if (error.code === 'ENOENT') {
            res.status(404).json({ error: 'File or directory not found' });
        } else if (error.code === 'ENOTEMPTY') {
            res.status(400).json({ error: 'Directory is not empty' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

const uploadFilesHandler = createWorkspaceFileUploadHandler({ resolveProject: extractProjectDirectory });

app.post('/api/projects/:projectName/files/upload/check', authenticateToken, requireRealProjectFilesystem,
    createWorkspaceUploadCheckHandler({ resolveProject: extractProjectDirectory }));

app.post('/api/projects/:projectName/files/upload', authenticateToken, requireRealProjectFilesystem, uploadFilesHandler);

/**
 * Proxy an authenticated client WebSocket to a plugin's internal WS server.
 * Auth is enforced by verifyClient before this function is reached.
 */
function handlePluginWsProxy(clientWs, pathname) {
    if (clientWs.readyState !== WebSocket.OPEN) return;
    const pluginName = pathname.replace('/plugin-ws/', '');
    if (!pluginName || /[^a-zA-Z0-9_-]/.test(pluginName)) {
        clientWs.close(4400, 'Invalid plugin name');
        return;
    }

    const port = getPluginPort(pluginName);
    if (!port) {
        clientWs.close(4404, 'Plugin not running');
        return;
    }

    const upstream = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const closeUpstream = () => {
        if (upstream.readyState === WebSocket.CONNECTING) upstream.terminate();
        else if (upstream.readyState === WebSocket.OPEN) upstream.close();
    };

    upstream.on('open', () => {
        if (clientWs.readyState !== WebSocket.OPEN) { closeUpstream(); return; }
        console.log(`[Plugins] WS proxy connected to "${pluginName}" on port ${port}`);
    });

    // Relay messages bidirectionally
    upstream.on('message', (data) => {
        if (clientWs.readyState === WebSocket.OPEN) clientWs.send(data);
    });
    clientWs.on('message', (data) => {
        if (webSocketSends.isDisposed) return;
        if (upstream.readyState === WebSocket.OPEN) upstream.send(data);
    });

    // Propagate close in both directions
    upstream.on('close', () => { if (clientWs.readyState === WebSocket.OPEN) clientWs.close(); });
    clientWs.on('close', closeUpstream);

    upstream.on('error', (err) => {
        console.error(`[Plugins] WS proxy error for "${pluginName}":`, err.message);
        if (clientWs.readyState === WebSocket.OPEN) clientWs.close(4502, 'Upstream error');
    });
    clientWs.on('error', closeUpstream);
    webSocketSends.attach(upstream);
}

// WebSocket connection handler that routes based on URL path
wss.on('connection', (ws, request) => {
    if (!webSocketSends.attach(ws)) return;
    const url = request.url;
    console.log('[INFO] Client connected to:', url);

    // Parse URL to get pathname without query parameters
    const urlObj = new URL(url, 'http://localhost');
    const pathname = urlObj.pathname;

    if (pathname === '/shell') {
        handleShellConnection(ws);
    } else if (pathname === '/ws') {
        handleChatConnection(ws, request);
    } else if (pathname.startsWith('/plugin-ws/')) {
        handlePluginWsProxy(ws, pathname);
    } else {
        console.log('[WARN] Unknown WebSocket path:', pathname);
        ws.close();
    }
});

/**
 * WebSocket Writer - Wrapper for WebSocket to match SSEStreamWriter interface
 *
 * Provider files use `createNormalizedMessage()` from `providers/types.js` and
 * adapter `normalizeMessage()` to produce unified NormalizedMessage events.
 * The writer simply serialises and sends.
 */
class WebSocketWriter {
    constructor(ws, userId = null) {
        this.ws = ws;
        this.sessionId = null;
        this.userId = userId;
        this.isWebSocketWriter = true;  // Marker for transport detection
    }

    send(data) {
        broadcastSessionActivity(data, this.userId);
        const message = JSON.stringify(data);
        if (this.ws.readyState === 1) { // WebSocket.OPEN
            this.ws.send(message);
            return;
        }

        // A chat turn can outlive the browser WebSocket that submitted it
        // (refresh, reconnect, dev-client hiccup). Keep the gateway stream live
        // by handing subsequent frames to the user's replacement connection.
        connectedClients.forEach((client) => {
            if (client.readyState !== 1) return; // WebSocket.OPEN
            if (client.__pilotdeckUserId !== this.userId) return;
            client.send(message);
        });
    }

    updateWebSocket(newRawWs) {
        this.ws = newRawWs;
    }

    setSessionId(sessionId) {
        this.sessionId = sessionId;
    }

    getSessionId() {
        return this.sessionId;
    }
}

// Handle chat WebSocket connections
function handleChatConnection(ws, request) {
    console.log('[INFO] Chat WebSocket connected');

    // Add to connected clients for project updates
    const userId = request?.user?.id ?? request?.user?.userId ?? null;
    ws.__pilotdeckUserId = userId;
    connectedClients.add(ws);
    // PilotDeck's cron manager lives inside `pilotdeck server`;
    // no legacy daemon lease is needed.
    let cleanedUp = false;

    // Wrap WebSocket with writer for consistent interface with SSEStreamWriter
    const writer = new WebSocketWriter(ws, userId);
    const streamWriter = {
        send: (data) => broadcastChatFrame(data, ws, userId),
    };

    ws.on('message', async (message) => {
        if (webSocketSends.isDisposed) return;
        const releaseRequest = webChatRequests.admit();
        if (!releaseRequest) return;
        try {
            const data = JSON.parse(message);

            if (data.type === 'ping') return;
            if (data.type === 'get-session-activity') {
                writer.send({type: 'session-activity-snapshot', activities: sessionActivityRegistry.snapshot(userId)});
                return;
            }
            const requestSessionId = normalizeSessionId(data.sessionId);

            if (data.type === 'watch-session') {
                if (requestSessionId) {
                    sessionWatchRegistry.watch(requestSessionId, ws);
                    const queueState = await getInputQueueStateViaGateway(requestSessionId, data.options || {});
                    if (queueState) writer.send(queueState);
                }
                return;
            }

            if (data.type === 'unwatch-session') {
                if (requestSessionId) {
                    sessionWatchRegistry.unwatch(requestSessionId, ws);
                }
                return;
            }

            if (
                data.type === 'pilotdeck-command' ||
                // Deprecated: legacy per-provider frame types kept for back-compat.
                data.type === 'claude-command' ||
                data.type === 'cursor-command' ||
                data.type === 'codex-command' ||
                data.type === 'gemini-command'
            ) {
                console.log('[DEBUG] User message:', data.command || '[Continue/Resume]');
                console.log('📁 Project:', data.options?.projectPath || data.options?.cwd || 'Unknown');
                console.log('🔄 Session:', data.options?.sessionId ? 'Resume' : 'New');
                const commandSessionId = normalizeSessionId(data.options?.sessionId || data.options?.sessionKey);
                if (commandSessionId) {
                    sessionWatchRegistry.watch(commandSessionId, ws);
                    const userVisibleInput = typeof data.options?.userVisibleInput === 'string'
                        ? data.options.userVisibleInput.trim()
                        : '';
                    if (userVisibleInput) {
                        const nowIso = new Date().toISOString();
                        const provider = data.options?.providerHint || 'pilotdeck';
                        const [optimisticUserFrame, optimisticStatusFrame] = createOptimisticUserFrames({
                            sessionId: commandSessionId,
                            provider,
                            userVisibleInput,
                            options: data.options,
                            timestamp: nowIso,
                        });
                        // The submitting tab already rendered its optimistic user row.
                        // Push only to sibling watchers so they mirror instantly.
                        broadcastToSessionWatchers(commandSessionId, optimisticUserFrame, userId, ws);
                        broadcastToSessionWatchers(commandSessionId, optimisticStatusFrame, userId, ws);
                    }
                }
                const providerHint = data.options?.providerHint || data.type.replace('-command', '');
                await runChatViaGateway(data.command, data.options, streamWriter, providerHint);
            } else if (data.type === 'get-input-queue') {
                const queueState = await getInputQueueStateViaGateway(requestSessionId, data.options || {});
                if (queueState) writer.send(queueState);
            } else if (data.type === 'queue-input') {
                const result = await enqueueInputViaGateway(
                    requestSessionId,
                    data.item,
                    streamWriter,
                    data.provider || 'pilotdeck',
                );
                writer.send({
                    type: 'input-queue-operation-result',
                    operation: 'enqueue',
                    requestId: data.requestId,
                    sessionId: requestSessionId,
                    ...result,
                });
            } else if (data.type === 'delete-queued-input') {
                const result = await deleteQueuedInputViaGateway(requestSessionId, data.itemId, streamWriter);
                if (result.ok) {
                    // A submitting tab can retain sidebar activity after navigating
                    // away (and unwatching). Notify every socket for this user.
                    const payload = JSON.stringify({
                        type: 'session-input-removed', sessionId: requestSessionId, itemId: data.itemId,
                    });
                    connectedClients.forEach((client) => {
                        if (client.readyState === WebSocket.OPEN && (client.__pilotdeckUserId ?? null) === userId) {
                            client.send(payload);
                        }
                    });
                }
                writer.send({
                    type: 'input-queue-operation-result',
                    operation: 'delete',
                    requestId: data.requestId,
                    sessionId: requestSessionId,
                    ...result,
                });
            } else if (data.type === 'move-queued-input') {
                const result = moveQueuedInputToFrontViaGateway(requestSessionId, data.itemId, streamWriter);
                writer.send({
                    type: 'input-queue-operation-result',
                    operation: 'move',
                    requestId: data.requestId,
                    sessionId: requestSessionId,
                    ...result,
                });
            } else if (data.type === 'steer-queued-input') {
                const result = await steerQueuedInputViaGateway(
                    requestSessionId,
                    data.itemId,
                    streamWriter,
                    data.provider || 'pilotdeck',
                );
                writer.send({
                    type: 'input-queue-operation-result',
                    operation: 'steer',
                    requestId: data.requestId,
                    sessionId: requestSessionId,
                    ...result,
                });
            } else if (data.type === 'resume-input-queue') {
                const result = await resumeInputQueueViaGateway(
                    requestSessionId,
                    streamWriter,
                    data.provider || 'pilotdeck',
                );
                writer.send({
                    type: 'input-queue-operation-result',
                    operation: 'resume',
                    requestId: data.requestId,
                    sessionId: requestSessionId,
                    ...result,
                });
            } else if (data.type === 'regenerate-last-message') {
                const sessionId = normalizeSessionId(data.sessionId || data.options?.sessionId);
                const requestId = typeof data.requestId === 'string' ? data.requestId : null;
                const expectedTurnId = typeof data.expectedTurnId === 'string'
                    ? data.expectedTurnId.trim()
                    : '';
                const provider = data.options?.providerHint || 'pilotdeck';
                if (sessionId) {
                    sessionWatchRegistry.watch(sessionId, ws);
                }
                await regenerateLastMessageTransaction({
                    data,
                    sessionId,
                    requestId,
                    expectedTurnId,
                    provider,
                    writer,
                    streamWriter,
                    replaceLastTurn: replaceLastTurnViaGateway,
                    finalizeLastTurnReplacement: finalizeLastTurnReplacementViaGateway,
                    runChat: runChatViaGateway,
                });
            } else if (data.type === 'abort-session') {
                console.log('[DEBUG] Abort session request:', data.sessionId);
                const provider = data.provider || 'pilotdeck';
                pauseInputQueueViaGateway(data.sessionId, streamWriter, 'user_stopped');
                const success = await abortViaGateway(data.sessionId, provider);
                writer.send(createNormalizedMessage({ kind: 'complete', exitCode: success ? 0 : 1, aborted: true, success, sessionId: data.sessionId, provider }));
            } else if (data.type === 'permission-response') {
                if (data.requestId) {
                    await decidePermissionViaGateway(
                        data.requestId,
                        data.allow ? 'allow' : 'deny',
                        {
                            remember: Boolean(data.rememberEntry),
                            reason: data.message,
                        },
                    );
                    const resolvedSessionId = normalizeSessionId(data.sessionId);
                    if (resolvedSessionId) {
                        broadcastToSessionWatchers(
                            resolvedSessionId,
                            createNormalizedMessage({
                                kind: 'permission_cancelled',
                                requestId: data.requestId,
                                sessionId: resolvedSessionId,
                                provider: data.provider || 'pilotdeck',
                            }),
                            userId,
                        );
                    }
                }
            } else if (data.type === 'session-permission-grant') {
                const result = await grantSessionPermissionViaGateway(data.sessionId, data.entry);
                ws.send(JSON.stringify({
                    type: 'session-permission-grant-result',
                    requestId: typeof data.requestId === 'string' ? data.requestId : null,
                    sessionId: data.sessionId,
                    entry: data.entry,
                    granted: result.granted === true,
                    ...(typeof result.entry === 'string' ? { grantedEntry: result.entry } : {}),
                }));
            } else if (data.type === 'elicitation-response') {
                if (data.requestId) {
                    await elicitationRespondViaGateway(data.requestId, data.answer);
                    const resolvedSessionId = normalizeSessionId(data.sessionId);
                    if (resolvedSessionId) {
                        broadcastToSessionWatchers(
                            resolvedSessionId,
                            createNormalizedMessage({
                                kind: 'permission_cancelled',
                                requestId: data.requestId,
                                sessionId: resolvedSessionId,
                                provider: data.provider || 'pilotdeck',
                            }),
                            userId,
                        );
                    }
                }
            } else if (['user-dialog-list', 'user-dialog-claim', 'user-dialog-release', 'user-dialog-respond'].includes(data.type)) {
                try {
                    const result = await userDialogCommandViaGateway(data);
                    if (requestSessionId) sessionWatchRegistry.watch(requestSessionId, ws);
                    writer.send({type: `${data.type}-result`, sessionId: data.sessionId,
                        requestId: data.requestId, result});
                } catch (error) {
                    writer.send({type: `${data.type}-result`, sessionId: data.sessionId,
                        requestId: data.requestId, error: {code: error.code || 'USER_DIALOG_COMMAND_FAILED', message: error.message}});
                }
            } else if (data.type === 'check-session-status') {
                const sessionId = data.sessionId;
                if (normalizeSessionId(sessionId)) {
                    sessionWatchRegistry.watch(sessionId, ws);
                }
                const includeActiveTurnMessages = data.includeActiveTurnMessages !== false;
                const activity = await getSessionActivityViaGateway(
                    sessionId,
                    data.provider || 'pilotdeck',
                    includeActiveTurnMessages,
                    streamWriter,
                );
                writer.send({
                    type: 'session-status',
                    sessionId,
                    provider: data.provider || 'pilotdeck',
                    isProcessing: activity.isProcessing,
                    activeRunId: activity.activeRunId,
                    expectedActiveRunId: typeof data.expectedActiveRunId === 'string' && data.expectedActiveRunId.trim()
                        ? data.expectedActiveRunId.trim()
                        : null,
                    statusRequestId: Number.isSafeInteger(data.statusRequestId)
                        ? data.statusRequestId
                        : null,
                    activeTurnMessages: includeActiveTurnMessages ? activity.activeTurnMessages : [],
                    tokenBudget: getSessionTokenBudget(sessionId),
                });
            } else if (data.type === 'get-pending-permissions') {
                // Pending-permission introspection is gateway-internal. The
                // permission_request event already contains everything the
                // UI needs, so the response is now an empty stub.
                writer.send({
                    type: 'pending-permissions-response',
                    sessionId: data.sessionId,
                    data: [],
                });
            } else if (data.type === 'get-active-sessions') {
                const ids = getActiveSessionIdsViaGateway();
                // Keep the four-provider keys so the legacy UI store does
                // not need to change shape; everything routes through
                // PilotDeck under the hood.
                writer.send({
                    type: 'active-sessions',
                    sessions: { claude: ids, cursor: [], codex: [], gemini: [], pilotdeck: ids },
                });
            }
        } catch (error) {
            console.error('[ERROR] Chat WebSocket error:', error.message);
            writer.send({
                type: 'error',
                error: error.message
            });
        } finally {
            releaseRequest();
        }
    });

    const cleanup = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        // Remove from connected clients
        connectedClients.delete(ws);
        sessionWatchRegistry.removeClient(ws);
    };

    ws.on('close', (code, reason) => {
        const reasonText = reason?.toString?.() || '';
        console.log(`🔌 Chat client disconnected code=${code}${reasonText ? ` reason=${reasonText}` : ''}`);
        cleanup();
    });
    ws.on('error', () => {
        cleanup();
    });
}

// Handle shell WebSocket connections
function handleShellConnection(ws) {
    console.log('🐚 Shell client connected');
    let shellProcess = null;
    let ptySessionKey = null;
    let boundTerminal = null;
    let urlDetectionBuffer = '';
    const announcedAuthUrls = new Set();
    const detachBoundTerminal = () => {
        const binding = boundTerminal;
        boundTerminal = null;
        if (!binding) return null;
        return terminalSessions.detach(binding.key, binding.pty, ws);
    };

    ws.on('message', async (message) => {
        if (webSocketSends.isDisposed) return;
        try {
            const data = JSON.parse(message);
            console.log('📨 Shell message received:', data.type);

            if (data.type === 'init') {
                const projectPath = data.projectPath || process.cwd();
                const sessionId = data.sessionId;
                const hasSession = data.hasSession;
                const provider = data.provider || 'pilotdeck';
                const initialCommand = data.initialCommand;
                const isPlainShell = data.isPlainShell || (!!initialCommand && !hasSession) || provider === 'plain-shell';
                urlDetectionBuffer = '';
                announcedAuthUrls.clear();

                const isLoginCommand = initialCommand && (
                    initialCommand.includes('setup-token') ||
                    initialCommand.includes('cursor-agent login') ||
                    initialCommand.includes('auth login')
                );

                // Include command hash in session key so different commands get separate sessions
                const commandSuffix = isPlainShell && initialCommand
                    ? `_cmd_${Buffer.from(initialCommand).toString('base64').slice(0, 16)}`
                    : '';
                ptySessionKey = `${projectPath}_${sessionId || 'default'}${commandSuffix}`;

                // Kill any existing login session before starting fresh
                if (isLoginCommand) {
                    const oldSession = terminalSessions.get(ptySessionKey);
                    if (oldSession) {
                        console.log('🧹 Cleaning up existing login session:', ptySessionKey);
                        terminalSessions.replace(ptySessionKey);
                    }
                }

                const existingSession = isLoginCommand ? null : terminalSessions.get(ptySessionKey);
                if (existingSession) {
                    console.log('♻️  Reconnecting to existing PTY session:', ptySessionKey);
                    shellProcess = existingSession.pty;
                    detachBoundTerminal();
                    const reconnected = terminalSessions.reconnect(ptySessionKey, shellProcess, ws);
                    if (!reconnected) {
                        shellProcess = null;
                        return;
                    }
                    boundTerminal = { key: ptySessionKey, pty: shellProcess };

                    ws.send(JSON.stringify({
                        type: 'output',
                        data: `\x1b[36m[Reconnected to existing session]\x1b[0m\r\n`
                    }));

                    if (reconnected.buffer.length > 0) {
                        console.log(`📜 Sending ${reconnected.buffer.length} buffered messages`);
                        reconnected.buffer.forEach(bufferedData => {
                            ws.send(JSON.stringify({
                                type: 'output',
                                data: bufferedData
                            }));
                        });
                    }

                    return;
                }

                console.log('[INFO] Starting shell in:', projectPath);
                console.log('📋 Session info:', hasSession ? `Resume session ${sessionId}` : (isPlainShell ? 'Plain shell mode' : 'New session'));
                console.log('🤖 Provider:', isPlainShell ? 'plain-shell' : provider);
                if (initialCommand) {
                    console.log('⚡ Initial command:', initialCommand);
                }

                // First send a welcome message
                let welcomeMsg;
                if (isPlainShell) {
                    welcomeMsg = `\x1b[36mStarting terminal in: ${projectPath}\x1b[0m\r\n`;
                } else {
                    const providerName = provider === 'pilotdeck' ? 'PilotDeck' : (provider === 'cursor' ? 'Cursor' : (provider === 'codex' ? 'Codex' : (provider === 'gemini' ? 'Gemini' : 'Claude')));
                    welcomeMsg = hasSession ?
                        `\x1b[36mResuming ${providerName} session ${sessionId} in: ${projectPath}\x1b[0m\r\n` :
                        `\x1b[36mStarting new ${providerName} session in: ${projectPath}\x1b[0m\r\n`;
                }

                ws.send(JSON.stringify({
                    type: 'output',
                    data: welcomeMsg
                }));

                try {
                    // Validate projectPath — resolve to absolute and verify it exists
                    const resolvedProjectPath = path.resolve(projectPath);
                    try {
                        const stats = fs.statSync(resolvedProjectPath);
                        if (!stats.isDirectory()) {
                            throw new Error('Not a directory');
                        }
                    } catch (pathErr) {
      logUiServerCatch("ui.ui/server/index.js:2775", pathErr);
                        ws.send(JSON.stringify({ type: 'error', message: 'Invalid project path' }));
                        return;
                    }

                    // Validate sessionId — only allow safe characters
                    const safeSessionIdPattern = /^[a-zA-Z0-9_.\-:]+$/;
                    if (sessionId && !safeSessionIdPattern.test(sessionId)) {
                        ws.send(JSON.stringify({ type: 'error', message: 'Invalid session ID' }));
                        return;
                    }

                    // Prefer Git Bash on Windows so agent commands can use POSIX shell syntax.
                    const shellConfig = getDefaultPtyShell();

                    // Build shell command — use cwd for project path (never interpolate into shell string)
                    let shellCommand;
                    if (isPlainShell) {
                        // Plain shell mode - run the initial command in the project directory
                        shellCommand = initialCommand;
                    } else if (provider === 'cursor') {
                        if (hasSession && sessionId) {
                            shellCommand = `cursor-agent --resume="${sessionId}"`;
                        } else {
                            shellCommand = 'cursor-agent';
                        }
                    } else if (provider === 'codex') {
                        // Use codex command; attempt to resume and fall back to a new session when the resume fails.
                        if (hasSession && sessionId) {
                            shellCommand = shellConfig.kind === 'powershell'
                                ? `codex resume "${sessionId}"; if ($LASTEXITCODE -ne 0) { codex }`
                                : `codex resume "${sessionId}" || codex`;
                        } else {
                            shellCommand = 'codex';
                        }
                    } else if (provider === 'gemini') {
                        const command = initialCommand || 'gemini';
                        let resumeId = sessionId;
                        if (hasSession && sessionId) {
                            try {
                                // Gemini CLI enforces its own native session IDs, unlike other agents that accept arbitrary string names.
                                // The UI only knows about its internal generated `sessionId` (e.g. gemini_1234).
                                // We must fetch the mapping from the backend session manager to pass the native `cliSessionId` to the shell.
                                const sess = sessionManager.getSession(sessionId);
                                if (sess && sess.cliSessionId) {
                                    resumeId = sess.cliSessionId;
                                    // Validate the looked-up CLI session ID too
                                    if (!safeSessionIdPattern.test(resumeId)) {
                                        resumeId = null;
                                    }
                                }
                            } catch (err) {
                                console.error('Failed to get Gemini CLI session ID:', err);
                            }
                        }

                        if (hasSession && resumeId) {
                            shellCommand = `${command} --resume "${resumeId}"`;
                        } else {
                            shellCommand = command;
                        }
                    } else if (provider === 'pilotdeck') {
                        const command = initialCommand || 'pilotdeck';
                        if (hasSession && sessionId) {
                            shellCommand = shellConfig.kind === 'powershell'
                                ? `pilotdeck --resume "${sessionId}"; if ($LASTEXITCODE -ne 0) { pilotdeck }`
                                : `pilotdeck --resume "${sessionId}" || pilotdeck`;
                        } else {
                            shellCommand = command;
                        }
                    } else {
                        const command = initialCommand || 'claude';
                        if (hasSession && sessionId) {
                            shellCommand = shellConfig.kind === 'powershell'
                                ? `claude --resume "${sessionId}"; if ($LASTEXITCODE -ne 0) { claude }`
                                : `claude --resume "${sessionId}" || claude`;
                        } else {
                            shellCommand = command;
                        }
                    }

                    console.log('🔧 Executing shell command:', shellCommand);

                    const shell = shellConfig.shell;
                    const shellArgs = shellConfig.args(shellCommand);

                    // Use terminal dimensions from client if provided, otherwise use defaults
                    const termCols = data.cols || 80;
                    const termRows = data.rows || 24;
                    console.log('📐 Using terminal dimensions:', termCols, 'x', termRows);

                    if (terminalSessions.isDisposed) {
                        ws.send(JSON.stringify({ type: 'error', message: 'Terminal server is shutting down' }));
                        return;
                    }
                    const spawnedPty = terminalPty.spawn({
                        shell,
                        args: shellArgs,
                        name: 'xterm-256color',
                        cols: termCols,
                        rows: termRows,
                        cwd: resolvedProjectPath,
                        env: {
                            ...process.env,
                            TERM: 'xterm-256color',
                            COLORTERM: 'truecolor',
                            FORCE_COLOR: '3'
                        }
                    });
                    shellProcess = spawnedPty;
                    const spawnedSessionKey = ptySessionKey;

                    console.log('🟢 Shell process started with PTY, PID:', spawnedPty.pid);

                    detachBoundTerminal();
                    const registeredSession = terminalSessions.register(spawnedSessionKey, {
                        pty: spawnedPty,
                        ws: ws,
                        projectPath,
                        sessionId
                    });
                    if (!registeredSession) {
                        shellProcess = null;
                        ws.send(JSON.stringify({ type: 'error', message: 'Terminal server is shutting down' }));
                        return;
                    }
                    boundTerminal = { key: spawnedSessionKey, pty: spawnedPty };

                    // Handle data output
                    spawnedPty.onData((data) => {
                        const session = terminalSessions.appendOutput(spawnedSessionKey, spawnedPty, data);
                        if (!session) return;

                        if (session.ws && session.ws.readyState === WebSocket.OPEN) {
                            let outputData = data;

                            const cleanChunk = stripAnsiSequences(data);
                            urlDetectionBuffer = `${urlDetectionBuffer}${cleanChunk}`.slice(-SHELL_URL_PARSE_BUFFER_LIMIT);

                            outputData = outputData.replace(
                                /OPEN_URL:\s*(https?:\/\/[^\s\x1b\x07]+)/g,
                                '[INFO] Opening in browser: $1'
                            );

                            const emitAuthUrl = (detectedUrl, autoOpen = false) => {
                                const normalizedUrl = normalizeDetectedUrl(detectedUrl);
                                if (!normalizedUrl) return;

                                const isNewUrl = !announcedAuthUrls.has(normalizedUrl);
                                if (isNewUrl) {
                                    announcedAuthUrls.add(normalizedUrl);
                                    session.ws.send(JSON.stringify({
                                        type: 'auth_url',
                                        url: normalizedUrl,
                                        autoOpen
                                    }));
                                }

                            };

                            const normalizedDetectedUrls = extractUrlsFromText(urlDetectionBuffer)
                                .map((url) => normalizeDetectedUrl(url))
                                .filter(Boolean);

                            // Prefer the most complete URL if shorter prefix variants are also present.
                            const dedupedDetectedUrls = Array.from(new Set(normalizedDetectedUrls)).filter((url, _, urls) =>
                                !urls.some((otherUrl) => otherUrl !== url && otherUrl.startsWith(url))
                            );

                            dedupedDetectedUrls.forEach((url) => emitAuthUrl(url, false));

                            if (shouldAutoOpenUrlFromOutput(cleanChunk) && dedupedDetectedUrls.length > 0) {
                                const bestUrl = dedupedDetectedUrls.reduce((longest, current) =>
                                    current.length > longest.length ? current : longest
                                );
                                emitAuthUrl(bestUrl, true);
                            }

                            // Send regular output
                            session.ws.send(JSON.stringify({
                                type: 'output',
                                data: outputData
                            }));
                        }
                    });

                    // Handle process exit
                    spawnedPty.onExit((exitCode) => {
                        console.log('🔚 Shell process exited with code:', exitCode.exitCode, 'signal:', exitCode.signal);
                        const session = terminalSessions.complete(spawnedSessionKey, spawnedPty);
                        if (session && session.ws && session.ws.readyState === WebSocket.OPEN) {
                            session.ws.send(JSON.stringify({
                                type: 'output',
                                data: `\r\n\x1b[33mProcess exited with code ${exitCode.exitCode}${exitCode.signal ? ` (${exitCode.signal})` : ''}\x1b[0m\r\n`
                            }));
                        }
                        if (boundTerminal?.key === spawnedSessionKey && boundTerminal.pty === spawnedPty) {
                            boundTerminal = null;
                        }
                        if (shellProcess === spawnedPty) shellProcess = null;
                    });

                } catch (spawnError) {
                    console.error('[ERROR] Error spawning process:', spawnError);
                    ws.send(JSON.stringify({
                        type: 'output',
                        data: `\r\n\x1b[31mError: ${spawnError.message}\x1b[0m\r\n`
                    }));
                }

            } else if (data.type === 'input') {
                // Send input to shell process
                if (boundTerminal) {
                    try {
                        if (!terminalSessions.write(boundTerminal.key, boundTerminal.pty, ws, data.data)) {
                            console.warn('No active shell process to send input to');
                        }
                    } catch (error) {
                        console.error('Error writing to shell:', error);
                    }
                } else {
                    console.warn('No active shell process to send input to');
                }
            } else if (data.type === 'resize') {
                // Handle terminal resize
                if (boundTerminal) {
                    console.log('Terminal resize requested:', data.cols, 'x', data.rows);
                    if (!terminalSessions.resize(boundTerminal.key, boundTerminal.pty, ws, data.cols, data.rows)) {
                        console.warn('No active shell process to resize');
                    }
                }
            }
        } catch (error) {
            console.error('[ERROR] Shell WebSocket error:', error.message);
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                    type: 'output',
                    data: `\r\n\x1b[31mError: ${error.message}\x1b[0m\r\n`
                }));
            }
        }
    });

    ws.on('close', () => {
        console.log('🔌 Shell client disconnected');

        const detached = detachBoundTerminal();
        if (detached) {
            console.log('⏳ PTY session kept alive, will timeout in 30 minutes:', detached.key);
        }
    });

    ws.on('error', (error) => {
        console.error('[ERROR] Shell WebSocket error:', error);
    });
}

const CHAT_ATTACHMENT_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
]);

function sanitizeAttachmentFilename(name, fallback = 'attachment') {
    const baseName = path.basename(String(name || fallback));
    const sanitized = baseName
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
        .replace(/^\.+$/, fallback)
        .slice(0, 180)
        .trim();
    return sanitized || fallback;
}

function normalizeUploadedFilename(name, fallback = 'attachment') {
    const original = String(name || fallback);
    try {
        const decoded = Buffer.from(original, 'latin1').toString('utf8');
        const looksMojibake = /[ÃÂÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùûüýþÿ]/.test(original);
        if (looksMojibake && decoded && !decoded.includes('�')) {
            return decoded;
        }
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:3054", __pilotdeckCaught);
        // Keep the browser-provided name when transcoding is not applicable.
    }
    return original;
}

async function moveUploadedAttachment(file, attachmentDir, index) {
    const originalName = normalizeUploadedFilename(file.originalname, `attachment-${index + 1}`);
    file.originalname = originalName;
    const safeName = sanitizeAttachmentFilename(originalName, `attachment-${index + 1}`);
    const ext = path.extname(safeName);
    const stem = ext ? safeName.slice(0, -ext.length) : safeName;
    let candidate = `${index + 1}-${safeName}`;
    let destination = path.join(attachmentDir, candidate);
    let suffix = 1;
    while (true) {
        try {
            await fsPromises.access(destination);
            candidate = `${index + 1}-${stem}-${suffix}${ext}`;
            destination = path.join(attachmentDir, candidate);
            suffix += 1;
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/index.js:3075", __pilotdeckCaught);
            break;
        }
    }

    await fsPromises.copyFile(file.path, destination);
    await fsPromises.unlink(file.path);
    return {
        name: originalName,
        path: destination,
        size: file.size,
        mimeType: file.mimetype || mime.lookup(originalName) || 'application/octet-stream',
    };
}

// Mixed chat attachment upload endpoint. Images are returned as data URLs for
// multimodal input/previews and are also staged under the project so the agent
// can operate on the same bytes by path; other files are staged by path only.
app.post('/api/projects/:projectName/upload-attachments', authenticateToken, async (req, res) => {
    let multerUpload;
    try {
        const multer = (await import('multer')).default;
        const uploadRoot = path.join(os.tmpdir(), 'pilotdeck-chat-attachments', String(req.user.id));
        const storage = multer.diskStorage({
            destination: async (_req, _file, cb) => {
                try {
                    await fsPromises.mkdir(uploadRoot, { recursive: true });
                    cb(null, uploadRoot);
                } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:3103", error);
                    cb(error);
                }
            },
            filename: (_req, file, cb) => {
                const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
                file.originalname = normalizeUploadedFilename(file.originalname);
                cb(null, `${uniqueSuffix}-${sanitizeAttachmentFilename(file.originalname)}`);
            },
        });

        multerUpload = multer({
            storage,
            limits: {
                fileSize: 20 * 1024 * 1024,
                files: 10,
            },
        }).array('attachments', 10);
    } catch (error) {
        console.error('Error configuring attachment upload:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

    multerUpload(req, res, async (err) => {
        if (err) {
            return res.status(400).json({ error: err.message });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No attachments provided' });
        }

        let attachmentDir = null;
        try {
            const projectRoot = await extractProjectDirectory(req.params.projectName);
            const targetDir = path.join(projectRoot, '.tmp', 'chat-attachments', `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`);
            const validation = validatePathInProject(projectRoot, targetDir);
            if (!validation.valid) {
                throw new Error(validation.error || 'Invalid attachment target');
            }
            attachmentDir = validation.resolved;

            const images = [];
            const files = [];
            await fsPromises.mkdir(attachmentDir, { recursive: true });

            for (const [index, file] of req.files.entries()) {
                if (CHAT_ATTACHMENT_IMAGE_MIMES.has(file.mimetype)) {
                    const buffer = await fsPromises.readFile(file.path);
                    const storedFile = await moveUploadedAttachment(file, attachmentDir, index);
                    images.push({
                        name: storedFile.name,
                        data: `data:${file.mimetype};base64,${buffer.toString('base64')}`,
                        path: storedFile.path,
                        size: storedFile.size,
                        mimeType: storedFile.mimeType,
                    });
                    continue;
                }

                files.push(await moveUploadedAttachment(file, attachmentDir, index));
            }

            if (files.length === 0 && images.length === 0 && attachmentDir) {
                await fsPromises.rm(attachmentDir, { recursive: true, force: true }).catch((__pilotdeckCaught) => { logUiServerCatch("ui/server/index.js:3193", __pilotdeckCaught);  });
            }

            res.json({ images, files });
        } catch (error) {
            console.error('Error processing attachments:', error);
            await Promise.all((req.files || []).map(file => fsPromises.unlink(file.path).catch((__pilotdeckCaught) => { logUiServerCatch("ui/server/index.js:3199", __pilotdeckCaught);  })));
            if (attachmentDir) {
                await fsPromises.rm(attachmentDir, { recursive: true, force: true }).catch((__pilotdeckCaught) => { logUiServerCatch("ui/server/index.js:3201", __pilotdeckCaught);  });
            }
            res.status(500).json({ error: 'Failed to process attachments' });
        }
    });
});

// Image upload endpoint
app.post('/api/projects/:projectName/upload-images', authenticateToken, async (req, res) => {
    try {
        const multer = (await import('multer')).default;
        const path = (await import('path')).default;
        const fs = (await import('fs')).promises;
        const os = (await import('os')).default;

        // Configure multer for image uploads
        const storage = multer.diskStorage({
            destination: async (req, file, cb) => {
                const uploadDir = path.join(os.tmpdir(), 'pilotdeck-image-uploads', String(req.user.id));
                await fs.mkdir(uploadDir, { recursive: true });
                cb(null, uploadDir);
            },
            filename: (req, file, cb) => {
                const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
                const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
                cb(null, uniqueSuffix + '-' + sanitizedName);
            }
        });

        const fileFilter = (req, file, cb) => {
            const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
            if (allowedMimes.includes(file.mimetype)) {
                cb(null, true);
            } else {
                cb(new Error('Invalid file type. Only JPEG, PNG, GIF, WebP, and SVG are allowed.'));
            }
        };

        const upload = multer({
            storage,
            fileFilter,
            limits: {
                fileSize: 5 * 1024 * 1024, // 5MB
                files: 5
            }
        });

        // Handle multipart form data
        upload.array('images', 5)(req, res, async (err) => {
            if (err) {
                return res.status(400).json({ error: err.message });
            }

            if (!req.files || req.files.length === 0) {
                return res.status(400).json({ error: 'No image files provided' });
            }

            try {
                // Process uploaded images
                const processedImages = await Promise.all(
                    req.files.map(async (file) => {
                        // Read file and convert to base64
                        const buffer = await fs.readFile(file.path);
                        const base64 = buffer.toString('base64');
                        const mimeType = file.mimetype;

                        // Clean up temp file immediately
                        await fs.unlink(file.path);

                        return {
                            name: file.originalname,
                            data: `data:${mimeType};base64,${base64}`,
                            size: file.size,
                            mimeType: mimeType
                        };
                    })
                );

                res.json({ images: processedImages });
            } catch (error) {
                console.error('Error processing images:', error);
                // Clean up any remaining files
                await Promise.all(req.files.map(f => fs.unlink(f.path).catch((__pilotdeckCaught) => { logUiServerCatch("ui/server/index.js:3283", __pilotdeckCaught);  })));
                res.status(500).json({ error: 'Failed to process images' });
            }
        });
    } catch (error) {
        console.error('Error in image upload endpoint:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get token usage for a specific session
app.get('/api/projects/:projectName/sessions/:sessionId/token-usage', authenticateToken, async (req, res) => {
    try {
        const { projectName, sessionId } = req.params;
        const { provider = 'pilotdeck' } = req.query;
        const homeDir = os.homedir();

        // PilotDeck sessions use `web:s_<uuid>` keys; Windows-safe sessions
        // may use `web-s_<uuid>` because ':' is illegal in Windows filenames.
        if (provider === 'pilotdeck' || /^web[:_-]s_/.test(sessionId)) {
            return res.json(getSessionTokenBudget(sessionId));
        }

        // Allow only safe characters in sessionId
        const safeSessionId = String(sessionId).replace(/[^a-zA-Z0-9._-]/g, '');
        if (!safeSessionId || safeSessionId !== String(sessionId)) {
            return res.status(400).json({ error: 'Invalid sessionId' });
        }

        // Handle Cursor sessions - they use SQLite and don't have token usage info
        if (provider === 'cursor') {
            return res.json({
                used: 0,
                total: 0,
                breakdown: { input: 0, cacheCreation: 0, cacheRead: 0 },
                unsupported: true,
                message: 'Token usage tracking not available for Cursor sessions'
            });
        }

        // Handle Gemini sessions - they are raw logs in our current setup
        if (provider === 'gemini') {
            return res.json({
                used: 0,
                total: 0,
                breakdown: { input: 0, cacheCreation: 0, cacheRead: 0 },
                unsupported: true,
                message: 'Token usage tracking not available for Gemini sessions'
            });
        }

        // Handle Codex sessions
        if (provider === 'codex') {
            const codexSessionsDir = path.join(homeDir, '.codex', 'sessions');

            // Find the session file by searching for the session ID
            const findSessionFile = async (dir) => {
                try {
                    const entries = await fsPromises.readdir(dir, { withFileTypes: true });
                    for (const entry of entries) {
                        const fullPath = path.join(dir, entry.name);
                        if (entry.isDirectory()) {
                            const found = await findSessionFile(fullPath);
                            if (found) return found;
                        } else if (entry.name.includes(safeSessionId) && entry.name.endsWith('.jsonl')) {
                            return fullPath;
                        }
                    }
                } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:3325", error);
                    // Skip directories we can't read
                }
                return null;
            };

            const sessionFilePath = await findSessionFile(codexSessionsDir);

            if (!sessionFilePath) {
                return res.status(404).json({ error: 'Codex session file not found', sessionId: safeSessionId });
            }

            // Read and parse the Codex JSONL file
            let fileContent;
            try {
                fileContent = await fsPromises.readFile(sessionFilePath, 'utf8');
            } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:3341", error);
                if (error.code === 'ENOENT') {
                    return res.status(404).json({ error: 'Session file not found', path: sessionFilePath });
                }
                throw error;
            }
            const lines = fileContent.trim().split('\n');
            let totalTokens = 0;
            let contextWindow = 200000; // Default for Codex/OpenAI

            // Find the latest token_count event with info (scan from end)
            for (let i = lines.length - 1; i >= 0; i--) {
                try {
                    const entry = JSON.parse(lines[i]);

                    // Codex stores token info in event_msg with type: "token_count"
                    if (entry.type === 'event_msg' && entry.payload?.type === 'token_count' && entry.payload?.info) {
                        const tokenInfo = entry.payload.info;
                        if (tokenInfo.total_token_usage) {
                            totalTokens = tokenInfo.total_token_usage.total_tokens || 0;
                        }
                        if (tokenInfo.model_context_window) {
                            contextWindow = tokenInfo.model_context_window;
                        }
                        break; // Stop after finding the latest token count
                    }
                } catch (parseError) {
      logUiServerCatch("ui.ui/server/index.js:3367", parseError);
                    // Skip lines that can't be parsed
                    continue;
                }
            }

            return res.json({
                used: totalTokens,
                total: contextWindow
            });
        }

        // Extract actual project path
        let projectPath;
        try {
            projectPath = await extractProjectDirectory(projectName);
        } catch (error) {
            console.error('Error extracting project directory:', error);
            return res.status(500).json({ error: 'Failed to determine project path' });
        }


        const encodedPath = projectPath.replace(/[^a-zA-Z0-9-]/g, '-');
        const projectDir = path.join(homeDir, '.pilotdeck', 'projects', encodedPath);

        const jsonlPath = path.join(projectDir, `${safeSessionId}.jsonl`);

        // Constrain to projectDir
        const rel = path.relative(path.resolve(projectDir), path.resolve(jsonlPath));
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
            return res.status(400).json({ error: 'Invalid path' });
        }

        // Read and parse the JSONL file
        let fileContent;
        try {
            fileContent = await fsPromises.readFile(jsonlPath, 'utf8');
        } catch (error) {
      logUiServerCatch("ui.ui/server/index.js:3404", error);
            if (error.code === 'ENOENT') {
                return res.status(404).json({ error: 'Session file not found', path: jsonlPath });
            }
            throw error; // Re-throw other errors to be caught by outer try-catch
        }
        const lines = fileContent.trim().split('\n');

        const parsedContextWindow = parseInt(process.env.CONTEXT_WINDOW, 10);
        const contextWindow = Number.isFinite(parsedContextWindow) ? parsedContextWindow : 160000;
        let inputTokens = 0;
        let cacheCreationTokens = 0;
        let cacheReadTokens = 0;

        // Find the latest assistant message with usage data (scan from end)
        for (let i = lines.length - 1; i >= 0; i--) {
            try {
                const entry = JSON.parse(lines[i]);

                // Only count assistant messages which have usage data
                if (entry.type === 'assistant' && entry.message?.usage) {
                    const usage = entry.message.usage;

                    // Use token counts from latest assistant message only
                    inputTokens = usage.input_tokens || 0;
                    cacheCreationTokens = usage.cache_creation_input_tokens || 0;
                    cacheReadTokens = usage.cache_read_input_tokens || 0;

                    break; // Stop after finding the latest assistant message
                }
            } catch (parseError) {
      logUiServerCatch("ui.ui/server/index.js:3434", parseError);
                // Skip lines that can't be parsed
                continue;
            }
        }

        // Calculate total context usage (excluding output_tokens, as per ccusage)
        const totalUsed = inputTokens + cacheCreationTokens + cacheReadTokens;

        res.json({
            used: totalUsed,
            total: contextWindow,
            breakdown: {
                input: inputTokens,
                cacheCreation: cacheCreationTokens,
                cacheRead: cacheReadTokens
            }
        });
    } catch (error) {
        console.error('Error reading session token usage:', error);
        res.status(500).json({ error: 'Failed to read session token usage' });
    }
});

// API requests must never fall through to the SPA shell. Returning index.html
// with HTTP 200 hides missing/stale backend routes and makes JSON clients show
// an empty result instead of a useful error.
app.use('/api', (req, res) => {
    res.status(404).json({
        error: {
            code: 'API_ROUTE_NOT_FOUND',
            message: `API route not found: ${req.method} ${req.originalUrl}`,
        },
    });
});

// Serve React app for all other routes (excluding static files)
app.get('*', (req, res) => {
    // Skip requests for actual static asset extensions only
    const ext = path.extname(req.path);
    if (ext && /^\.(js|css|map|json|ico|png|jpg|jpeg|gif|svg|webp|woff2?|ttf|eot|mp4|webm)$/.test(ext)) {
        return res.status(404).send('Not found');
    }

    // Only serve index.html for HTML routes, not for static assets
    // Static assets should already be handled by express.static middleware above
    const indexPath = path.join(__dirname, '../dist/index.html');

    // Check if dist/index.html exists (production build available)
    if (fs.existsSync(indexPath)) {
        // Set no-cache headers for HTML to prevent service worker issues
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(indexPath);
    } else {
        // In development, redirect to Vite dev server only if dist doesn't exist
        const redirectHost = getConnectableHost(req.hostname);
        res.redirect(`${req.protocol}://${redirectHost}:${VITE_PORT}`);
    }
});

// Helper function to convert permissions to rwx format
function permToRwx(perm) {
    const r = perm & 4 ? 'r' : '-';
    const w = perm & 2 ? 'w' : '-';
    const x = perm & 1 ? 'x' : '-';
    return r + w + x;
}

async function getFileTree(dirPath, maxDepth = 3, currentDepth = 0, showHidden = true) {
    // Using fsPromises from import
    const items = [];

    try {
        const entries = await fsPromises.readdir(dirPath, { withFileTypes: true });

        for (const entry of entries) {
            // Debug: log all entries including hidden files


            // Skip heavy build directories and VCS directories
            if (entry.name === 'node_modules' ||
                entry.name === 'dist' ||
                entry.name === 'build' ||
                entry.name.startsWith('.pilotdeck') ||
                entry.name === '.tmp' ||
                /^\.pilotdeck_build\.(?:c|m)?js$/i.test(entry.name) ||
                entry.name === '.git' ||
                entry.name === '.svn' ||
                entry.name === '.hg') continue;

            const itemPath = path.join(dirPath, entry.name);
            const item = {
                name: entry.name,
                path: itemPath,
                type: entry.isDirectory() ? 'directory' : 'file'
            };

            // Get file stats for additional metadata
            try {
                const stats = await fsPromises.stat(itemPath);
                item.size = stats.size;
                item.modified = stats.mtime.toISOString();

                // Convert permissions to rwx format
                const mode = stats.mode;
                const ownerPerm = (mode >> 6) & 7;
                const groupPerm = (mode >> 3) & 7;
                const otherPerm = mode & 7;
                item.permissions = ((mode >> 6) & 7).toString() + ((mode >> 3) & 7).toString() + (mode & 7).toString();
                item.permissionsRwx = permToRwx(ownerPerm) + permToRwx(groupPerm) + permToRwx(otherPerm);
            } catch (statError) {
      logUiServerCatch("ui.ui/server/index.js:3546", statError);
                // If stat fails, provide default values
                item.size = 0;
                item.modified = null;
                item.permissions = '000';
                item.permissionsRwx = '---------';
            }

            if (entry.isDirectory() && currentDepth < maxDepth) {
                // Recursively get subdirectories but limit depth
                try {
                    // Check if we can access the directory before trying to read it
                    await fsPromises.access(item.path, fs.constants.R_OK);
                    item.children = await getFileTree(item.path, maxDepth, currentDepth + 1, showHidden);
                } catch (e) {
      logUiServerCatch("ui.ui/server/index.js:3560", e);
                    // Silently skip directories we can't access (permission denied, etc.)
                    item.children = [];
                }
            }

            items.push(item);
        }
    } catch (error) { logUiServerCatch("ui/server/index.js:3601", error);
        // Only log non-permission errors to avoid spam
        if (error.code !== 'EACCES' && error.code !== 'EPERM') {
            console.error('Error reading directory:', error);
        }
    }

    return items.sort((a, b) => {
        if (a.type !== b.type) {
            return a.type === 'directory' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
    });
}

const SERVER_PORT = process.env.SERVER_PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const DISPLAY_HOST = getConnectableHost(HOST);
const VITE_PORT = process.env.VITE_PORT || 5173;

const PORT_FALLBACK_ATTEMPTS = 5;

// Pick a random high port in the 20000–59999 range. Random (rather than the
// preferred port + 1) because adjacent ports are frequently held by the same
// multi-port app that already took the preferred one.
function pickRandomHighPort() {
    return 20000 + Math.floor(Math.random() * 40000);
}

// Listen on `preferredPort`; on EADDRINUSE retry on random high ports up to
// PORT_FALLBACK_ATTEMPTS times. Resolves with the actually-bound port, or null
// if every attempt was in use. Non-EADDRINUSE errors reject — real failures
// (bad host, permissions) must not be silently retried.
function listenWithPortFallback(srv, preferredPort, host) {
    let port = preferredPort;
    let attempt = 0;
    return new Promise((resolve, reject) => {
        const tryListen = () => {
            attempt += 1;
            const onError = (err) => {
                srv.removeListener('listening', onListening);
                if (err && err.code === 'EADDRINUSE') {
                    if (attempt >= PORT_FALLBACK_ATTEMPTS) {
                        resolve(null);
                        return;
                    }
                    const nextPort = pickRandomHighPort();
                    console.log(`${c.warn('[WARN]')} Port ${port} is in use; retrying on random port ${nextPort} (attempt ${attempt}/${PORT_FALLBACK_ATTEMPTS})...`);
                    port = nextPort;
                    setImmediate(tryListen);
                    return;
                }
                reject(err);
            };
            const onListening = () => {
                srv.removeListener('error', onError);
                resolve(srv.address().port);
            };
            srv.once('error', onError);
            srv.once('listening', onListening);
            srv.listen(port, host);
        };
        tryListen();
    });
}

async function ensureLocalUserWhenAuthDisabled() {
    if (!DISABLE_LOCAL_AUTH || userDb.hasUsers()) {
        return;
    }
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
    userDb.createUser('local', passwordHash);
    console.log(`${c.info('[INFO]')} Web UI login is disabled (default). Using built-in user. Set PILOTDECK_DISABLE_LOCAL_AUTH=0 to require username/password.`);
}

// Initialize database and start server
async function startServer() {
    webHttpRequests.trackHandlers();
    let knowledge;
    let knowledgeStarting;
    let pluginsStarting;
    let httpAcquired = false;
    let listenerClosing;
    const closeListeners = () => {
        if (listenerClosing) return listenerClosing;
        listenerClosing = (async () => {
            const closingHttp = new Promise((resolve, reject) => {
                server.close(error => error ? reject(error) : resolve());
            });
            const closingWebSocket = new Promise((resolve, reject) => {
                wss.close(error => error ? reject(error) : resolve());
                for (const client of wss.clients) client.close(1001, 'Server shutting down');
            });
            const results = await Promise.allSettled([closingHttp, closingWebSocket]);
            const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
            if (errors.length === 1) throw errors[0];
            if (errors.length) throw new AggregateError(errors, 'Web listener cleanup failed');
        })();
        return listenerClosing;
    };
    let startupStopped = false;
    const knowledgeAbort = new AbortController();
    const stopDuringStartup = () => {
        startupStopped = true;
        knowledgeAbort.abort();
    };
    let resourceCleanup;
    const cleanupResources = () => {
        if (resourceCleanup) return resourceCleanup;
        resourceCleanup = (async () => {
            knowledgeAbort.abort();
            const failures = [];
            const release = async (operation) => {
                try { await operation(); } catch (error) { failures.push(error); }
            };
            const sendsDrained = webSocketSends.disposeAsync();
            const chatDrained = webChatRequests.disposeAsync();
            const httpDrained = webHttpRequests.disposeAsync();
            const gatewayChatDrained = disposeGatewayChatOperations({
                beforeTransportClose: Promise.allSettled([httpDrained, chatDrained]),
            });
            // Observe rejection immediately while listener close is still pending.
            sendsDrained.catch(() => {});
            gatewayChatDrained.catch(() => {});
            if (httpAcquired) await release(closeListeners);
            await release(() => httpDrained);
            await release(() => chatDrained);
            await release(() => gatewayChatDrained);
            await release(() => sendsDrained);
            await release(() => terminalSessions.disposeAsync());
            await release(() => stopPilotDeckConfigWatcher());
            await release(() => stopAllPlugins());
            await release(() => pluginsStarting);
            await release(() => stopMemoryScheduler());
            await release(() => closeMemoryServices());
            await release(() => projectUpdateScheduler?.dispose());
            for (const watcher of [...projectsWatchers].reverse()) {
                await release(async () => {
                    await watcher.close();
                    projectsWatchers = projectsWatchers.filter(active => active !== watcher);
                });
            }
            await release(async () => {
                const { shutdownGlobalChrome, stopChromeHealthCheck } = await import('./utils/globalChrome.js');
                stopChromeHealthCheck();
                await shutdownGlobalChrome();
            });
            await release(() => knowledge?.stop());
            if (failures.length === 1) throw failures[0];
            if (failures.length) throw new AggregateError(failures, 'Web resource cleanup is unconfirmed');
        })();
        return resourceCleanup;
    };
    process.once('SIGTERM', stopDuringStartup);
    process.once('SIGINT', stopDuringStartup);
    try {
        await startServerAfterStartup({
            startupFn: async () => {
                await runServerStartupBeforeListen({
                    initializeDatabaseFn: initializeDatabase,
                    ensureLocalUserWhenAuthDisabledFn: ensureLocalUserWhenAuthDisabled,
                    configureWebPushFn: configureWebPush
                });
                if (startupStopped) throw knowledgeAbort.signal.reason;
                knowledgeStarting = process.env.PILOTDECK_KM_MANAGED_EXTERNALLY === '1' ? Promise.resolve(undefined) : startLocalKnowledgeRuntime(readModuleConfig()?.modules?.knowledge, {
                    signal: knowledgeAbort.signal,
                    onExit: error => {
                        console.error('[knowledge]', error.message);
                        process.emit('SIGTERM');
                    },
                });
                knowledge = await knowledgeStarting;
                if (startupStopped) throw knowledgeAbort.signal.reason;
            },
            listenFn: async () => {
                // Check if running in production mode (dist folder exists)
                const distIndexPath = path.join(__dirname, '../dist/index.html');
                const isProduction = fs.existsSync(distIndexPath);

                console.log(`${c.info('[INFO]')} Chat execution routed through PilotDeck gateway (src/gateway).`);
                console.log('');

                if (isProduction) {
                    console.log(`${c.info('[INFO]')} Starting in production mode...`);
                } else {
                    console.log(`${c.info('[INFO]')} No production frontend build found; development mode expects Vite at http://${DISPLAY_HOST}:${VITE_PORT}`);
                }

                const boundPort = await listenWithPortFallback(server, Number(SERVER_PORT), HOST);
                httpAcquired = boundPort !== null;
                if (startupStopped) throw knowledgeAbort.signal.reason;
                if (boundPort === null) {
                    console.error(`${c.warn('[ERROR]')} Could not bind a port after ${PORT_FALLBACK_ATTEMPTS} attempts (preferred ${SERVER_PORT}). All tried ports were in use. Set SERVER_PORT to a free port and retry.`);
                    throw new Error('Could not bind PilotDeck web server port');
                }
                // Sync the actually-bound port back to the env so other modules
                // that self-reference SERVER_PORT (e.g. routes/taskmaster.js) hit
                // the right port after a fallback.
                process.env.SERVER_PORT = String(boundPort);
                {
                    const appInstallPath = path.join(__dirname, '..');

                    console.log('');
                    console.log(c.dim('═'.repeat(63)));
                    console.log(`  ${c.bright('PilotDeck Server - Ready')}`);
                    console.log(c.dim('═'.repeat(63)));
                    console.log('');
                    console.log(`${c.info('[INFO]')} Server URL:  ${c.bright('http://' + DISPLAY_HOST + ':' + boundPort)}`);
                    console.log(`${c.info('[INFO]')} Installed at: ${c.dim(appInstallPath)}`);
                    console.log(`${c.tip('[TIP]')}  Run "pilotdeck status" for full configuration details`);
                    console.log('');

                    // Desktop shell loads the UI inside Electron; CLI/dev can opt in to
                    // auto-open. PILOTDECK_DESKTOP=1 is set by apps/desktop server-manager.
                    const skipAutoOpen =
                        process.env.PILOTDECK_DESKTOP === '1'
                        || process.env.PILOTDECK_SKIP_BROWSER_OPEN === '1';
                    if (!skipAutoOpen) {
                        const serverUrl = `http://${DISPLAY_HOST === '0.0.0.0' ? 'localhost' : DISPLAY_HOST}:${boundPort}`;
                        const { command, args } = getOpenUrlSpawnCommand(serverUrl);
                        const opener = spawn(command, args, {
                            stdio: 'ignore',
                            detached: process.platform !== 'win32',
                            windowsHide: process.platform === 'win32',
                        });
                        opener.on('error', () => {});
                        opener.unref();
                    }

                    // Start watching the projects folder for changes
                    await setupProjectsWatcher();
                    if (startupStopped) throw knowledgeAbort.signal.reason;

                    // Start background memory scheduler for auto index/dream.
                    startMemoryScheduler();

                    // Start server-side plugin processes for enabled plugins
                    pluginsStarting = startEnabledPluginServers({ signal: knowledgeAbort.signal }).catch(err => {
                        console.error('[Plugins] Error during startup:', err.message);
                    });

                    // Hot-reload watcher: external edits to ~/.pilotdeck/pilotdeck.yaml
                    // (vim, Cursor, another process) trigger a validate+reload and push
                    // a "config:reloaded" event to every connected WebSocket client.
                    await startPilotDeckConfigWatcher({
                        onEvent: (payload) => {
                            process.emit('pilotdeck:config-broadcast', payload);
                        },
                    });
                    if (startupStopped) throw knowledgeAbort.signal.reason;
                    // Subscribe before publishing readiness so a configuration
                    // edit during the first Gateway launch cannot be missed.
                    runtimeCoordination.publishConfigurationState();
                }
            }
        });

        let shutdownPromise = null;
        const gracefulShutdown = async () => {
            if (shutdownPromise) {
                return shutdownPromise;
            }

            shutdownPromise = (async () => {
                await cleanupResources();
                process.exit(0);
            })();

            return shutdownPromise;
        };
        const requestGracefulShutdown = () => {
            void gracefulShutdown().catch(error => {
                process.exitCode = 1;
                logUiServerCatch('ui.server.http-shutdown', error);
            });
        };
        process.on('SIGTERM', requestGracefulShutdown);
        process.on('SIGINT', requestGracefulShutdown);
        process.removeListener('SIGTERM', stopDuringStartup);
        process.removeListener('SIGINT', stopDuringStartup);
    } catch (error) {
        try {
            await cleanupResources();
        } catch (cleanupError) {
            process.exitCode = 1;
            console.error('[ERROR] Web resource cleanup is unconfirmed after startup failure:', cleanupError);
            console.error('[ERROR] Failed to start server:', error);
            return;
        }
        const cancelled = startupStopped && error === knowledgeAbort.signal.reason;
        if (!cancelled) console.error('[ERROR] Failed to start server:', error);
        process.exit(cancelled ? 0 : 1);
    } finally {
        process.removeListener('SIGTERM', stopDuringStartup);
        process.removeListener('SIGINT', stopDuringStartup);
    }
}

startServer();
