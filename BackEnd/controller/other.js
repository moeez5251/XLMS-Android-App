const { ensureConnected } = require('../models/db');
const { Book, User, Borrower, Reserved } = require('../models/schemas');

function isOverdue(dueDateStr) {
  if (!dueDateStr) return false;
  const due = new Date(dueDateStr);
  if (isNaN(due.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  return due < today;
}

exports.getbookdata = async (req, res) => {
  try {
    await ensureConnected();
    const books = await Book.find({}, { Status: 1, _id: 0 }).lean();
    const Totalusers = await User.countDocuments();
    const Totalborrowers = await Borrower.countDocuments();
    const Totalbooks = books.length;
    const availablebooks = books.filter((book) => book.Status == 'Available').length;

    const notReturned = await Borrower.find(
      { Status: { $regex: /^not returned$/i } },
      { DueDate: 1, _id: 0 }
    ).lean();
    const overduebooks = notReturned.filter((b) => isOverdue(b.DueDate)).length;

    res.json({
      Totalbooks,
      Totalusers,
      Totalborrowers,
      availablebooks,
      overduebooks,
    });
  } catch {
    res.status(500).send('Error retrieving book data');
  }
};

// ==================== CLIENT APIs ====================

exports.chartdetails = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User ID is required' });
    }

    await ensureConnected();

    const returned = await Borrower.countDocuments({
      user_id: userId,
      Status: 'Returned',
    });

    const notReturned = await Borrower.find(
      { user_id: userId, Status: { $regex: /^not returned$/i } },
      { DueDate: 1, _id: 0 }
    ).lean();
    const overdue = notReturned.filter((b) => isOverdue(b.DueDate)).length;

    res.json({ returned, overdue });
  } catch (err) {
    console.error('Error fetching chart details:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.lendingactivity = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User ID is required' });
    }

    await ensureConnected();

    const records = await Borrower.find(
      { user_id: userId },
      { IssuedDate: 1, _id: 0 }
    ).lean();

    const months = {
      January: 0, February: 0, March: 0, April: 0,
      May: 0, June: 0, July: 0, August: 0,
      September: 0, October: 0, November: 0, December: 0,
    };

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];

    for (const row of records) {
      if (row.IssuedDate) {
        const d = new Date(row.IssuedDate);
        if (!isNaN(d.getTime())) {
          const mName = monthNames[d.getMonth()];
          months[mName] += 1;
        }
      }
    }

    res.json(months);
  } catch (err) {
    console.error('Error fetching lending activity:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.otherget = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User ID is required' });
    }

    await ensureConnected();

    const notReturned = await Borrower.find(
      { user_id: userId, Status: { $regex: /^not returned$/i } },
      { DueDate: 1, _id: 0 }
    ).lean();

    const lended = notReturned.length;
    const overdue = notReturned.filter((b) => isOverdue(b.DueDate)).length;
    const reserved = await Reserved.countDocuments({ User_ID: userId });

    res.json({ lended, overdue, reserved });
  } catch (err) {
    console.error('Error fetching other stats:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
