require("dotenv").config();
const mongoose = require("mongoose");

const mongoUri = process.env.MONGO_URI;
const dbName = process.env.MONGO_DB || "XLMS";

if (!mongoUri) {
  console.error("❌ MONGO_URI is not defined in .env");
}

const connectPromise = mongoose
  .connect(mongoUri, { dbName })
  .then((conn) => {
    console.log(`✅ Connected to MongoDB (${dbName})`);
    return conn;
  })
  .catch((err) => {
    console.error("❌ MongoDB connection failed:", err);
    throw err;
  });

const ensureConnected = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  await connectPromise;
  return mongoose.connection;
};

module.exports = {
  mongoose,
  connectPromise,
  ensureConnected,
};
