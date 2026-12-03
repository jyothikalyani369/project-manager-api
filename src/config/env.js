// Loads environment variables once and exports a validated config object.
const path = require('path');
require('dotenv').config({ quiet: true });

const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  dbFile: process.env.DB_FILE || path.join(__dirname, '..', '..', 'data.db'),
  bcryptRounds: 12,
};

if (!config.jwtSecret) {
  throw new Error('JWT_SECRET is not set. Add it to your .env file.');
}

module.exports = config;