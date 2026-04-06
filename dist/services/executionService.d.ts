import { Job } from 'bullmq';
export interface ExecutionJob {
    code: string;
    language: string;
    input?: string;
    testCases?: Array<{
        input: string;
        expectedOutput: string;
    }>;
    userId?: string;
    snippetId?: string;
    type: 'single' | 'test-cases';
}
interface ExecutionResult {
    success: boolean;
    output: string;
    error?: string;
    executionTime: number;
    memoryUsage?: number;
    testResults?: Array<{
        input: string;
        expectedOutput: string;
        actualOutput: string;
        passed: boolean;
        executionTime: number;
    }>;
}
export declare const executeCodeJob: (job: Job<ExecutionJob>) => Promise<ExecutionResult>;
export {};
//# sourceMappingURL=executionService.d.ts.map