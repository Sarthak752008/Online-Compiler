import mongoose, { Document } from 'mongoose';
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
declare const _default: mongoose.Model<ICodeSnippet, {}, {}, {}, mongoose.Document<unknown, {}, ICodeSnippet> & ICodeSnippet & {
    _id: mongoose.Types.ObjectId;
}, any>;
export default _default;
//# sourceMappingURL=CodeSnippet.d.ts.map