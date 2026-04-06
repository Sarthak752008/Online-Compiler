declare module 'bullmq' {
  export interface Job<T = any> {
    id: string;
    data: T;
    remove(): Promise<void>;
    getState(): Promise<string>;
    progress(): number;
    returnvalue?: any;
    failedReason?: string;
    waitUntilFinished(events: any): Promise<any>;
  }
  export class Queue<T = any> {
    constructor(name: string, options?: any);
    add(name: string, data: T, options?: any): Promise<Job<T>>;
    clean(grace: number, limit: number, state?: string): Promise<string[]>;
    close(): Promise<void>;
    getJob(jobId: string): Promise<Job<T> | undefined>;
    events: any;
  }
  export class Worker<T = any> {
    constructor(name: string, processor: (job: Job<T>) => Promise<any>, options?: any);
    on(event: string, handler: (...args: any[]) => void): void;
    close(): Promise<void>;
  }
  export class QueueScheduler {
    constructor(name: string, options?: any);
  }
}