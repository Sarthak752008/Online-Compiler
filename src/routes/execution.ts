import express from 'express';
import { body } from 'express-validator';
import { executeCode, runTestCases } from '../controllers/executionController';
import { protect } from '../middleware/auth';

const router = express.Router();

// Validation rules
const executeValidation = [
  body('code')
    .notEmpty()
    .withMessage('Code is required')
    .isLength({ max: 100000 })
    .withMessage('Code cannot exceed 100,000 characters'),
  body('language')
    .isIn(['cpp', 'python', 'javascript', 'java'])
    .withMessage('Invalid language'),
  body('input')
    .optional()
    .isLength({ max: 10000 })
    .withMessage('Input cannot exceed 10,000 characters')
];

const testCasesValidation = [
  body('code')
    .notEmpty()
    .withMessage('Code is required'),
  body('language')
    .isIn(['cpp', 'python', 'javascript', 'java'])
    .withMessage('Invalid language'),
  body('testCases')
    .isArray({ min: 1 })
    .withMessage('At least one test case is required'),
  body('testCases.*.input')
    .optional()
    .isLength({ max: 10000 })
    .withMessage('Test case input cannot exceed 10,000 characters'),
  body('testCases.*.expectedOutput')
    .isLength({ max: 10000 })
    .withMessage('Expected output cannot exceed 10,000 characters')
];

// Routes
router.post('/run', protect, executeValidation, executeCode);
router.post('/test', protect, testCasesValidation, runTestCases);

// Public execution (for shared snippets)
router.post('/run-public', executeValidation, executeCode);

export default router;