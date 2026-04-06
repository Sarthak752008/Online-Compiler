"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeQueue = exports.executionWorker = exports.executionQueue = void 0;
const bullmq_1 = require("bullmq");
const ioredis_1 = __importDefault(require("ioredis"));
const executionService_1 = require("./executionService");
const logger_1 = require("../utils/logger");
// Redis connection
const redisConnection = new ioredis_1.default(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
    enableReadyCheck: false
});
// Execution queue
exports.executionQueue = new bullmq_1.Queue('code-execution', {
    connection: redisConnection,
    defaultJobOptions: {
        removeOnComplete: 50,
        removeOnFail: 100,
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 2000
        }
    }
});
// Queue scheduler for delayed jobs
// export const queueScheduler = new QueueScheduler('code-execution', {
//   connection: redisConnection
// });
// Worker to process jobs
exports.executionWorker = new bullmq_1.Worker('code-execution', executionService_1.executeCodeJob, {
    connection: redisConnection,
    concurrency: 2, // Process 2 jobs simultaneously
    limiter: {
        max: 10, // Max 10 jobs per duration
        duration: 1000 // Per 1 second
    }
});
// Worker event handlers
exports.executionWorker.on('completed', (job) => {
    logger_1.logger.info(`Job ${job.id} completed successfully`);
});
exports.executionWorker.on('failed', (job, err) => {
    logger_1.logger.error(`Job ${job?.id} failed:`, err);
});
exports.executionWorker.on('stalled', (jobId) => {
    logger_1.logger.warn(`Job ${jobId} stalled`);
});
// Initialize queue system
const initializeQueue = async () => {
    try {
        // Clean up old jobs on startup
        await exports.executionQueue.clean(0, 100, 'completed');
        await exports.executionQueue.clean(0, 50, 'failed');
        logger_1.logger.info('✅ Queue system initialized successfully');
    }
    catch (error) {
        logger_1.logger.error('Queue initialization failed:', error);
        throw error;
    }
};
exports.initializeQueue = initializeQueue;
// Graceful shutdown
process.on('SIGTERM', async () => {
    logger_1.logger.info('Shutting down queue system...');
    await exports.executionWorker.close();
    await exports.executionQueue.close();
    await redisConnection.quit();
});
process.on('SIGINT', async () => {
    logger_1.logger.info('Shutting down queue system...');
    await exports.executionWorker.close();
    await exports.executionQueue.close();
    await redisConnection.quit();
});
//# sourceMappingURL=queue.js.map