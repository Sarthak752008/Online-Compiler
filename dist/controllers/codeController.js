"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSharedSnippet = exports.shareSnippet = exports.deleteSnippet = exports.updateSnippet = exports.createSnippet = exports.getSnippet = exports.getSnippets = void 0;
const express_validator_1 = require("express-validator");
const uuid_1 = require("uuid");
const CodeSnippet_1 = __importDefault(require("../models/CodeSnippet"));
const logger_1 = require("../utils/logger");
const database_1 = require("../config/database");
// @desc    Get all user's code snippets
// @route   GET /api/code
// @access  Private
const getSnippets = async (req, res, next) => {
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
    }
    catch (error) {
        logger_1.logger.error('Get snippets error:', error);
        next(error);
    }
};
exports.getSnippets = getSnippets;
// @desc    Get single code snippet
// @route   GET /api/code/:id
// @access  Private
const getSnippet = async (req, res, next) => {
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
    }
    catch (error) {
        logger_1.logger.error('Get snippet error:', error);
        next(error);
    }
};
exports.getSnippet = getSnippet;
// @desc    Create new code snippet
// @route   POST /api/code
// @access  Private
const createSnippet = async (req, res, next) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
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
    }
    catch (error) {
        logger_1.logger.error('Create snippet error:', error);
        next(error);
    }
};
exports.createSnippet = createSnippet;
// @desc    Update code snippet
// @route   PUT /api/code/:id
// @access  Private
const updateSnippet = async (req, res, next) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                errors: errors.array()
            });
            return;
        }
        if (!(0, database_1.isDatabaseConnected)()) {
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
        const snippet = await CodeSnippet_1.default.findOneAndUpdate({ _id: req.params.id, user: req.user.id }, req.body, { new: true, runValidators: true });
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
    }
    catch (error) {
        logger_1.logger.error('Update snippet error:', error);
        next(error);
    }
};
exports.updateSnippet = updateSnippet;
// @desc    Delete code snippet
// @route   DELETE /api/code/:id
// @access  Private
const deleteSnippet = async (req, res, next) => {
    try {
        if (!(0, database_1.isDatabaseConnected)()) {
            res.json({
                success: true,
                data: {}
            });
            return;
        }
        const snippet = await CodeSnippet_1.default.findOneAndDelete({
            _id: req.params.id,
            user: req.user.id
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
    }
    catch (error) {
        logger_1.logger.error('Delete snippet error:', error);
        next(error);
    }
};
exports.deleteSnippet = deleteSnippet;
// @desc    Share code snippet
// @route   POST /api/code/:id/share
// @access  Private
const shareSnippet = async (req, res, next) => {
    try {
        if (!(0, database_1.isDatabaseConnected)()) {
            const shareId = (0, uuid_1.v4)();
            res.json({
                success: true,
                shareUrl: `${process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:5000'}/api/code/shared/${shareId}`,
                shareId
            });
            return;
        }
        const snippet = await CodeSnippet_1.default.findOne({
            _id: req.params.id,
            user: req.user.id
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
            snippet.shareId = (0, uuid_1.v4)();
            snippet.isPublic = true;
            await snippet.save();
        }
        res.json({
            success: true,
            shareUrl: `${process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:5000'}/api/code/shared/${snippet.shareId}`,
            shareId: snippet.shareId
        });
    }
    catch (error) {
        logger_1.logger.error('Share snippet error:', error);
        next(error);
    }
};
exports.shareSnippet = shareSnippet;
// @desc    Get shared code snippet
// @route   GET /api/code/shared/:shareId
// @access  Public
const getSharedSnippet = async (req, res, next) => {
    try {
        if (!(0, database_1.isDatabaseConnected)()) {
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
        const snippet = await CodeSnippet_1.default.findOne({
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
    }
    catch (error) {
        logger_1.logger.error('Get shared snippet error:', error);
        next(error);
    }
};
exports.getSharedSnippet = getSharedSnippet;
//# sourceMappingURL=codeController.js.map