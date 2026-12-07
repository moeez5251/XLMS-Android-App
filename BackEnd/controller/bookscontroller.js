const { ensureConnected } = require('../models/db');
const { Book, User, Borrower, getNextSequence } = require('../models/schemas');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

exports.inserting = async (req, res) => {
  const { Book_Title, Author, Category, Language, Total_Copies, Status, Pages, Price } = req.body;

  if (!Book_Title || !Author || !Category || !Language || !Total_Copies || !Status || !Pages || !Price) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  try {
    await ensureConnected();
    await Book.create({
      Book_ID: uuidv4(),
      Book_Title,
      Author,
      Category,
      Language,
      Total_Copies: Number(Total_Copies),
      Status,
      Pages: Number(Pages),
      Price: Number(Price),
      Available: Number(Total_Copies),
    });

    res.status(201).json({ message: 'Book Added successfully' });
  } catch (err) {
    console.error('Error inserting book:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.getting = async (req, res) => {
  try {
    await ensureConnected();
    const books = await Book.find({}, { _id: 0 }).lean();
    res.json(books);
  } catch (err) {
    console.error('Error fetching books:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.getbyID = async (req, res) => {
  try {
    const { ID } = req.body;
    if (!ID) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    await ensureConnected();
    const books = await Book.find({ Book_ID: ID }, { _id: 0 }).lean();
    res.json(books);
  } catch (err) {
    console.error('Error fetching Data:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.updatebook = async (req, res) => {
  const { Book_ID, Book_Title, Author, Category, Language, Total_Copies, Status, Pages, Price } = req.body;
  if (!Book_ID || !Book_Title || !Author || !Category || !Language || !Status || !Pages || !Price) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  try {
    await ensureConnected();
    const old = await Book.findOne({ Book_ID }).lean();
    if (!old) {
      return res.status(404).json({ error: 'Book not found' });
    }
    const newAvailable = Number(old.Available) + Number(Total_Copies) - Number(old.Total_Copies);
    await Book.updateOne(
      { Book_ID },
      {
        $set: {
          Book_Title,
          Author,
          Category,
          Language,
          Total_Copies: Number(Total_Copies),
          Status,
          Pages: Number(Pages),
          Price: Number(Price),
          Available: newAvailable,
        },
      }
    );
    res.json({ message: 'Book updated successfully' });
  } catch (err) {
    console.error('Error updating book:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.deletebook = async (req, res) => {
  const ID_arr = req.body;

  if (!Array.isArray(ID_arr) || ID_arr.length === 0) {
    return res.status(400).json({ error: 'ID array is required and cannot be empty' });
  }

  try {
    await ensureConnected();
    await Book.deleteMany({ Book_ID: { $in: ID_arr } });
    res.json({ message: 'Books deleted successfully' });
  } catch (err) {
    console.error('Error deleting books:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

exports.getbycolumnname = async (req, res) => {
  const { column } = req.body;
  if (!Array.isArray(column) || column.length === 0) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  try {
    await ensureConnected();
    const groupId = {};
    for (const col of column) {
      groupId[col] = `$${col}`;
    }
    const result = await Book.aggregate([
      { $group: { _id: groupId } },
      { $replaceRoot: { newRoot: '$_id' } },
    ]);
    res.json(result);
  } catch (err) {
    console.error('Error fetching distinct columns:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// ==================== CLIENT APIs ====================

exports.lendbook = async (req, res) => {
  try {
    const { book_id, IssuedDate, DueDate, CopiesLent, FinePerDay } = req.body;
    const userId = req.user?.id;

    if (!book_id || !IssuedDate || !DueDate || !CopiesLent || !FinePerDay || !userId) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    await ensureConnected();

    const user = await User.findOne(
      { User_id: userId },
      { User_Name: 1, Cost: 1, _id: 0 }
    ).lean();

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const book = await Book.findOne(
      { Book_ID: book_id },
      { Category: 1, Price: 1, Book_Title: 1, Author: 1, Available: 1, _id: 0 }
    ).lean();

    if (!book) {
      return res.status(404).json({ error: 'Book not found' });
    }

    const issued = new Date(IssuedDate);
    const due = new Date(DueDate);
    const daysLent = Math.floor((due - issued) / (1000 * 60 * 60 * 24));

    const borrowerId = await getNextSequence('Borrower_ID');
    await Borrower.create({
      Borrower_ID: borrowerId,
      Book_ID: book_id,
      user_id: userId,
      Name: user.User_Name,
      BookTitle: book.Book_Title,
      Author: book.Author,
      IssuedDate: issued.toISOString().split('T')[0],
      DueDate: due.toISOString().split('T')[0],
      CopiesLent: Number(CopiesLent),
      FinePerDay: Number(FinePerDay),
      Price: Number(book.Price),
      Category: book.Category,
      Status: 'Not Returned',
    });

    if (parseInt(book.Available) === parseInt(CopiesLent)) {
      await Book.updateOne(
        { Book_ID: book_id },
        { $set: { Available: 0, Status: 'Borrowed' } }
      );
    } else {
      const newAvailable = parseInt(book.Available) - parseInt(CopiesLent);
      await Book.updateOne(
        { Book_ID: book_id },
        { $set: { Available: newAvailable } }
      );
    }

    const totalCost = parseInt(user.Cost) + parseInt(CopiesLent) * parseInt(book.Price) * daysLent;
    await User.updateOne({ User_id: userId }, { $set: { Cost: totalCost } });

    const { addNotificationHelper } = require('./notificationscontroller');
    const dueDateFormatted = due.toLocaleDateString('en-PK');
    await addNotificationHelper(userId, `You have borrowed ${book.Book_Title} (Due: ${dueDateFormatted}).`);

    res.json({ message: 'Book lent successfully' });
  } catch (err) {
    console.error('Error lending book:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
