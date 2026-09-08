import * as express from 'express';

// Middleware
import { JwtMiddleware } from '../../middlewares/jwtMiddleware';

// Controller
import AuthController from '../../controllers/AuthController';
const AuthCtl = new AuthController();

let router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Authentication management
 */

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login to the application
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - password
 *             properties:
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       400:
 *         description: Invalid credentials
 */
router.post('/login', AuthCtl.handleLogin);

/**
 * @swagger
 * /auth/change-password:
 *   post:
 *     summary: Change password for first-time login or authenticated user
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - new_password
 *               - confirm_password
 *             properties:
 *               new_password:
 *                 type: string
 *               confirm_password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Password changed successfully
 *       400:
 *         description: Validation error or weak password
 */
router.post('/change-password', JwtMiddleware('adm:eng:usr'), AuthCtl.handleChangePassword);

export = router;