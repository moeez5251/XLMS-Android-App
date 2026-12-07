const { ensureConnected } = require('../models/db');
const { User } = require('../models/schemas');
const bcrypt = require("bcrypt");

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { sendEmail } = require('./mailer');
const { addNotificationHelper } = require('./notificationscontroller');
const { generatetoken } = require('./tokengenerator')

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
exports.createUser = async (req, res) => {
  try {
    const { User_Name, Email, Role, Membership_Type, Password } = req.body;

    if (!User_Name || !Email || !Role || !Membership_Type || !Password)
      return res.status(400).json({ error: 'All fields are required' });
    await ensureConnected();
    const existingCount = await User.countDocuments({ Email });

    if (existingCount > 0) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(Password, 10);

    const userId = `${User_Name[0].toUpperCase()}${uuidv4().replace(/-/g, "").slice(0, 8)}`;
    await User.create({
      User_id: userId,
      User_Name,
      Email,
      Role,
      Membership_Type,
      Password: hashedPassword,
      Cost: 0,
      Status: 'Active'
    });
    res.status(201).json({ message: 'User created successfully' });
  } catch (err) {
    console.error('Error creating user:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.getAllUsers = async (req, res) => {
  try {
    await ensureConnected();
    const users = await User.find(
      {},
      { _id: 0, User_id: 1, User_Name: 1, Email: 1, Role: 1, Membership_Type: 1, Status: 1, Cost: 1 }
    ).lean();
    res.json(users);
  } catch (err) {
    console.error('Error fetching users:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
exports.getuserbyid = async (req, res) => {
  try {

    await ensureConnected();
    const user = await User.findOne(
      { User_id: req.user.id },
      { _id: 0, User_Name: 1, Email: 1, Role: 1, Membership_Type: 1, Status: 1 }
    ).lean();
    res.json({
      ...user,
      User_id: req.user.id
    });
  } catch (err) {
    console.error('Error fetching user by ID:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
exports.getmemberbyid = async (req, res) => {
  try {
    const { ID } = req.body;
    await ensureConnected();
    const user = await User.findOne(
      { User_id: ID },
      { _id: 0, User_Name: 1, Email: 1, Role: 1, Membership_Type: 1, Status: 1 }
    ).lean();
    res.json({
      ...user,
      User_id: ID
    });
  } catch (err) {
    console.error('Error fetching user by ID:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
exports.updateuser = async (req, res) => {
  const { ID, User_Name, Email, Role, Membership_Type } = req.body;
  try {
    if (!ID) {
      return res.status(400).json({ error: 'User ID is required' });
    }
    await ensureConnected();
    const updateFields = {};
    if (User_Name) updateFields.User_Name = User_Name;
    if (Email) updateFields.Email = Email;
    if (Role) updateFields.Role = Role;
    if (Membership_Type) updateFields.Membership_Type = Membership_Type;

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({ error: 'No fields provided for update' });
    }

    await User.updateOne({ User_id: ID }, { $set: updateFields });
    await addNotificationHelper(ID, 'Your profile information has been updated successfully.');
    res.json({ message: 'User updated successfully' });
  } catch (err) {
    console.error('Error updating user:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
exports.deactivateUser = async (req, res) => {
  const id_arr = req.body;
  if (!Array.isArray(id_arr) || id_arr.length === 0) {
    return res.status(400).json({ error: 'ID array is required and cannot be empty' });
  }

  try {
    await ensureConnected();
    const users = await User.find(
      { User_id: { $in: id_arr } },
      { Status: 1, _id: 0 }
    ).lean();

    for (const item of users) {
      if (item.Status === 'Deactivated') {
        return res.status(405).json({ error: 'User is already deactivated' });
      }
    }
    await User.updateMany(
      { User_id: { $in: id_arr } },
      { $set: { Status: 'Deactivated' } }
    );

    res.json({ message: 'Users deactivated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
exports.activateUser = async (req, res) => {
  const { ID } = req.body
  if (!ID) {
    return res.status(400).json({ error: 'ID is required' });
  }

  try {
    await ensureConnected();
    await User.updateOne({ User_id: ID }, { $set: { Status: 'Active' } });

    await addNotificationHelper(ID, 'Your account has been reactivated. You can now access all library services.');
    res.json({ message: 'User activated successfully' });
  } catch (err) {
    console.error('Error activating user:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
exports.deleteaccount = async (req, res) => {
  const id_arr = req.body;
  if (!Array.isArray(id_arr) || id_arr.length === 0) {
    return res.status(400).json({ error: 'ID array is required and cannot be empty' });
  }

  try {
    await ensureConnected();
    await User.deleteMany({ User_id: { $in: id_arr } });
    res.json({ message: 'Users deleted successfully' });
  } catch (err) {
    console.error('Error deleting users:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
exports.changepassword = async (req, res) => {
  const { OldPassword, NewPassword } = req.body;
  if (!OldPassword || !NewPassword) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  try {
    await ensureConnected();
    const user = await User.findOne(
      { User_id: req.user.id },
      { Password: 1, password: 1, _id: 0 }
    ).lean();

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const storedPassword = user.Password || user.password;
    const isMatch = await bcrypt.compare(OldPassword, storedPassword);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid Password' });
    }

    const hashedNewPassword = await bcrypt.hash(NewPassword, 10);
    await User.updateOne(
      { User_id: req.user.id },
      { $set: { Password: hashedNewPassword } }
    );

    await addNotificationHelper(req.user.id, 'Security Alert: Your password has been changed successfully.');
    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    console.error('Error changing password:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
exports.forgotpassword = async (req, res) => {
  const { ID } = req.body;
  if (!ID) {
    return res.status(400).json({ error: 'User ID is required' });
  }
  await ensureConnected();
  const userDoc = await User.findOne({ User_id: ID }, { Email: 1, _id: 0 }).lean();
  if (!userDoc) {
    return res.status(404).json({ error: 'User not found' });
  }
  const Email = userDoc.Email;
  const link = await generatetoken(ID);
  await addNotificationHelper(ID, 'Security Alert: A password reset request was initiated for your account.');
  sendEmail(Email, 'Password Reset Request', `Hello user, Click the link to reset your password: ${link}`, `<table width="600" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 4px 12px rgba(0,0,0,0.08);"> <tr> <td style="background:#2563eb; padding:25px; text-align:center; color:#ffffff; font-size:26px; font-weight:bold; font-family:Arial, Helvetica, sans-serif;"> Password Reset Request </td> </tr> <tr> <td style="padding:35px; color:#333333; font-size:16px; line-height:1.7; font-family:Arial, Helvetica, sans-serif;"> <p style="margin-top:0;">Hello User,</p> <p> We received a request to reset your password. Click the button below to create a new password. </p> <p style="text-align:center; margin:35px 0;"> <a href="${link}" style="background:#2563eb; color:#ffffff; text-decoration:none; padding:14px 28px; border-radius:6px; display:inline-block; font-weight:bold; font-family:Arial, Helvetica, sans-serif;"> Reset Password </a> </p> <p> If the button doesn't work, copy and paste this link into your browser: </p> <p style="word-break:break-all; color:#2563eb; font-weight:bold;"> ${link} </p> <p> If you did not request a password reset, you can ignore this email. </p> <p style="margin-bottom:0;"> Regards,<br /> Support Team </p> </td> </tr> <tr> <td style="background:#f9fafb; padding:18px; text-align:center; font-size:13px; color:#777777; font-family:Arial, Helvetica, sans-serif;"> © 2026 XLMS. All rights reserved. </td> </tr> </table> </td>`);
  res.status(200).json({ message: 'Password reset link sent to email' });
}
exports.resetpassword = async (req, res) => {
  const { Email } = req.body;
  if (!Email) {
    return res.status(400).json({ error: 'Email is required' });
  }
  await ensureConnected();
  const userDoc = await User.findOne({ Email }, { User_id: 1, _id: 0 }).lean();
  if (!userDoc) {
    return res.status(404).json({ error: 'No user found with this email address' });
  }
  const link = await generatetoken(userDoc.User_id);
  await addNotificationHelper(userDoc.User_id, 'Security Alert: A password reset request was initiated for your account.');
  sendEmail(Email, 'Password Reset Request', `Hello user, Click the link to reset your password: ${link}`, `<table width="600" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 4px 12px rgba(0,0,0,0.08);"> <tr> <td style="background:#2563eb; padding:25px; text-align:center; color:#ffffff; font-size:26px; font-weight:bold; font-family:Arial, Helvetica, sans-serif;"> Password Reset Request </td> </tr> <tr> <td style="padding:35px; color:#333333; font-size:16px; line-height:1.7; font-family:Arial, Helvetica, sans-serif;"> <p style="margin-top:0;">Hello User,</p> <p> We received a request to reset your password. Click the button below to create a new password. </p> <p style="text-align:center; margin:35px 0;"> <a href="${link}" style="background:#2563eb; color:#ffffff; text-decoration:none; padding:14px 28px; border-radius:6px; display:inline-block; font-weight:bold; font-family:Arial, Helvetica, sans-serif;"> Reset Password </a> </p> <p> If the button doesn't work, copy and paste this link into your browser: </p> <p style="word-break:break-all; color:#2563eb; font-weight:bold;"> ${link} </p> <p> If you did not request a password reset, you can ignore this email. </p> <p style="margin-bottom:0;"> Regards,<br /> Support Team </p> </td> </tr> <tr> <td style="background:#f9fafb; padding:18px; text-align:center; font-size:13px; color:#777777; font-family:Arial, Helvetica, sans-serif;"> © 2026 XLMS. All rights reserved. </td> </tr> </table> </td>`);
  res.status(200).json({ message: 'Password reset link sent to email' });

}

exports.authUsers = async (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: 'Name and email are required' });
  }

  try {
    await ensureConnected();
    const user = await User.findOne(
      { Email: { $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') } },
      { User_id: 1, Role: 1, Status: 1, _id: 0 }
    ).lean();

    if (user) {
      if (user.Status === 'Deactivated') {
        return res.status(401).json({ message: 'Your account is Deactivated' });
      }

      const token = jwt.sign(
        { id: user.User_id, email },
        process.env.JWT,
        { expiresIn: '1h' }
      );

      const refreshToken = jwt.sign(
        { id: user.User_id, email, type: 'refresh' },
        process.env.JWT_REFRESH || process.env.JWT + '_refresh',
        { expiresIn: '7d' }
      );

      res.cookie('token', token, {
        httpOnly: true,
        sameSite: 'None',
        secure: true,
        maxAge: 3600000,
        path: '/',
      });

      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        sameSite: 'None',
        secure: true,
        maxAge: 604800000,
        path: '/',
      });

      return res.json({ userID: user.User_id, token, refreshToken, role: user.Role });
    }

    const uid = uuidv4();
    const userId = `${name[0].toUpperCase()}${uid.slice(0, 7)}`;
    const dummyPassword = 'google_oauth_user';
    const hashedPassword = await bcrypt.hash(dummyPassword, 10);

    await User.create({
      User_id: userId,
      User_Name: name,
      Email: email,
      Password: hashedPassword,
      Role: 'Standard-User',
      Membership_Type: 'English',
      Cost: 0,
      Status: 'Active'
    });

    const token = jwt.sign(
      { id: userId, email },
      process.env.JWT,
      { expiresIn: '1h' }
    );

    const refreshToken = jwt.sign(
      { id: userId, email, type: 'refresh' },
      process.env.JWT_REFRESH || process.env.JWT + '_refresh',
      { expiresIn: '7d' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'None',
      secure: true,
      maxAge: 3600000,
      path: '/',
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: 'None',
      secure: true,
      maxAge: 604800000,
      path: '/',
    });

    return res.status(201).json({ userID: userId, token, refreshToken, role: 'Standard-User' });
  } catch (err) {
    console.error('Auth users error:', err);
    return res.status(500).json({ error: `Database error ${err.message}` });
  }
};

// ==================== CLIENT APIs ====================

// Signup user (client registration)
exports.signupUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password)
      return res.status(400).json({ error: 'All fields are required' });

    await ensureConnected();

    const existingCount = await User.countDocuments({ Email: email });

    if (existingCount > 0) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const uid = uuidv4();
    const userId = `${name[0].toUpperCase()}${uid.slice(0, 7)}`;

    await User.create({
      User_id: userId,
      User_Name: name,
      Email: email,
      Password: hashedPassword,
      Role: 'Standard-User',
      Membership_Type: 'English',
      Cost: 0,
      Status: 'Active'
    });

    await addNotificationHelper(userId, 'Welcome to XLMS Library! Your account has been created successfully. Explore our catalog to find your next read.');

    const newUser = { User_id: userId, Email: email };
    const token = generateToken(newUser);
    const refreshToken = generateRefreshToken(newUser);

    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "None",
      secure: true,
      maxAge: 3600000 // 1 hour
    });

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      sameSite: "None",
      secure: true,
      maxAge: 604800000 // 7 days
    });

    res.status(201).json({
      message: 'User created successfully',
      id: userId,
      user_id: userId,
      userid: userId,
      userID: userId,
      token: token,
      role: 'Standard-User'
    });
  } catch (err) {
    console.error('Error creating user:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Check if email exists
exports.checkEmailExists = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email)
      return res.status(400).json({ error: 'Email is required' });

    await ensureConnected();

    const count = await User.countDocuments({ Email: email });

    res.json({ exist: count > 0 });
  } catch (err) {
    console.error('Error checking email:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}