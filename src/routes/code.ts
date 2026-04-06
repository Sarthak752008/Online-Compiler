import express from 'express';
import { body } from 'express-validator';
import {
  getSnippets,
  getSnippet,
  createSnippet,
  updateSnippet,
  deleteSnippet,
  shareSnippet,
  getSharedSnippet
} from '../controllers/codeController';
import { protect } from '../middleware/auth';

const router = express.Router();

// Validation rules
const createSnippetValidation = [
  body('title')
    .isLength({ min: 1, max: 100 })
    .withMessage('Title must be between 1 and 100 characters'),
  body('code')
    .notEmpty()
    .withMessage('Code is required')
    .isLength({ max: 100000 })
    .withMessage('Code cannot exceed 100,000 characters'),
  body('language')
    .isIn(['cpp', 'python', 'javascript', 'java'])
    .withMessage('Invalid language')
];

const updateSnippetValidation = [
  body('title')
    .optional()
    .isLength({ min: 1, max: 100 })
    .withMessage('Title must be between 1 and 100 characters'),
  body('code')
    .optional()
    .isLength({ max: 100000 })
    .withMessage('Code cannot exceed 100,000 characters'),
  body('language')
    .optional()
    .isIn(['cpp', 'python', 'javascript', 'java'])
    .withMessage('Invalid language')
];

// Public route for shared snippets
router.get('/shared/:shareId', getSharedSnippet);

// All routes require authentication
router.use(protect);

// Routes
router.route('/')
  .get(getSnippets)
  .post(createSnippetValidation, createSnippet);

router.route('/:id')
  .get(getSnippet)
  .put(updateSnippetValidation, updateSnippet)
  .delete(deleteSnippet);

router.post('/:id/share', shareSnippet);

export default router;