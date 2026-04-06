"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeCodeJob = void 0;
const child_process_1 = require("child_process");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const uuid_1 = require("uuid");
const CodeSnippet_1 = __importDefault(require("../models/CodeSnippet"));
const logger_1 = require("../utils/logger");
// Temporary directory for code execution
const TEMP_DIR = path_1.default.join(__dirname, '../../temp');
if (!fs_1.default.existsSync(TEMP_DIR)) {
    fs_1.default.mkdirSync(TEMP_DIR, { recursive: true });
}
// Execute code job
const executeCodeJob = async (job) => {
    const { code, language, input = '', testCases, userId, snippetId, type } = job.data;
    const startTime = Date.now();
    try {
        logger_1.logger.info(`Executing ${language} code for user ${userId || 'anonymous'}`);
        if (type === 'test-cases' && testCases) {
            return await executeTestCases(code, language, testCases, userId, snippetId);
        }
        else {
            return await executeSingle(code, language, input, userId, snippetId);
        }
    }
    catch (error) {
        logger_1.logger.error('Execution error:', error);
        return {
            success: false,
            output: '',
            error: error.message,
            executionTime: Date.now() - startTime
        };
    }
};
exports.executeCodeJob = executeCodeJob;
// Execute single code snippet
const executeSingle = async (code, language, input, userId, snippetId) => {
    const executionId = (0, uuid_1.v4)();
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
    }
    finally {
        // Clean up temp files
        cleanupTempFiles(executionId);
    }
};
// Execute test cases
const executeTestCases = async (code, language, testCases, userId, snippetId) => {
    const startTime = Date.now();
    const testResults = [];
    for (const testCase of testCases) {
        const executionId = (0, uuid_1.v4)();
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
        }
        catch (error) {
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
const runCode = async (code, language, input, executionId) => {
    return new Promise((resolve, reject) => {
        const timeout = process.env.EXECUTION_TIMEOUT ? parseInt(process.env.EXECUTION_TIMEOUT) : 30000;
        let filePath;
        let command;
        let args = [];
        let workingDirectory = TEMP_DIR;
        // Create temp file
        switch (language) {
            case 'cpp':
                filePath = path_1.default.join(TEMP_DIR, `${executionId}.cpp`);
                const exePath = path_1.default.join(TEMP_DIR, `${executionId}.exe`);
                fs_1.default.writeFileSync(filePath, code);
                command = 'g++';
                args = [filePath, '-o', exePath];
                break;
            case 'python':
                filePath = path_1.default.join(TEMP_DIR, `${executionId}.py`);
                fs_1.default.writeFileSync(filePath, code);
                command = 'python';
                args = [filePath];
                break;
            case 'javascript':
                filePath = path_1.default.join(TEMP_DIR, `${executionId}.js`);
                fs_1.default.writeFileSync(filePath, code);
                command = 'node';
                args = [filePath];
                break;
            case 'java':
                workingDirectory = path_1.default.join(TEMP_DIR, executionId);
                if (!fs_1.default.existsSync(workingDirectory)) {
                    fs_1.default.mkdirSync(workingDirectory, { recursive: true });
                }
                filePath = path_1.default.join(workingDirectory, 'Main.java');
                fs_1.default.writeFileSync(filePath, code);
                command = 'javac';
                args = ['Main.java'];
                break;
            default:
                reject(new Error(`Unsupported language: ${language}`));
                return;
        }
        // Compile if needed
        if (language === 'cpp' || language === 'java') {
            const compileProcess = (0, child_process_1.spawn)(command, args, {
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
        }
        else {
            // Direct execution
            runCompiledCode(language, executionId, input, timeout, workingDirectory)
                .then(resolve)
                .catch(reject);
        }
    });
};
// Run compiled/interpreted code
const runCompiledCode = async (language, executionId, input, timeout, workingDirectory) => {
    return new Promise((resolve, reject) => {
        let command;
        let args = [];
        switch (language) {
            case 'cpp':
                command = path_1.default.join(TEMP_DIR, `${executionId}.exe`);
                break;
            case 'python':
                command = 'python';
                args = [path_1.default.join(TEMP_DIR, `${executionId}.py`)];
                break;
            case 'javascript':
                command = 'node';
                args = [path_1.default.join(TEMP_DIR, `${executionId}.js`)];
                break;
            case 'java':
                command = 'java';
                args = ['-cp', workingDirectory, 'Main'];
                break;
            default:
                reject(new Error(`Unsupported language: ${language}`));
                return;
        }
        const runProcess = (0, child_process_1.spawn)(command, args, {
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
const updateSnippetStats = async (snippetId, success, executionTime) => {
    try {
        const snippet = await CodeSnippet_1.default.findById(snippetId);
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
    }
    catch (error) {
        logger_1.logger.error('Failed to update snippet stats:', error);
    }
};
// Clean up temporary files
const cleanupTempFiles = (executionId) => {
    try {
        const executionDir = path_1.default.join(TEMP_DIR, executionId);
        if (fs_1.default.existsSync(executionDir)) {
            fs_1.default.rmSync(executionDir, { recursive: true, force: true });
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
            const filePath = path_1.default.join(TEMP_DIR, file);
            if (fs_1.default.existsSync(filePath)) {
                fs_1.default.unlinkSync(filePath);
            }
        });
    }
    catch (error) {
        logger_1.logger.error('Cleanup error:', error);
    }
};
//# sourceMappingURL=executionService.js.map