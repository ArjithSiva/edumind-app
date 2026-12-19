import mongoose from "mongoose";

export async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI is not set. Copy .env.example to .env and fill it in.");
  }
  const dbName = process.env.MONGO_DB_NAME?.trim() || "edumind_mern";
  mongoose.set("strictQuery", true);
  const conn = await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: 15000,
  });
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}
