import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { createServer } from 'http';

// Import routes and middleware
import authRoutes from './routes/auth';
import codeRoutes from './routes/code';
import executionRoutes from './routes/execution';
import { errorHandler } from './middleware/errorHandler';
import { logger } from './utils/logger';
import { connectDB } from './config/database';
import { initializeWebSocket } from './services/websocket';
import { initializeQueue } from './services/queue';

// Load environment variables
dotenv.config();

const app = express();
const server = createServer(app);

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: (parseInt(process.env.RATE_LIMIT_WINDOW || '15')) * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// Compression
app.use(compression());

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static files
app.use(express.static('frontend'));

// Serve frontend
app.get('/', (req, res) => {
  res.send('<h1>CodeCraft Online Compiler</h1><p>Server is running!</p>');
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/code', codeRoutes);
app.use('/api/execute', executionRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handling
app.use(errorHandler);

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
    await connectDB();

    // Skip queue initialization for fast execution
    // await initializeQueue();

    // Initialize WebSocket server
    initializeWebSocket(server);

    // Start HTTP server
    server.listen(PORT, () => {
      logger.info(`🚀 CodeCraft Server running on port ${PORT}`);
      logger.info(`🔗 WebSocket server on port ${WS_PORT}`);
      logger.info(`⚡ Fast execution mode enabled (no queue)`);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => {
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.close(() => {
    process.exit(0);
  });
});