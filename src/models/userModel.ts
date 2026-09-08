import { logger, db, createError, errorCodes, moment, replaceCommaDot } from "../utils/util";
import bcrypt from "bcryptjs";
import jwt from 'jwt-simple';
class ModelUser {

   /**
   * Function handle login
   * @param {any}
   * @author Roby Parlan
   * @modified [Roby Parlan]
   */
   async login (values: any) {
    try {
      let data = await db.select(db.raw(`
        mu.id as user_id, mu.username, mu.fullname, mu.password,
        mu.email, mu.phone, mu.role_id, mu.is_active, mu.jwt_age,
        COALESCE(mu.must_change_password, false) as must_change_password,
        rl.role_name
      `))
      .from('users AS mu')
      .leftJoin(db.raw(`roles AS rl ON rl.id = mu.role_id`))
      .whereRaw('mu.username = ?', [values.username]).whereRaw('mu.is_active')

      if (data.length === 0) throw createError('Username tidak ditemukan!', 'E_UNAUTHORIZED')
      data = data[0]

      const validPassword = await bcrypt.compare(values.password, data.password);
      if(!validPassword) throw createError('Password invalid!', 'E_UNAUTHORIZED')

      let result: any = {
        user_data: {
          user_id: data.user_id,
          username: data.username,
          fullname: data.fullname,
          email: data.email,
          phone: data.phone,
          is_active: data.is_active,
          role_id: data.role_id,
          role_name: data.role_name,
          must_change_password: Boolean(data.must_change_password),
        }
      }

      let expDate = Date.now() + (data.jwt_age * 1000)
      let userData = data.user_id
      let jwtKey: any = process.env.JWT_SECRET_KEY
      let token = jwt.encode({ exp: expDate, userData: result.user_data }, jwtKey)

      result.token = {
        access_token: token,
        expires_in: data.jwt_age,
        type: 'Bearer'
      }

      return result

    } catch (error: any) {
      if (!errorCodes[error.code])
        logger.error(error)
      
      throw error
    }
  }

}

export = ModelUser