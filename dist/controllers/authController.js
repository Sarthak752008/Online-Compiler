"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateProfile = exports.getProfile = exports.login = exports.register = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const express_validator_1 = require("express-validator");
const logger_1 = require("../utils/logger");
// Generate JWT Token
const generateToken = (id) => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET is not defined');
    }
    return jsonwebtoken_1.default.sign({ id }, secret, {
        expiresIn: process.env.JWT_EXPIRE || '7d'
    });
};
;
;
// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
    try {
        // Check for validation errors
        const errors = (0, express_validator_1.validationResult)(req);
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
    }
    catch (error) {
        logger_1.logger.error('Registration error:', error);
        next(error);
    }
};
exports.register = register;
// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
    try {
        // Check for validation errors
        const errors = (0, express_validator_1.validationResult)(req);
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
    }
    catch (error) {
        logger_1.logger.error('Login error:', error);
        next(error);
    }
};
exports.login = login;
// @desc    Get current user profile
// @route   GET /api/auth/profile
// @access  Private
const getProfile = async (req, res, next) => {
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
    }
    catch (error) {
        logger_1.logger.error('Get profile error:', error);
        next(error);
    }
};
exports.getProfile = getProfile;
// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res, next) => {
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
    }
    catch (error) {
        logger_1.logger.error('Update profile error:', error);
        next(error);
    }
};
exports.updateProfile = updateProfile;
//# sourceMappingURL=authController.js.map