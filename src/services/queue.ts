import { Queue, Worker, QueueScheduler, Job } from 'bullmq';
import Redis from 'ioredis';
import { executeCodeJob } from './executionService';
import { logger } from '../utils/logger';

// Redis connection
const redisConnection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
  enableReadyCheck: false
});

// Execution queue
export const executionQueue = new Queue('code-execution', {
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
export const executionWorker = new Worker('code-execution', executeCodeJob, {
  connection: redisConnection,
  concurrency: 2, // Process 2 jobs simultaneously
  limiter: {
    max: 10, // Max 10 jobs per duration
    duration: 1000 // Per 1 second
  }
});

// Worker event handlers
executionWorker.on('completed', (job: Job) => {
  logger.info(`Job ${job.id} completed successfully`);
});

executionWorker.on('failed', (job: Job | undefined, err: Error) => {
  logger.error(`Job ${job?.id} failed:`, err);
});

executionWorker.on('stalled', (jobId: string) => {
  logger.warn(`Job ${jobId} stalled`);
});

// Initialize queue system
export const initializeQueue = async (): Promise<void> => {
  try {
    // Clean up old jobs on startup
    await executionQueue.clean(0, 100, 'completed');
    await executionQueue.clean(0, 50, 'failed');

    logger.info('✅ Queue system initialized successfully');
  } catch (error) {
    logger.error('Queue initialization failed:', error);
    throw error;
  }
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Shutting down queue system...');
  await executionWorker.close();
  await executionQueue.close();
  await redisConnection.quit();
});

process.on('SIGINT', async () => {
  logger.info('Shutting down queue system...');
  await executionWorker.close();
  await executionQueue.close();
  await redisConnection.quit();
});