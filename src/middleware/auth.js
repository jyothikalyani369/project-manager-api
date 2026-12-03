// Authentication middleware: validates the JWT and loads the user into req.user.
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const db = require('../db/database');
const HttpError = require('../utils/HttpError');

const findRevoked = db.prepare('SELECT 1 FROM revoked_tokens WHERE jti = ?');
const findUser = db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?');

function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Missing or malformed Authorization header. Use: Bearer <token>');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    throw new HttpError(401, err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token');
  }

  if (findRevoked.get(payload.jti)) {
    throw new HttpError(401, 'Token has been logged out (revoked)');
  }

  const user = findUser.get(Number(payload.sub));
  if (!user) throw new HttpError(401, 'User no longer exists');

  req.user = user;
  req.token = { jti: payload.jti, exp: payload.exp };
  next();
}

module.exports = { authenticate };