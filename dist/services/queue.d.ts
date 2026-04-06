import { Queue, Worker } from 'bullmq';
export declare const executionQueue: Queue<any>;
export declare const executionWorker: Worker<import("./executionService").ExecutionJob>;
export declare const initializeQueue: () => Promise<void>;
//# sourceMappingURL=queue.d.ts.map