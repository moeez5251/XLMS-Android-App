const { ensureConnected } = require('../models/db');
const { Otp } = require('../models/schemas');

// Verify OTP
exports.verifyotp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    await ensureConnected();
    const found = await Otp.findOne({ Email: email, OTPCode: otp }).lean();

    if (!found) {
      return res.status(401).json({ error: 'Invalid OTP' });
    }

    await Otp.deleteMany({ Email: email });

    res.json({ message: 'OTP verified successfully' });
  } catch (err) {
    console.error('Error verifying OTP:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
