import { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';
import CodeSnippet from '../models/CodeSnippet';
import { logger } from '../utils/logger';
import { isDatabaseConnected } from '../config/database';

// @desc    Get all user's code snippets
// @route   GET /api/code
// @access  Private
export const getSnippets = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // In demo mode, return mock snippets
    const mockSnippets = [
      {
        _id: 'demo-1',
        title: 'Hello World',
        code: 'console.log("Hello, World!");',
        language: 'javascript',
        isPublic: true,
        tags: ['demo'],
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ];

    res.json({
      success: true,
      data: mockSnippets,
      pagination: {
        page: 1,
        limit: 10,
        total: 1,
        pages: 1
      }
    });
  } catch (error) {
    logger.error('Get snippets error:', error);
    next(error);
  }
};

// @desc    Get single code snippet
// @route   GET /api/code/:id
// @access  Private
export const getSnippet = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // In demo mode, return mock snippet
    res.json({
      success: true,
      data: {
        _id: req.params.id,
        title: 'Demo Snippet',
        code: 'console.log("Demo code");',
        language: 'javascript',
        isPublic: true,
        tags: ['demo'],
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
  } catch (error) {
    logger.error('Get snippet error:', error);
    next(error);
  }
};

// @desc    Create new code snippet
// @route   POST /api/code
// @access  Private
export const createSnippet = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        errors: errors.array()
      });
      return;
    }

    // In demo mode, just return success
    res.status(201).json({
      success: true,
      data: {
        _id: 'demo-' + Date.now(),
        ...req.body,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
  } catch (error) {
    logger.error('Create snippet error:', error);
    next(error);
  }
};

// @desc    Update code snippet
// @route   PUT /api/code/:id
// @access  Private
export const updateSnippet = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        errors: errors.array()
      });
      return;
    }

    if (!isDatabaseConnected()) {
      res.json({
        success: true,
        data: {
          _id: req.params.id,
          ...req.body,
          updatedAt: new Date()
        }
      });
      return;
    }

    const snippet = await CodeSnippet.findOneAndUpdate(
      { _id: req.params.id, user: (req as any).user.id },
      req.body,
      { new: true, runValidators: true }
    );

    if (!snippet) {
      res.status(404).json({
        success: false,
        error: 'Snippet not found'
      });
      return;
    }

    res.json({
      success: true,
      data: snippet
    });
  } catch (error) {
    logger.error('Update snippet error:', error);
    next(error);
  }
};

// @desc    Delete code snippet
// @route   DELETE /api/code/:id
// @access  Private
export const deleteSnippet = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      res.json({
        success: true,
        data: {}
      });
      return;
    }

    const snippet = await CodeSnippet.findOneAndDelete({
      _id: req.params.id,
      user: (req as any).user.id
    });

    if (!snippet) {
      res.status(404).json({
        success: false,
        error: 'Snippet not found'
      });
      return;
    }

    res.json({
      success: true,
      data: {}
    });
  } catch (error) {
    logger.error('Delete snippet error:', error);
    next(error);
  }
};

// @desc    Share code snippet
// @route   POST /api/code/:id/share
// @access  Private
export const shareSnippet = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      const shareId = uuidv4();
      res.json({
        success: true,
        shareUrl: `${process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:5000'}/api/code/shared/${shareId}`,
        shareId
      });
      return;
    }

    const snippet = await CodeSnippet.findOne({
      _id: req.params.id,
      user: (req as any).user.id
    });

    if (!snippet) {
      res.status(404).json({
        success: false,
        error: 'Snippet not found'
      });
      return;
    }

    // Generate share ID if not exists
    if (!snippet.shareId) {
      snippet.shareId = uuidv4();
      snippet.isPublic = true;
      await snippet.save();
    }

    res.json({
      success: true,
      shareUrl: `${process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:5000'}/api/code/shared/${snippet.shareId}`,
      shareId: snippet.shareId
    });
  } catch (error) {
    logger.error('Share snippet error:', error);
    next(error);
  }
};

// @desc    Get shared code snippet
// @route   GET /api/code/shared/:shareId
// @access  Public
export const getSharedSnippet = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      res.json({
        success: true,
        data: {
          _id: req.params.shareId,
          title: 'Shared Demo Snippet',
          code: 'console.log("Demo shared snippet");',
          language: 'javascript',
          isPublic: true,
          tags: ['demo'],
          createdAt: new Date(),
          updatedAt: new Date(),
          user: { username: 'demo-user' }
        }
      });
      return;
    }

    const snippet = await CodeSnippet.findOne({
      shareId: req.params.shareId,
      isPublic: true
    }).populate('user', 'username');

    if (!snippet) {
      res.status(404).json({
        success: false,
        error: 'Shared snippet not found'
      });
      return;
    }

    res.json({
      success: true,
      data: {
        ...snippet.toObject(),
        testCases: snippet.testCases?.filter(tc => !tc.isHidden) // Only show non-hidden test cases
      }
    });
  } catch (error) {
    logger.error('Get shared snippet error:', error);
    next(error);
  }
};