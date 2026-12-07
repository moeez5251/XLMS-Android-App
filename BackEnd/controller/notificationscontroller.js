const { ensureConnected } = require('../models/db');
const { Notification, getNextSequence } = require('../models/schemas');

exports.getnotifications = async (req, res) => {
  try {
    await ensureConnected();
    const notifications = await Notification.find(
      { UserId: req.user.id, IsRead: false },
      { _id: 0 }
    )
      .sort({ CreatedAt: -1 })
      .lean();
    res.json(notifications);
  } catch (e) {
    console.error('Error fetching notifications:', e);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.markasread = async (req, res) => {
  const { NotificationId } = req.body;
  try {
    await ensureConnected();
    if (NotificationId) {
      await Notification.updateOne(
        { UserId: req.user.id, Id: Number(NotificationId) },
        { $set: { IsRead: true } }
      );
      res.json({ message: 'Notification marked as read successfully' });
    } else {
      await Notification.updateMany(
        { UserId: req.user.id },
        { $set: { IsRead: true } }
      );
      res.json({ message: 'All notifications marked as read successfully' });
    }
  } catch (e) {
    console.error('Error marking notification as read:', e);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// ==================== HELPER FUNCTIONS ====================

exports.addNotificationHelper = async (userId, message) => {
  try {
    await ensureConnected();
    const CreatedAt = new Date();
    const created = CreatedAt.toLocaleString('en-PK', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const id = await getNextSequence('Notification_Id');
    await Notification.create({
      Id: id,
      UserId: userId,
      Message: message,
      CreatedAt: created,
      IsRead: false,
    });
  } catch (err) {
    console.error('Error adding notification:', err);
  }
};
