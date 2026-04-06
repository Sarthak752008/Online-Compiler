"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const express_validator_1 = require("express-validator");
const codeController_1 = require("../controllers/codeController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
// Validation rules
const createSnippetValidation = [
    (0, express_validator_1.body)('title')
        .isLength({ min: 1, max: 100 })
        .withMessage('Title must be between 1 and 100 characters'),
    (0, express_validator_1.body)('code')
        .notEmpty()
        .withMessage('Code is required')
        .isLength({ max: 100000 })
        .withMessage('Code cannot exceed 100,000 characters'),
    (0, express_validator_1.body)('language')
        .isIn(['cpp', 'python', 'javascript', 'java'])
        .withMessage('Invalid language')
];
const updateSnippetValidation = [
    (0, express_validator_1.body)('title')
        .optional()
        .isLength({ min: 1, max: 100 })
        .withMessage('Title must be between 1 and 100 characters'),
    (0, express_validator_1.body)('code')
        .optional()
        .isLength({ max: 100000 })
        .withMessage('Code cannot exceed 100,000 characters'),
    (0, express_validator_1.body)('language')
        .optional()
        .isIn(['cpp', 'python', 'javascript', 'java'])
        .withMessage('Invalid language')
];
// Public route for shared snippets
router.get('/shared/:shareId', codeController_1.getSharedSnippet);
// All routes require authentication
router.use(auth_1.protect);
// Routes
router.route('/')
    .get(codeController_1.getSnippets)
    .post(createSnippetValidation, codeController_1.createSnippet);
router.route('/:id')
    .get(codeController_1.getSnippet)
    .put(updateSnippetValidation, codeController_1.updateSnippet)
    .delete(codeController_1.deleteSnippet);
router.post('/:id/share', codeController_1.shareSnippet);
exports.default = router;
//# sourceMappingURL=code.js.map