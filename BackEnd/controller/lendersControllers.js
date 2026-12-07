const { ensureConnected } = require('../models/db');
const { Borrower, User, Book, Reserved, getNextSequence } = require('../models/schemas');
const bcrypt = require("bcrypt");
const { v4: uuidv4 } = require('uuid');
const { sendEmail } = require('./mailer');
const { generatetoken } = require('./tokengenerator')
exports.getalllenders = async (req, res) => {
    try {
        await ensureConnected();
        const lenders = await Borrower.find({}, { _id: 0 }).lean();
        res.status(200).json(lenders);

    } catch (error) {
        console.error('Error fetching lenders:', error);
        res.status(500).json({ message: 'Server error', error });
    }
}
exports.getlenderbyid = async (req, res) => {
    try {
        const { ID } = req.body;
        if (!ID) {
            return res.status(400).json({ message: 'All fields are required' });
        }
        await ensureConnected();
        const lender = await Borrower.findOne(
            { Borrower_ID: isNaN(ID) ? ID : Number(ID) },
            { _id: 0 }
        ).lean();
        if (!lender) {
            return res.status(404).json({ message: 'Lender not found' });
        }
        const userid = lender.user_id;

        const useremail = await User.findOne(
            { User_id: userid },
            { Email: 1, _id: 0 }
        ).lean();
        if (!useremail) {
            return res.status(404).json({ message: 'User was Deleted' });
        }
        lender.Email = useremail.Email;
        res.status(200).json(lender);
    } catch (error) {
        console.error('Error fetching lender by ID:', error);
        res.status(500).json({ message: 'Server error', error });
    }
}
exports.addbook = async (req, res) => {
    try {

        const data = req.body
        let existinguser = false
        let totalaccountcost = 0
        await ensureConnected();

        const existingUserCount = await User.countDocuments({ Email: data.Email });
        if (existingUserCount > 0) {
            existinguser = true
        }
        let userId = `${data.Lendername[0].toUpperCase()}${uuidv4().replace(/-/g, "").slice(0, 8)}`;
        const password = uuidv4().replace(/-/g, "").slice(0, 8) + uuidv4().replace(/-/g, "").slice(0, 8);
        const hashedPassword = await bcrypt.hash(password, 10);
        const bookDoc = await Book.findOne(
            {
                Book_Title: data.BookTitle,
                Author: data.Author,
                Category: data.Category
            },
            { Price: 1, Book_ID: 1, Available: 1, _id: 0 }
        ).lean();
        if (!bookDoc) {
            return res.status(404).json({ error: 'Book not found' });
        }
        const Price = bookDoc.Price
        const BookID = bookDoc.Book_ID
        const Copies = bookDoc.Available
        if (Number(Copies) < Number(data.CopiesLent)) {
            return res.status(400).json({ error: 'Not enough copies available' });
        }
        else {
            const newAvailable = Number(Copies) - Number(data.CopiesLent);
            await Book.updateOne(
                { Book_ID: BookID },
                {
                    $set: {
                        Available: newAvailable,
                        Status: newAvailable === 0 ? 'Out of stock' : 'Available'
                    }
                }
            );
        }
        if (!existinguser) {
            await User.create({
                User_id: userId,
                User_Name: data.Lendername,
                Email: data.Email,
                Role: data.Role,
                Membership_Type: 'English',
                Password: hashedPassword,
                Cost: Number(Price) * Number(data.CopiesLent),
                Status: 'Active'
            });
            totalaccountcost = Price * data.CopiesLent
        }
        else {
            const existing = await User.findOne(
                { Email: data.Email },
                { User_id: 1, Cost: 1, Status: 1, _id: 0 }
            ).lean();
            userId = existing.User_id
            if (existing.Status.trim() === 'Deactivated') {
                return res.status(400).json({ error: 'Unable to lend. This account is deactivated' });
            }
            const newCost = Number(existing.Cost) + Number(Price) * Number(data.CopiesLent);
            await User.updateOne(
                { User_id: userId },
                { $set: { Cost: newCost } }
            );
            totalaccountcost = newCost

        }
        const borrowerId = await getNextSequence('Borrower_ID');
        await Borrower.create({
            Borrower_ID: borrowerId,
            user_id: userId,
            Name: data.Lendername,
            BookTitle: data.BookTitle,
            Author: data.Author,
            Category: data.Category,
            IssuedDate: data.IssuedDate,
            DueDate: data.DueDate,
            CopiesLent: Number(data.CopiesLent),
            FinePerDay: Number(data.Fine),
            Price: Number(Price),
            Book_ID: BookID,
            Status: 'not returned'
        });
        let link = ""
        if (!existinguser) {
            link = await generatetoken(userId)
        }
        const text = `
        Hello ${data.Lendername},
        ${link.length > 0 ? `Your account has been successfully created and the book has been issued. Below are your details:` : "Your Account and Book Details are :"
            }

        ${link.length > 0 ?
                `
                ===========================
                🔐 IMPORTANT SECURITY NOTICE:
                ===========================
                Your account has been created with a default password.
                Please change your password immediately for security purposes.
               Change your password here:
            https://xlms-admin.netlify.app/change-password`: ""
            }

        ===========================
        Login Credentials:
        ---------------------------
        Email: ${data.Email}
        Total Account Cost: Rs. ${totalaccountcost}

        Book Issued Details:
        ---------------------------
        Title: ${data.BookTitle}
        Author: ${data.Author}
        Category: ${data.Category}
        Issued Date: ${data.IssuedDate}
        Due Date: ${data.DueDate}
        Copies Lent: ${data.CopiesLent}
        Fine Per Day: Rs. ${data.Fine}
        Book Price: Rs. ${Price}
        Total Cost: Rs. ${Price * data.CopiesLent}
        
        ${link.length > 0 ?
                ` Please keep your login credentials safe and return the book on or before the due date to avoid fines.
            
            You can log in here after changing your password:
            https://xlms-admin.netlify.app`: ""
            }

        If you have any questions, feel free to reach out to us.

        Thank you,  
        XLMS


        `;

        const html = `
            <!DOCTYPE html>
        <html>
        <head>
        <meta charset="UTF-8">
        <title>Account and Book Details</title>
        <style>
            body {
            font-family: Arial, sans-serif;
            background-color: #f4f6f9;
            color: #333;
            padding: 20px;
            }
            .container {
            background-color: #ffffff;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.05);
            max-width: 600px;
            }
            h2 {
            color: #4CAF50;
            }
            .info {
            background-color: #f1f1f1;
            padding: 10px 15px;
            border-radius: 6px;
            margin: 10px 0;
            font-family: monospace;
            }
            .section-title {
            font-weight: bold;
            margin-top: 20px;
            }
            .footer {
            margin-top: 20px;
            font-size: 0.9em;
            color: #777;
            }
            .button {
            padding: 10px 16px;
            text-decoration: none;
            border-radius: 5px;
            display: inline-block;
            margin-top: 15px;
            }
            .primary-button {
            background-color: #f44336; /* red for urgency */
            color: white;
            }
            .secondary-button {
            background-color: #4CAF50;
            color: white;
            }
        </style>
        </head>
        <body>
        <div class="container">
            <h2>Welcome, ${data.Lendername}!</h2>
            ${link.length > 0 ?
                `  <p>Your account has been successfully created and the book has been issued.</p>`
                : `<p>Your account and book details are:</p>`
            }

            ${link.length > 0 ?
                `<p style="color: #c0392b; font-weight: bold;">
                    For security reasons, please change your password immediately before logging in. All new accounts have a default password set.
                    </p>
                 <a style="color:white;" href=${link} class="button primary-button">Change Password Now</a>` : ""
            }

            <p class="section-title">Login Credentials</p>
            <p class="info">Email: <strong>${data.Email}</strong></p>
            <p class="info">Total Account Cost: <strong>Rs. ${totalaccountcost}</strong></p>

            <p class="section-title">Book Issued</p>
            <p class="info">Title: <strong>${data.BookTitle}</strong></p>
            <p class="info">Author: <strong>${data.Author}</strong></p>
            <p class="info">Category: <strong>${data.Category}</strong></p>
            <p class="info">Issued Date: <strong>${data.IssuedDate}</strong></p>
            <p class="info">Due Date: <strong>${data.DueDate}</strong></p>
            <p class="info">Copies Lent: <strong>${data.CopiesLent}</strong></p>
            <p class="info">Fine Per Day: <strong>Rs. ${data.Fine}</strong></p>
            <p class="info">Book Price: <strong>Rs. ${Price}</strong></p>
            <p class="info">Total Cost: <strong>Rs. ${Price * data.CopiesLent}</strong></p>
            ${link.length > 0 ?
                `<a style="color:white;" href="https://xlms-admin.netlify.app" class="button secondary-button">Log In After Changing Password</a>` : ""
            }

            <p class="footer">
            If you did not request this account or book, please contact our support team immediately.<br><br>
            &copy; 2025 XLMS. All rights reserved.
            </p>
        </div>
        </body>
        </html>

`;

        sendEmail(data.Email, link.length > 0 ? "Thank you for creating an account with XLMS" : "Account and Book Details", text, html);


        res.status(200).json({ message: 'Book issued successfully' });

    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
}

// ==================== CLIENT APIs ====================

// Get all lendings for a user
exports.getlendings = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({ error: 'User ID is required' });
        }

        await ensureConnected();
        const lendings = await Borrower.find(
            { user_id: userId },
            { _id: 0 }
        ).lean();

        res.json(lendings);
    } catch (err) {
        console.error('Error fetching lendings:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

// Return a book
exports.returnbook = async (req, res) => {
    try {
        const { book_id, borrower_id } = req.body;
        const userId = req.user?.id;
        const { addNotificationHelper } = require('./notificationscontroller');

        if (!book_id || !borrower_id || !userId) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        await ensureConnected();

        const borrowerQuery = {
            user_id: userId,
            Book_ID: book_id,
            Borrower_ID: isNaN(borrower_id) ? borrower_id : Number(borrower_id)
        };
        const borrowerRecord = await Borrower.findOneAndUpdate(
            borrowerQuery,
            { $set: { Status: 'Returned' } },
            { new: true }
        ).lean();

        if (!borrowerRecord) {
            return res.status(404).json({ error: 'Borrower record not found' });
        }

        const copiesLent = borrowerRecord.CopiesLent;

        const userDoc = await User.findOne(
            { User_id: userId },
            { Cost: 1, _id: 0 }
        ).lean();

        if (!userDoc) {
            return res.status(404).json({ error: 'User not found' });
        }

        const userCost = userDoc.Cost;

        const issued = new Date(borrowerRecord.IssuedDate);
        const due = new Date(borrowerRecord.DueDate);
        const days = Math.floor((due - issued) / (1000 * 60 * 60 * 24));

        const newCost = parseInt(userCost) - (parseInt(borrowerRecord.CopiesLent) * parseInt(borrowerRecord.Price) * days);
        await User.updateOne(
            { User_id: userId },
            { $set: { Cost: newCost } }
        );

        const reservation = await Reserved.findOne({ Book_ID: book_id })
            .sort({ Reservation_ID: 1 })
            .lean();

        if (!reservation) {
            const bookAvail = await Book.findOne(
                { Book_ID: book_id },
                { Available: 1, Book_Title: 1, _id: 0 }
            ).lean();

            if (bookAvail) {
                const newAvailable = parseInt(bookAvail.Available) + parseInt(copiesLent);

                await Book.updateOne(
                    { Book_ID: book_id },
                    { $set: { Status: 'Available', Available: newAvailable } }
                );

                const returnDate = new Date().toLocaleDateString('en-PK');
                await addNotificationHelper(userId, `Book ${bookAvail.Book_Title} returned on ${returnDate}`);
            }
        } else {
            const reservedUserId = reservation.User_ID;
            const bookInfo = await Book.findOne(
                { Book_ID: book_id },
                { Book_Title: 1, Category: 1, Author: 1, Price: 1, Available: 1, _id: 0 }
            ).lean();

            if (bookInfo) {
                const reservedUser = await User.findOne(
                    { User_id: reservedUserId },
                    { User_Name: 1, _id: 0 }
                ).lean();

                if (reservedUser) {
                    const reservedUserName = reservedUser.User_Name;
                    const today = new Date();
                    const dueDate = new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000);
                    const newBorrowerId = await getNextSequence('Borrower_ID');

                    await Borrower.create({
                        Borrower_ID: newBorrowerId,
                        Book_ID: book_id,
                        user_id: reservedUserId,
                        Name: reservedUserName,
                        BookTitle: bookInfo.Book_Title,
                        Author: bookInfo.Author,
                        IssuedDate: today.toISOString().split('T')[0],
                        DueDate: dueDate.toISOString().split('T')[0],
                        CopiesLent: 1,
                        FinePerDay: 100,
                        Price: Number(bookInfo.Price),
                        Category: bookInfo.Category,
                        Status: 'not returned'
                    });

                    await Reserved.deleteOne({ Reservation_ID: reservation.Reservation_ID });
                    await Book.updateOne(
                        { Book_ID: book_id },
                        { $set: { Status: 'Available', Available: Number(bookInfo.Available) + Number(copiesLent) - 1 } }
                    );
                    await addNotificationHelper(reservedUserId, `Your reserved book ${bookInfo.Book_Title} is now issued to you.`);
                }
            }
        }

        res.json({ message: 'Book returned successfully' });
    } catch (err) {
        console.error('Error returning book:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}