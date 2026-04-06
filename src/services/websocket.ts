import WebSocket from 'ws';
import { IncomingMessage } from 'http';
import { executeCodeJob } from './executionService';
import { logger } from '../utils/logger';

interface WSClient extends WebSocket {
  userId?: string;
  currentJob?: string;
  isAlive?: boolean;
}

interface ExecutionMessage {
  type: 'run' | 'input' | 'stop';
  code?: string;
  language?: string;
  input?: string;
  jobId?: string;
}

const clients = new Map<string, WSClient>();

export const initializeWebSocket = (server: any): void => {
  const wss = new WebSocket.Server({
    server,
    path: '/ws',
    perMessageDeflate: false
  });

  wss.on('connection', (ws: WSClient, request: IncomingMessage) => {
    const clientId = generateClientId();
    clients.set(clientId, ws);

    ws.isAlive = true;
    ws.userId = extractUserId(request);

    logger.info(`WebSocket client connected: ${clientId}, user: ${ws.userId || 'anonymous'}`);

    // Send welcome message
    ws.send(JSON.stringify({
      type: 'connected',
      message: 'Connected to CodeCraft execution server',
      clientId
    }));

    // Handle incoming messages
    ws.on('message', async (data: Buffer) => {
      try {
        const message: ExecutionMessage = JSON.parse(data.toString());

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
      } catch (error) {
        logger.error('WebSocket message error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          error: 'Invalid message format'
        }));
      }
    });

    // Handle client disconnect
    ws.on('close', () => {
      logger.info(`WebSocket client disconnected: ${clientId}`);
      clients.delete(clientId);
      cleanupClientJobs(ws);
    });

    // Handle errors
    ws.on('error', (error) => {
      logger.error(`WebSocket error for client ${clientId}:`, error);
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
    wss.clients.forEach((ws: WSClient) => {
      if (!ws.isAlive) {
        logger.warn('Terminating dead WebSocket connection');
        return ws.terminate();
      }

      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  logger.info('✅ WebSocket server initialized');
};

// Handle code execution request
const handleRunCode = async (ws: WSClient, message: ExecutionMessage): Promise<void> => {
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
    const result = await executeCodeJob({
      id: jobId,
      data: {
        code,
        language,
        input,
        userId: ws.userId,
        type: 'single'
      },
      remove: async () => {},
      getState: async () => 'completed',
      progress: () => 100,
      waitUntilFinished: async () => result
    } as any);

    ws.send(JSON.stringify({
      type: 'execution_result',
      jobId,
      ...result
    }));

  } catch (error) {
    logger.error('Run code error:', error);
    ws.send(JSON.stringify({
      type: 'error',
      error: (error as Error).message
    }));
  }
};

// Handle user input for interactive programs
const handleUserInput = async (ws: WSClient, message: ExecutionMessage): Promise<void> => {
  // This would be used for interactive programs
  // For now, just acknowledge
  ws.send(JSON.stringify({
    type: 'input_acknowledged',
    input: message.input
  }));
};

// Handle execution stop request
const handleStopExecution = async (ws: WSClient, message: ExecutionMessage): Promise<void> => {
  try {
    // In fast mode, execution is synchronous, so nothing to stop
    ws.send(JSON.stringify({
      type: 'execution_stopped',
      jobId: ws.currentJob || 'unknown',
      message: 'Execution completed (synchronous mode)'
    }));
    ws.currentJob = undefined;
  } catch (error) {
    logger.error('Stop execution error:', error);
    ws.send(JSON.stringify({
      type: 'error',
      error: (error as Error).message
    }));
  }
};

// Utility functions
const generateClientId = (): string => {
  return Math.random().toString(36).substring(2, 15);
};

const extractUserId = (request: IncomingMessage): string | undefined => {
  // Extract user ID from query parameters or headers
  const url = new URL(request.url || '', 'http://localhost');
  return url.searchParams.get('userId') || undefined;
};

const cleanupClientJobs = (ws: WSClient): void => {
  // In fast mode, no jobs to clean up
  if (ws.currentJob) {
    logger.info(`Cleaning up job ${ws.currentJob} (synchronous mode)`);
  }
};