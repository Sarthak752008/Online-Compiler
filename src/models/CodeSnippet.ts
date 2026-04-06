import mongoose, { Document, Schema } from 'mongoose';

export interface ICodeSnippet extends Document {
  title: string;
  code: string;
  language: string;
  user: mongoose.Types.ObjectId;
  isPublic: boolean;
  shareId?: string;
  tags: string[];
  description?: string;
  testCases?: {
    input: string;
    expectedOutput: string;
    isHidden: boolean;
  }[];
  executionStats?: {
    lastExecuted: Date;
    executionCount: number;
    averageTime: number;
    successRate: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const codeSnippetSchema = new Schema<ICodeSnippet>({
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
    type: Schema.Types.ObjectId,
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

export default mongoose.model<ICodeSnippet>('CodeSnippet', codeSnippetSchema);