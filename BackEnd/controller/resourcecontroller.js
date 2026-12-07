const { ensureConnected } = require('../models/db');
const { Resource } = require('../models/schemas');

exports.add = async (req, res) => {
  const { Name, Email, Website } = req.body;
  try {
    await ensureConnected();
    await Resource.create({ Name, Email, Website });
    res.json({ message: 'Resource added successfully' });
  } catch (e) {
    console.error('Error adding resource:', e);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
