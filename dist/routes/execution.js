"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const express_validator_1 = require("express-validator");
const executionController_1 = require("../controllers/executionController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
// Validation rules
const executeValidation = [
    (0, express_validator_1.body)('code')
        .notEmpty()
        .withMessage('Code is required')
        .isLength({ max: 100000 })
        .withMessage('Code cannot exceed 100,000 characters'),
    (0, express_validator_1.body)('language')
        .isIn(['cpp', 'python', 'javascript', 'java'])
        .withMessage('Invalid language'),
    (0, express_validator_1.body)('input')
        .optional()
        .isLength({ max: 10000 })
        .withMessage('Input cannot exceed 10,000 characters')
];
const testCasesValidation = [
    (0, express_validator_1.body)('code')
        .notEmpty()
        .withMessage('Code is required'),
    (0, express_validator_1.body)('language')
        .isIn(['cpp', 'python', 'javascript', 'java'])
        .withMessage('Invalid language'),
    (0, express_validator_1.body)('testCases')
        .isArray({ min: 1 })
        .withMessage('At least one test case is required'),
    (0, express_validator_1.body)('testCases.*.input')
        .optional()
        .isLength({ max: 10000 })
        .withMessage('Test case input cannot exceed 10,000 characters'),
    (0, express_validator_1.body)('testCases.*.expectedOutput')
        .isLength({ max: 10000 })
        .withMessage('Expected output cannot exceed 10,000 characters')
];
// Routes
router.post('/run', auth_1.protect, executeValidation, executionController_1.executeCode);
router.post('/test', auth_1.protect, testCasesValidation, executionController_1.runTestCases);
// Public execution (for shared snippets)
router.post('/run-public', executeValidation, executionController_1.executeCode);
exports.default = router;
//# sourceMappingURL=execution.js.map