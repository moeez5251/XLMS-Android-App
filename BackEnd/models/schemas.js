const { mongoose } = require("./db");

const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { collection: "counters", versionKey: false }
);

const Counter =
  mongoose.models.Counter || mongoose.model("Counter", counterSchema);

async function getNextSequence(name) {
  const doc = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
}

const userSchema = new mongoose.Schema(
  {
    User_id: { type: String, required: true, unique: true, index: true },
    User_Name: { type: String, required: true },
    Email: { type: String, required: true, index: true },
    Password: { type: String, required: true },
    Role: { type: String, default: "Standard-User" },
    Membership_Type: { type: String, default: "English" },
    Cost: { type: Number, default: 0 },
    Status: { type: String, default: "Active" },
  },
  { collection: "users", versionKey: false }
);

const bookSchema = new mongoose.Schema(
  {
    Book_ID: { type: String, required: true, unique: true, index: true },
    Book_Title: { type: String, required: true },
    Author: { type: String, required: true },
    Category: { type: String, required: true },
    Language: { type: String, required: true },
    Total_Copies: { type: Number, required: true },
    Available: { type: Number, required: true },
    Status: { type: String, required: true },
    Pages: { type: Number, required: true },
    Price: { type: Number, required: true },
  },
  { collection: "books", versionKey: false }
);

const borrowerSchema = new mongoose.Schema(
  {
    Borrower_ID: { type: Number, required: true, unique: true, index: true },
    user_id: { type: String, required: true, index: true },
    Name: { type: String, required: true },
    BookTitle: { type: String, required: true },
    Author: { type: String, required: true },
    Category: { type: String, required: true },
    IssuedDate: { type: String, required: true },
    DueDate: { type: String, required: true },
    CopiesLent: { type: Number, required: true },
    FinePerDay: { type: Number, required: true },
    Price: { type: Number, required: true },
    Book_ID: { type: String, required: true, index: true },
    Status: { type: String, default: "Not Returned" },
  },
  { collection: "borrower", versionKey: false }
);

const notificationSchema = new mongoose.Schema(
  {
    Id: { type: Number, required: true, unique: true, index: true },
    UserId: { type: String, required: true, index: true },
    Message: { type: String, required: true },
    CreatedAt: { type: String, required: true },
    IsRead: { type: Boolean, default: false },
  },
  { collection: "notifications", versionKey: false }
);

const otpSchema = new mongoose.Schema(
  {
    Email: { type: String, required: true, index: true },
    OTPCode: { type: String, required: true },
    createdAt: { type: Date, default: Date.now, expires: 180 },
  },
  { collection: "otps", versionKey: false }
);

const passwordResetTokenSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true, index: true },
    user_id: { type: String, required: true },
    expires_at: { type: String, required: true },
    used: { type: Boolean, default: false },
  },
  { collection: "passwordresettokens", versionKey: false }
);

const reservedSchema = new mongoose.Schema(
  {
    Reservation_ID: { type: Number, required: true, unique: true, index: true },
    User_ID: { type: String, required: true, index: true },
    Book_ID: { type: String, required: true, index: true },
    Reserved_Date: { type: String, required: true },
  },
  { collection: "reserved", versionKey: false }
);

const resourceSchema = new mongoose.Schema(
  {
    Name: { type: String },
    Email: { type: String },
    Website: { type: String },
  },
  { collection: "resource", versionKey: false }
);

module.exports = {
  Counter,
  getNextSequence,
  User: mongoose.models.User || mongoose.model("User", userSchema),
  Book: mongoose.models.Book || mongoose.model("Book", bookSchema),
  Borrower: mongoose.models.Borrower || mongoose.model("Borrower", borrowerSchema),
  Notification:
    mongoose.models.Notification ||
    mongoose.model("Notification", notificationSchema),
  Otp: mongoose.models.Otp || mongoose.model("Otp", otpSchema),
  PasswordResetToken:
    mongoose.models.PasswordResetToken ||
    mongoose.model("PasswordResetToken", passwordResetTokenSchema),
  Reserved:
    mongoose.models.Reserved || mongoose.model("Reserved", reservedSchema),
  Resource:
    mongoose.models.Resource || mongoose.model("Resource", resourceSchema),
};
