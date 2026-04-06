"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authorize = exports.protect = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const User_1 = __importDefault(require("../models/User"));
const logger_1 = require("../utils/logger");
const database_1 = require("../config/database");
const protect = async (req, res, next) => {
    try {
        let token;
        // Check for token in header
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
            token = req.headers.authorization.split(' ')[1];
        }
        // Check for token in cookies (if using cookies)
        else if (req.cookies?.token) {
            token = req.cookies.token;
        }
        if (!token) {
            res.status(401).json({
                success: false,
                error: 'Not authorized to access this route'
            });
            return;
        }
        try {
            // Verify token
            const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
            if (decoded.id === 'demo-user-id' || !(0, database_1.isDatabaseConnected)()) {
                req.user = {
                    id: decoded.id || 'demo-user-id',
                    username: 'demo-user',
                    email: 'demo@example.com',
                    role: 'user',
                    avatar: ''
                };
                next();
                return;
            }
            // Get user from token
            const user = await User_1.default.findById(decoded.id);
            if (!user) {
                res.status(401).json({
                    success: false,
                    error: 'No user found with this token'
                });
                return;
            }
            req.user = user;
            next();
        }
        catch (error) {
            logger_1.logger.error('JWT verification error:', error);
            res.status(401).json({
                success: false,
                error: 'Not authorized to access this route'
            });
            return;
        }
    }
    catch (error) {
        logger_1.logger.error('Auth middleware error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error in authentication'
        });
    }
};
exports.protect = protect;
// Grant access to specific roles
const authorize = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({
                success: false,
                error: 'User not authenticated'
            });
            return;
        }
        if (!roles.includes(req.user.role)) {
            res.status(403).json({
                success: false,
                error: `User role ${req.user.role} is not authorized to access this route`
            });
            return;
        }
        next();
    };
};
exports.authorize = authorize;
//# sourceMappingURL=auth.js.map