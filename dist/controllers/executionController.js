"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getExecutionStatus = exports.runTestCases = exports.executeCode = void 0;
const express_validator_1 = require("express-validator");
const executionService_1 = require("../services/executionService");
const logger_1 = require("../utils/logger");
// @desc    Execute code
// @route   POST /api/execute/run
// @access  Private
const executeCode = async (req, res, next) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                errors: errors.array()
            });
            return;
        }
        const { code, language, input = '', snippetId } = req.body;
        const userId = req.user?.id;
        // Execute directly without queue for fast execution
        const startTime = Date.now();
        const result = await (0, executionService_1.executeCodeJob)({
            id: 'direct-' + Date.now(),
            data: {
                code,
                language,
                input,
                userId,
                snippetId,
                type: 'single'
            },
            remove: async () => { },
            getState: async () => 'completed',
            progress: () => 100,
            waitUntilFinished: async () => result
        });
        res.json({
            success: true,
            jobId: 'direct-execution',
            result: {
                ...result,
                executionTime: Date.now() - startTime
            }
        });
    }
    catch (error) {
        logger_1.logger.error('Execute code error:', error);
        next(error);
    }
};
exports.executeCode = executeCode;
// @desc    Run test cases
// @route   POST /api/execute/test
// @access  Private
const runTestCases = async (req, res, next) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                errors: errors.array()
            });
            return;
        }
        const { code, language, testCases, snippetId } = req.body;
        const userId = req.user.id;
        // Execute directly without queue for fast execution
        const startTime = Date.now();
        const result = await (0, executionService_1.executeCodeJob)({
            id: 'direct-test-' + Date.now(),
            data: {
                code,
                language,
                testCases,
                userId,
                snippetId,
                type: 'test-cases'
            },
            remove: async () => { },
            getState: async () => 'completed',
            progress: () => 100,
            waitUntilFinished: async () => result
        });
        res.json({
            success: true,
            jobId: 'direct-test-execution',
            result: {
                ...result,
                executionTime: Date.now() - startTime
            }
        });
    }
    catch (error) {
        logger_1.logger.error('Run test cases error:', error);
        next(error);
    }
};
exports.runTestCases = runTestCases;
// @desc    Get execution status
// @route   GET /api/execute/status/:jobId
// @access  Private
const getExecutionStatus = async (req, res, next) => {
    try {
        // In fast mode, return mock completed status
        res.json({
            success: true,
            jobId: req.params.jobId,
            state: 'completed',
            progress: 100,
            result: {
                success: true,
                output: 'Demo execution completed',
                executionTime: 50
            }
        });
    }
    catch (error) {
        logger_1.logger.error('Get execution status error:', error);
        next(error);
    }
};
exports.getExecutionStatus = getExecutionStatus;
//# sourceMappingURL=executionController.js.map