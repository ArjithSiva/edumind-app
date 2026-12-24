import "dotenv/config";
import mongoose from "mongoose";
import { connectMongo } from "../lib/mongo.js";

const migrationSchema = new mongoose.Schema({
  version: { type: Number, required: true, unique: true },
  name: { type: String, required: true },
  appliedAt: { type: Date, default: Date.now },
});

const Migration = mongoose.models.Migration || mongoose.model("Migration", migrationSchema);

const MIGRATIONS = [
  {
    version: 1,
    name: "001_initial_fresh_schema",
    async up() {
      // Fresh start baseline in edumind_mern; no-op marker.
    },
  },
];

async function run() {
  await connectMongo();
  const applied = new Set((await Migration.find().lean()).map((m) => m.version));

  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    console.log(`Applying migration ${m.version}: ${m.name}`);
    await m.up();
    await Migration.create({ version: m.version, name: m.name });
  }

  console.log("Migrations up to date.");
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("db:migrate failed:", err.message);
  process.exit(1);
});
