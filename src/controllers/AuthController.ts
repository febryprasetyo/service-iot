import { logger, validateParams, sendResponseCustom, sendResponseError, errorCodes, createError, validateParamsAll, db } from '../utils/util';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import ModelUser from '../models/userModel';
import { validatePasswordStrength } from '../utils/passwordHelper';

class AuthController {

  /**
   * API Handle Login
   * @param {*} req 
   * @author Roby Parlan
   */
  async handleLogin(req: any, res: any) {
    try {
      let isValid = await validateParams(req, ['username', 'password']);
      if (isValid) {
        res.status(isValid.status).json({ success: false, ...isValid });
        return;
      }
      const reqBody = req.body;

      let user = new ModelUser();

      let result = await user.login(reqBody);

      return sendResponseCustom(res, result);

    } catch (error: any) {
      if (!errorCodes[error.code])
        logger.error(error);

      return sendResponseError(res, error);
    }
  }

  /**
   * API Handle Change Password (First login or authenticated user password change)
   * @param {*} req
   */
  async handleChangePassword(req: any, res: any) {
    try {
      const reqBody = req.body;

      await validateParamsAll(reqBody, {
        new_password: 'required',
        confirm_password: 'required',
      }).catch((err) => {
        delete err.failed;
        throw createError(err.message_id || err.message_en, 'E_BAD_REQUEST', err);
      });

      const userId = req.user?.user_id || req.user?.id;
      if (!userId) {
        throw createError('User tidak terotentikasi', 'E_UNAUTHORIZED');
      }

      if (reqBody.new_password !== reqBody.confirm_password) {
        throw createError('Konfirmasi password tidak cocok', 'E_BAD_REQUEST');
      }

      const strength = validatePasswordStrength(reqBody.new_password);
      if (!strength.isValid) {
        throw createError(strength.message || 'Password tidak memenuhi syarat keamanan', 'E_BAD_REQUEST');
      }

      const user = await db('users').where('id', userId).first();
      if (!user) {
        throw createError('User tidak ditemukan', 'E_NOT_FOUND');
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(String(reqBody.new_password).trim(), salt);

      await db('users')
        .where('id', userId)
        .update({
          password: hashedPassword,
          must_change_password: false,
          updated_at: new Date(),
        });

      return sendResponseCustom(res, {
        success: true,
        message: 'Password berhasil diperbarui',
      });
    } catch (error: any) {
      if (!errorCodes[error.code])
        logger.error(error);

      return sendResponseError(res, error);
    }
  }

}

export = AuthController;