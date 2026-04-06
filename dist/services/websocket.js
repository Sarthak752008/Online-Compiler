"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeWebSocket = void 0;
const ws_1 = __importDefault(require("ws"));
const executionService_1 = require("./executionService");
const logger_1 = require("../utils/logger");
const clients = new Map();
const initializeWebSocket = (server) => {
    const wss = new ws_1.default.Server({
        server,
        path: '/ws',
        perMessageDeflate: false
    });
    wss.on('connection', (ws, request) => {
        const clientId = generateClientId();
        clients.set(clientId, ws);
        ws.isAlive = true;
        ws.userId = extractUserId(request);
        logger_1.logger.info(`WebSocket client connected: ${clientId}, user: ${ws.userId || 'anonymous'}`);
        // Send welcome message
        ws.send(JSON.stringify({
            type: 'connected',
            message: 'Connected to CodeCraft execution server',
            clientId
        }));
        // Handle incoming messages
        ws.on('message', async (data) => {
            try {
                const message = JSON.parse(data.toString());
                switch (message.type) {
                    case 'run':
                        await handleRunCode(ws, message);
                        break;
                    case 'input':
                        await handleUserInput(ws, message);
                        break;
                    case 'stop':
                        await handleStopExecution(ws, message);
                        break;
                    default:
                        ws.send(JSON.stringify({
                            type: 'error',
                            error: 'Unknown message type'
                        }));
                }
            }
            catch (error) {
                logger_1.logger.error('WebSocket message error:', error);
                ws.send(JSON.stringify({
                    type: 'error',
                    error: 'Invalid message format'
                }));
            }
        });
        // Handle client disconnect
        ws.on('close', () => {
            logger_1.logger.info(`WebSocket client disconnected: ${clientId}`);
            clients.delete(clientId);
            cleanupClientJobs(ws);
        });
        // Handle errors
        ws.on('error', (error) => {
            logger_1.logger.error(`WebSocket error for client ${clientId}:`, error);
            clients.delete(clientId);
            cleanupClientJobs(ws);
        });
        // Heartbeat
        ws.on('pong', () => {
            ws.isAlive = true;
        });
    });
    // Heartbeat check
    const heartbeat = setInterval(() => {
        wss.clients.forEach((ws) => {
            if (!ws.isAlive) {
                logger_1.logger.warn('Terminating dead WebSocket connection');
                return ws.terminate();
            }
            ws.isAlive = false;
            ws.ping();
        });
    }, 30000);
    wss.on('close', () => {
        clearInterval(heartbeat);
    });
    logger_1.logger.info('✅ WebSocket server initialized');
};
exports.initializeWebSocket = initializeWebSocket;
// Handle code execution request
const handleRunCode = async (ws, message) => {
    try {
        const { code, language, input = '' } = message;
        if (!code || !language) {
            ws.send(JSON.stringify({
                type: 'error',
                error: 'Code and language are required'
            }));
            return;
        }
        const jobId = 'ws-' + Date.now();
        ws.send(JSON.stringify({
            type: 'job_queued',
            jobId,
            message: 'Execution started'
        }));
        // Execute directly for fast execution
        const result = await (0, executionService_1.executeCodeJob)({
            id: jobId,
            data: {
                code,
                language,
                input,
                userId: ws.userId,
                type: 'single'
            },
            remove: async () => { },
            getState: async () => 'completed',
            progress: () => 100,
            waitUntilFinished: async () => result
        });
        ws.send(JSON.stringify({
            type: 'execution_result',
            jobId,
            ...result
        }));
    }
    catch (error) {
        logger_1.logger.error('Run code error:', error);
        ws.send(JSON.stringify({
            type: 'error',
            error: error.message
        }));
    }
};
// Handle user input for interactive programs
const handleUserInput = async (ws, message) => {
    // This would be used for interactive programs
    // For now, just acknowledge
    ws.send(JSON.stringify({
        type: 'input_acknowledged',
        input: message.input
    }));
};
// Handle execution stop request
const handleStopExecution = async (ws, message) => {
    try {
        // In fast mode, execution is synchronous, so nothing to stop
        ws.send(JSON.stringify({
            type: 'execution_stopped',
            jobId: ws.currentJob || 'unknown',
            message: 'Execution completed (synchronous mode)'
        }));
        ws.currentJob = undefined;
    }
    catch (error) {
        logger_1.logger.error('Stop execution error:', error);
        ws.send(JSON.stringify({
            type: 'error',
            error: error.message
        }));
    }
};
// Utility functions
const generateClientId = () => {
    return Math.random().toString(36).substring(2, 15);
};
const extractUserId = (request) => {
    // Extract user ID from query parameters or headers
    const url = new URL(request.url || '', 'http://localhost');
    return url.searchParams.get('userId') || undefined;
};
const cleanupClientJobs = (ws) => {
    // In fast mode, no jobs to clean up
    if (ws.currentJob) {
        logger_1.logger.info(`Cleaning up job ${ws.currentJob} (synchronous mode)`);
    }
};
//# sourceMappingURL=websocket.js.map