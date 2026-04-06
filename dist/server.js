"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const compression_1 = __importDefault(require("compression"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const dotenv_1 = __importDefault(require("dotenv"));
const http_1 = require("http");
// Import routes and middleware
const auth_1 = __importDefault(require("./routes/auth"));
const code_1 = __importDefault(require("./routes/code"));
const execution_1 = __importDefault(require("./routes/execution"));
const errorHandler_1 = require("./middleware/errorHandler");
const logger_1 = require("./utils/logger");
const database_1 = require("./config/database");
const websocket_1 = require("./services/websocket");
// Load environment variables
dotenv_1.default.config();
const app = (0, express_1.default)();
const server = (0, http_1.createServer)(app);
// Security middleware
app.use((0, helmet_1.default)());
app.use((0, cors_1.default)({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
}));
// Rate limiting
const limiter = (0, express_rate_limit_1.default)({
    windowMs: (parseInt(process.env.RATE_LIMIT_WINDOW || '15')) * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
    message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);
// Compression
app.use((0, compression_1.default)());
// Body parsing
app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ extended: true }));
// Static files
app.use(express_1.default.static('frontend'));
// Serve frontend
app.get('/', (req, res) => {
    res.send('<h1>CodeCraft Online Compiler</h1><p>Server is running!</p>');
});
// Routes
app.use('/api/auth', auth_1.default);
app.use('/api/code', code_1.default);
app.use('/api/execute', execution_1.default);
// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});
// Error handling
app.use(errorHandler_1.errorHandler);
// 404 handler - commented out for debugging
// app.use('*', (req, res) => {
//   res.status(404).json({ error: 'Route not found' });
// });
const PORT = process.env.PORT || 5000;
const WS_PORT = process.env.WS_PORT || 5001;
// Initialize services
async function startServer() {
    try {
        // Connect to database (optional)
        await (0, database_1.connectDB)();
        // Skip queue initialization for fast execution
        // await initializeQueue();
        // Initialize WebSocket server
        (0, websocket_1.initializeWebSocket)(server);
        // Start HTTP server
        server.listen(PORT, () => {
            logger_1.logger.info(`🚀 CodeCraft Server running on port ${PORT}`);
            logger_1.logger.info(`🔗 WebSocket server on port ${WS_PORT}`);
            logger_1.logger.info(`⚡ Fast execution mode enabled (no queue)`);
        });
    }
    catch (error) {
        logger_1.logger.error('Failed to start server:', error);
        process.exit(1);
    }
}
startServer();
// Graceful shutdown
process.on('SIGTERM', () => {
    logger_1.logger.info('SIGTERM received, shutting down gracefully');
    server.close(() => {
        process.exit(0);
    });
});
process.on('SIGINT', () => {
    logger_1.logger.info('SIGINT received, shutting down gracefully');
    server.close(() => {
        process.exit(0);
    });
});
//# sourceMappingURL=server.js.map