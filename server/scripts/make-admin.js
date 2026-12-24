import dotenv from "dotenv";
dotenv.config();

import { connectMongo } from "../src/lib/mongo.js";
import { User } from "../src/models/index.js";

const email = process.argv[2]?.trim().toLowerCase();
const revoke = process.argv.includes("--revoke");

if (!email) {
  console.error("Usage: node scripts/make-admin.js <email> [--revoke]");
  process.exit(1);
}

await connectMongo();
const user = await User.findOneAndUpdate(
  { email },
  { $set: { isAdmin: !revoke } },
  { new: true }
).select("email isAdmin");

if (!user) {
  console.error(`User not found: ${email}`);
  process.exit(1);
}

console.log(`Updated ${user.email}: isAdmin=${user.isAdmin}`);
process.exit(0);
