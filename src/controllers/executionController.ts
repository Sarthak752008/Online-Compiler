import { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import { executeCodeJob } from '../services/executionService';
import { logger } from '../utils/logger';

// @desc    Execute code
// @route   POST /api/execute/run
// @access  Private
export const executeCode = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        errors: errors.array()
      });
      return;
    }

    const { code, language, input = '', snippetId } = req.body;
    const userId = (req as any).user?.id;

    // Execute directly without queue for fast execution
    const startTime = Date.now();
    const result = await executeCodeJob({
      id: 'direct-' + Date.now(),
      data: {
        code,
        language,
        input,
        userId,
        snippetId,
        type: 'single'
      },
      remove: async () => {},
      getState: async () => 'completed',
      progress: () => 100,
      waitUntilFinished: async () => result
    } as any);

    res.json({
      success: true,
      jobId: 'direct-execution',
      result: {
        ...result,
        executionTime: Date.now() - startTime
      }
    });

  } catch (error) {
    logger.error('Execute code error:', error);
    next(error);
  }
};

// @desc    Run test cases
// @route   POST /api/execute/test
// @access  Private
export const runTestCases = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        errors: errors.array()
      });
      return;
    }

    const { code, language, testCases, snippetId } = req.body;
    const userId = (req as any).user.id;

    // Execute directly without queue for fast execution
    const startTime = Date.now();
    const result = await executeCodeJob({
      id: 'direct-test-' + Date.now(),
      data: {
        code,
        language,
        testCases,
        userId,
        snippetId,
        type: 'test-cases'
      },
      remove: async () => {},
      getState: async () => 'completed',
      progress: () => 100,
      waitUntilFinished: async () => result
    } as any);

    res.json({
      success: true,
      jobId: 'direct-test-execution',
      result: {
        ...result,
        executionTime: Date.now() - startTime
      }
    });

  } catch (error) {
    logger.error('Run test cases error:', error);
    next(error);
  }
};

// @desc    Get execution status
// @route   GET /api/execute/status/:jobId
// @access  Private
export const getExecutionStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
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
  } catch (error) {
    logger.error('Get execution status error:', error);
    next(error);
  }
};