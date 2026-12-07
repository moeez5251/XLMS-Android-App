const bcrypt = require('bcrypt');
const { ensureConnected } = require('../models/db');
const { User } = require('../models/schemas');
const jwt = require('jsonwebtoken');

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateToken(user) {
  return jwt.sign(
    { id: user.User_id, email: user.Email },
    process.env.JWT,
    { expiresIn: '1h' }
  );
}

function generateRefreshToken(user) {
  return jwt.sign(
    { id: user.User_id, email: user.Email, type: 'refresh' },
    process.env.JWT_REFRESH || process.env.JWT + '_refresh',
    { expiresIn: '7d' }
  );
}

exports.login = async (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const password = req.body.password?.trim();

  try {
    await ensureConnected();
    const user = await User.findOne({
      Email: { $regex: new RegExp(`^${escapeRegex(email || '')}$`, 'i') },
    }).lean();

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const storedPassword = user.Password || user.password;
    const isMatch = await bcrypt.compare(password, storedPassword);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.Status === 'Deactivated') {
      return res.status(401).json({ message: 'Your account is Deactivated' });
    }

    const token = generateToken(user);
    const refreshToken = generateRefreshToken(user);

    res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'None',
      secure: true,
      maxAge: 3600000,
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: 'None',
      secure: true,
      maxAge: 604800000,
    });

    res.json({
      message: 'Login successful',
      token,
      refreshToken,
      userid: user.User_id,
      role: user.Role,
    });
  } catch (error) {
    console.error('Login error:', error.message, error.stack);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.logout = async (req, res) => {
  try {
    res.clearCookie('token', {
      httpOnly: true,
      sameSite: 'None',
      secure: true,
      path: '/',
    });

    res.clearCookie('refreshToken', {
      httpOnly: true,
      sameSite: 'None',
      secure: true,
      path: '/',
    });

    res.status(200).json({ message: 'Logout successful' });
  } catch (error) {
    console.error('Logout error:', error.message, error.stack);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
