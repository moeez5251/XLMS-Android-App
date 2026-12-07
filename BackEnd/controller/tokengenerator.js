require('dotenv').config();
const { ensureConnected } = require('../models/db');
const { PasswordResetToken } = require('../models/schemas');
const { v4: uuidv4 } = require('uuid');

const generatetoken = async (id) => {
  const token = uuidv4();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const expiresAtInPKT = expiresAt.toLocaleString('en-PK', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  await ensureConnected();
  await PasswordResetToken.create({
    token,
    user_id: id,
    expires_at: expiresAtInPKT,
    used: false,
  });

  const resetLink = `https://xlms-admin.netlify.app/reset-password?token=${token}`;
  return resetLink;
};

module.exports = { generatetoken };
