import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import User, { IUser } from '../models/User';
import { logger } from '../utils/logger';

// Generate JWT Token
const generateToken = (id: string): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined');
  }
  return jwt.sign({ id }, secret, {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  } as jwt.SignOptions);
};;;

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        errors: errors.array()
      });
      return;
    }

    const { username, email, password } = req.body;

    // In demo mode, skip database check and create mock user
    const token = generateToken('demo-user-id');

    res.status(201).json({
      success: true,
      token,
      user: {
        id: 'demo-user-id',
        username,
        email,
        role: 'user',
        avatar: ''
      }
    });

  } catch (error) {
    logger.error('Registration error:', error);
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        errors: errors.array()
      });
      return;
    }

    const { email, password } = req.body;

    // In demo mode, accept any login
    const token = generateToken('demo-user-id');

    res.json({
      success: true,
      token,
      user: {
        id: 'demo-user-id',
        username: 'demo-user',
        email,
        role: 'user',
        avatar: ''
      }
    });

  } catch (error) {
    logger.error('Login error:', error);
    next(error);
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/profile
// @access  Private
export const getProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // In demo mode, return mock profile
    res.json({
      success: true,
      user: {
        id: 'demo-user-id',
        username: 'demo-user',
        email: 'demo@example.com',
        role: 'user',
        avatar: '',
        createdAt: new Date()
      }
    });
  } catch (error) {
    logger.error('Get profile error:', error);
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
export const updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // In demo mode, just return success
    res.json({
      success: true,
      user: {
        id: 'demo-user-id',
        username: req.body.username || 'demo-user',
        email: 'demo@example.com',
        role: 'user',
        avatar: req.body.avatar || '',
        updatedAt: new Date()
      }
    });
  } catch (error) {
    logger.error('Update profile error:', error);
    next(error);
  }
};