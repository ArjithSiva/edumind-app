import "dotenv/config";
import mongoose from "mongoose";
import { connectMongo } from "../lib/mongo.js";
import * as models from "../models/index.js";

async function run() {
  await connectMongo();
  const entries = Object.entries(models).filter(([, m]) => typeof m?.syncIndexes === "function");
  for (const [name, Model] of entries) {
    await Model.syncIndexes();
    console.log(`Synced indexes for ${name}`);
  }
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("db:indexes failed:", err.message);
  process.exit(1);
});
