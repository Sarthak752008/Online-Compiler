# CodeCraft Compiler - Advanced Online IDE

A professional, scalable online code compiler and IDE built with Node.js, supporting multiple programming languages with advanced features.

## 🚀 Features

### Core Features
- **Multi-language Support**: C++, Python, JavaScript, Java
- **Real-time Code Execution**: Queue-based execution system
- **Interactive Terminal**: WebSocket-based stdin/stdout streaming
- **User Authentication**: JWT-based auth with user management
- **Code Management**: Save, load, and version code snippets
- **Test Case System**: LeetCode-style test case execution
- **Shareable Links**: Generate public links for code sharing

### Advanced Features
- **Monaco Editor Integration**: Professional code editing experience
- **Execution Queue**: BullMQ-based job queuing for scalability
- **Performance Metrics**: Execution time and resource monitoring
- **Security**: Sandboxed execution with resource limits
- **Clean Architecture**: Modular, maintainable codebase

## 🏗️ Architecture

```
├── src/
│   ├── config/          # Database and configuration
│   ├── controllers/     # Route handlers
│   ├── middleware/      # Authentication and error handling
│   ├── models/          # MongoDB schemas
│   ├── routes/          # API routes
│   ├── services/        # Business logic and utilities
│   └── utils/           # Helper functions
├── frontend/            # Static frontend files
├── temp/               # Temporary execution files
└── tests/              # Test files
```

## 🛠️ Tech Stack

### Backend
- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose
- **Queue**: Redis with BullMQ
- **WebSocket**: ws library
- **Authentication**: JWT
- **Logging**: Winston
- **Security**: Helmet, CORS, Rate Limiting

### Frontend
- **Editor**: Monaco Editor (planned)
- **Terminal**: XTerm.js
- **Styling**: Custom CSS with modern design
- **Communication**: WebSocket + REST API

## 📋 Prerequisites

- Node.js 18+
- MongoDB 5+
- Redis 6+
- GCC (for C++ compilation)
- Python 3+
- Node.js (for JavaScript execution)
- JDK (for Java compilation)

## 🚀 Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/Sarthak752008/codecraft-compiler.git
   cd codecraft-compiler
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start Services**
   ```bash
   # Start MongoDB and Redis
   # Then run the application
   npm run dev
   ```

## 🔧 Configuration

### Environment Variables (.env)
```env
NODE_ENV=development
PORT=5000
WS_PORT=5001
MONGODB_URI=mongodb://localhost:27017/codecraft
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRE=7d
RATE_LIMIT_WINDOW=15
RATE_LIMIT_MAX=100
EXECUTION_TIMEOUT=30000
MEMORY_LIMIT=512
FRONTEND_URL=http://localhost:3000
```

## 📚 API Documentation

### Authentication Endpoints
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/profile` - Get user profile
- `PUT /api/auth/profile` - Update user profile

### Code Management
- `GET /api/code` - Get user's code snippets
- `POST /api/code` - Create new snippet
- `GET /api/code/:id` - Get specific snippet
- `PUT /api/code/:id` - Update snippet
- `DELETE /api/code/:id` - Delete snippet
- `POST /api/code/:id/share` - Generate share link
- `GET /api/code/shared/:shareId` - Get shared snippet

### Code Execution
- `POST /api/execute/run` - Execute code
- `POST /api/execute/test` - Run test cases
- `POST /api/execute/run-public` - Public execution

## 🔒 Security Features

- **Input Validation**: Comprehensive validation with express-validator
- **Rate Limiting**: API rate limiting to prevent abuse
- **Authentication**: JWT-based authentication
- **Security Headers**: Helmet for security headers
- **CORS**: Configured CORS policies
- **Resource Limits**: Execution timeouts and memory limits
- **Code Sanitization**: Basic malicious code detection

## 📊 Performance & Scalability

- **Queue System**: BullMQ for job queuing and processing
- **Connection Pooling**: MongoDB connection pooling
- **Caching**: Redis for session and temporary data
- **Compression**: Response compression
- **Monitoring**: Winston logging with performance metrics

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run linting
npm run lint
```

## 🚀 Deployment

### Development
```bash
npm run dev
```

### Production
```bash
npm run build
npm start
```

### Docker (Future Enhancement)
```bash
docker-compose up -d
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📄 License

MIT License - see LICENSE file for details

## 🙏 Acknowledgments

- Built with ❤️ by Sarthak Sharma
- Inspired by online coding platforms
- Thanks to the open-source community

## 📞 Support

For support, email support@codecraft.com or create an issue on GitHub.

---

**Note**: This is an upgraded version with advanced features. The original simple version is available in the `legacy` branch.