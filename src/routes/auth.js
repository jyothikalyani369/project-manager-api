const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { z } = require('zod');
const config = require('../config/env');
const db = require('../db/database');
const HttpError = require('../utils/HttpError');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email address')),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(/[a-z]/, 'Password needs a lowercase letter')
    .regex(/[A-Z]/, 'Password needs an uppercase letter')
    .regex(/[0-9]/, 'Password needs a number'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email address')),
  password: z.string().min(1, 'Password is required'),
});

// A real bcrypt hash used to keep login timing similar when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', config.bcryptRounds);

// POST /api/auth/register
router.post('/register', validate(registerSchema), async (req, res) => {
  const { name, email, password } = req.body;

  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    throw new HttpError(409, 'Email is already registered');
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email, passwordHash);

  const user = db
    .prepare('SELECT id, name, email, created_at FROM users WHERE id = ?')
    .get(info.lastInsertRowid);
  res.status(201).json({ message: 'Registration successful', data: user });
});

// POST /api/auth/login
router.post('/login', validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Invalid email or password');

  const token = jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: config.jwtExpiresIn,
    jwtid: crypto.randomUUID(),
  });

  res.json({
    message: 'Login successful',
    data: {
      token,
      tokenType: 'Bearer',
      expiresIn: config.jwtExpiresIn,
      user: { id: user.id, name: user.name, email: user.email },
    },
  });
});

// POST /api/auth/logout  (protected): revokes the current token
router.post('/logout', authenticate, (req, res) => {
  db.prepare('INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)').run(
    req.token.jti,
    req.token.exp
  );
  // housekeeping: drop tokens that have expired anyway
  db.prepare('DELETE FROM revoked_tokens WHERE expires_at < ?').run(Math.floor(Date.now() / 1000));
  res.json({ message: 'Logged out successfully' });
});

// GET /api/auth/me  (protected)
router.get('/me', authenticate, (req, res) => {
  res.json({ data: req.user });
});

module.exports = router;