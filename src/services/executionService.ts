import { Job } from 'bullmq';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import CodeSnippet from '../models/CodeSnippet';
import { logger } from '../utils/logger';

export interface ExecutionJob {
  code: string;
  language: string;
  input?: string;
  testCases?: Array<{ input: string; expectedOutput: string }>;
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

// Temporary directory for code execution
const TEMP_DIR = path.join(__dirname, '../../temp');

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

// Execute code job
export const executeCodeJob = async (job: Job<ExecutionJob>): Promise<ExecutionResult> => {
  const { code, language, input = '', testCases, userId, snippetId, type } = job.data;
  const startTime = Date.now();

  try {
    logger.info(`Executing ${language} code for user ${userId || 'anonymous'}`);

    if (type === 'test-cases' && testCases) {
      return await executeTestCases(code, language, testCases, userId, snippetId);
    } else {
      return await executeSingle(code, language, input, userId, snippetId);
    }
  } catch (error) {
    logger.error('Execution error:', error);
    return {
      success: false,
      output: '',
      error: (error as Error).message,
      executionTime: Date.now() - startTime
    };
  }
};

// Execute single code snippet
const executeSingle = async (
  code: string,
  language: string,
  input: string,
  userId?: string,
  snippetId?: string
): Promise<ExecutionResult> => {
  const executionId = uuidv4();
  const startTime = Date.now();

  try {
    const result = await runCode(code, language, input, executionId);

    // Update execution stats if snippet exists
    if (snippetId && userId) {
      await updateSnippetStats(snippetId, result.success, Date.now() - startTime);
    }

    return {
      ...result,
      executionTime: Date.now() - startTime
    };
  } finally {
    // Clean up temp files
    cleanupTempFiles(executionId);
  }
};

// Execute test cases
const executeTestCases = async (
  code: string,
  language: string,
  testCases: Array<{ input: string; expectedOutput: string }>,
  userId?: string,
  snippetId?: string
): Promise<ExecutionResult> => {
  const startTime = Date.now();
  const testResults = [];

  for (const testCase of testCases) {
    const executionId = uuidv4();
    try {
      const result = await runCode(code, language, testCase.input, executionId);
      const passed = result.output.trim() === testCase.expectedOutput.trim();

      testResults.push({
        input: testCase.input,
        expectedOutput: testCase.expectedOutput,
        actualOutput: result.output,
        passed,
        executionTime: Date.now() - startTime
      });

      // Clean up
      cleanupTempFiles(executionId);
    } catch (error) {
      testResults.push({
        input: testCase.input,
        expectedOutput: testCase.expectedOutput,
        actualOutput: '',
        passed: false,
        executionTime: Date.now() - startTime
      });
    }
  }

  const passedTests = testResults.filter(t => t.passed).length;
  const success = passedTests === testCases.length;

  // Update execution stats
  if (snippetId && userId) {
    await updateSnippetStats(snippetId, success, Date.now() - startTime);
  }

  return {
    success,
    output: `Tests passed: ${passedTests}/${testCases.length}`,
    executionTime: Date.now() - startTime,
    testResults
  };
};

// Run code using system commands
const runCode = async (code: string, language: string, input: string, executionId: string): Promise<{ success: boolean; output: string; error?: string }> => {
  return new Promise((resolve, reject) => {
    const timeout = process.env.EXECUTION_TIMEOUT ? parseInt(process.env.EXECUTION_TIMEOUT) : 30000;

    let filePath: string;
    let command: string;
    let args: string[] = [];
    let workingDirectory = TEMP_DIR;

    // Create temp file
    switch (language) {
      case 'cpp':
        filePath = path.join(TEMP_DIR, `${executionId}.cpp`);
        const exePath = path.join(TEMP_DIR, `${executionId}.exe`);
        fs.writeFileSync(filePath, code);
        command = 'g++';
        args = [filePath, '-o', exePath];
        break;

      case 'python':
        filePath = path.join(TEMP_DIR, `${executionId}.py`);
        fs.writeFileSync(filePath, code);
        command = 'python';
        args = [filePath];
        break;

      case 'javascript':
        filePath = path.join(TEMP_DIR, `${executionId}.js`);
        fs.writeFileSync(filePath, code);
        command = 'node';
        args = [filePath];
        break;

      case 'java':
        workingDirectory = path.join(TEMP_DIR, executionId);
        if (!fs.existsSync(workingDirectory)) {
          fs.mkdirSync(workingDirectory, { recursive: true });
        }

        filePath = path.join(workingDirectory, 'Main.java');
        fs.writeFileSync(filePath, code);
        command = 'javac';
        args = ['Main.java'];
        break;

      default:
        reject(new Error(`Unsupported language: ${language}`));
        return;
    }

    // Compile if needed
    if (language === 'cpp' || language === 'java') {
      const compileProcess = spawn(command, args, {
        cwd: workingDirectory,
        timeout
      });

      let compileError = '';

      compileProcess.stderr.on('data', (data) => {
        compileError += data.toString();
      });

      compileProcess.on('close', (code) => {
        if (code !== 0) {
          resolve({
            success: false,
            output: '',
            error: `Compilation Error:\n${compileError}`
          });
          return;
        }

        // Compilation successful, now run
        runCompiledCode(language, executionId, input, timeout, workingDirectory)
          .then(resolve)
          .catch(reject);
      });

      compileProcess.on('error', (error) => {
        reject(new Error(`Compilation failed: ${error.message}`));
      });
    } else {
      // Direct execution
      runCompiledCode(language, executionId, input, timeout, workingDirectory)
        .then(resolve)
        .catch(reject);
    }
  });
};

// Run compiled/interpreted code
const runCompiledCode = async (language: string, executionId: string, input: string, timeout: number, workingDirectory: string): Promise<{ success: boolean; output: string; error?: string }> => {
  return new Promise((resolve, reject) => {
    let command: string;
    let args: string[] = [];

    switch (language) {
      case 'cpp':
        command = path.join(TEMP_DIR, `${executionId}.exe`);
        break;
      case 'python':
        command = 'python';
        args = [path.join(TEMP_DIR, `${executionId}.py`)];
        break;
      case 'javascript':
        command = 'node';
        args = [path.join(TEMP_DIR, `${executionId}.js`)];
        break;
      case 'java':
        command = 'java';
        args = ['-cp', workingDirectory, 'Main'];
        break;
      default:
        reject(new Error(`Unsupported language: ${language}`));
        return;
    }

    const runProcess = spawn(command, args, {
      cwd: workingDirectory,
      timeout
    });

    let output = '';
    let errorOutput = '';

    // Write input if provided
    if (input) {
      runProcess.stdin.write(input);
      runProcess.stdin.end();
    }

    runProcess.stdout.on('data', (data) => {
      output += data.toString();
    });

    runProcess.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    runProcess.on('close', (code) => {
      const success = code === 0;
      resolve({
        success,
        output,
        error: errorOutput || undefined
      });
    });

    runProcess.on('error', (error) => {
      reject(new Error(`Execution failed: ${error.message}`));
    });
  });
};

// Update snippet execution statistics
const updateSnippetStats = async (snippetId: string, success: boolean, executionTime: number): Promise<void> => {
  try {
    const snippet = await CodeSnippet.findById(snippetId);
    if (snippet && snippet.executionStats) {
      const stats = snippet.executionStats;
      stats.lastExecuted = new Date();
      stats.executionCount += 1;
      stats.averageTime = ((stats.averageTime * (stats.executionCount - 1)) + executionTime) / stats.executionCount;
      stats.successRate = success ?
        ((stats.successRate * (stats.executionCount - 1)) + 100) / stats.executionCount :
        (stats.successRate * (stats.executionCount - 1)) / stats.executionCount;

      await snippet.save();
    }
  } catch (error) {
    logger.error('Failed to update snippet stats:', error);
  }
};

// Clean up temporary files
const cleanupTempFiles = (executionId: string): void => {
  try {
    const executionDir = path.join(TEMP_DIR, executionId);

    if (fs.existsSync(executionDir)) {
      fs.rmSync(executionDir, { recursive: true, force: true });
    }

    const files = [
      `${executionId}.cpp`,
      `${executionId}.exe`,
      `${executionId}.py`,
      `${executionId}.js`,
      `Main_${executionId}.java`,
      `Main_${executionId}.class`
    ];

    files.forEach(file => {
      const filePath = path.join(TEMP_DIR, file);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    });
  } catch (error) {
    logger.error('Cleanup error:', error);
  }
};