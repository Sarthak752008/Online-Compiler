"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importStar(require("mongoose"));
const codeSnippetSchema = new mongoose_1.Schema({
    title: {
        type: String,
        required: [true, 'Please add a title'],
        trim: true,
        maxlength: [100, 'Title cannot be more than 100 characters']
    },
    code: {
        type: String,
        required: [true, 'Please add code'],
        maxlength: [100000, 'Code cannot be more than 100,000 characters']
    },
    language: {
        type: String,
        required: [true, 'Please specify language'],
        enum: ['cpp', 'python', 'javascript', 'java']
    },
    user: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    isPublic: {
        type: Boolean,
        default: false
    },
    shareId: {
        type: String,
        unique: true,
        sparse: true
    },
    tags: [{
            type: String,
            trim: true,
            maxlength: [20, 'Tag cannot be more than 20 characters']
        }],
    description: {
        type: String,
        maxlength: [500, 'Description cannot be more than 500 characters']
    },
    testCases: [{
            input: {
                type: String,
                maxlength: [10000, 'Input cannot be more than 10,000 characters']
            },
            expectedOutput: {
                type: String,
                maxlength: [10000, 'Expected output cannot be more than 10,000 characters']
            },
            isHidden: {
                type: Boolean,
                default: false
            }
        }],
    executionStats: {
        lastExecuted: Date,
        executionCount: { type: Number, default: 0 },
        averageTime: { type: Number, default: 0 },
        successRate: { type: Number, default: 0 }
    }
}, {
    timestamps: true
});
// Index for better query performance
codeSnippetSchema.index({ user: 1, createdAt: -1 });
codeSnippetSchema.index({ shareId: 1 });
codeSnippetSchema.index({ language: 1, isPublic: 1 });
exports.default = mongoose_1.default.model('CodeSnippet', codeSnippetSchema);
//# sourceMappingURL=CodeSnippet.js.map