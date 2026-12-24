import "dotenv/config";
import mongoose from "mongoose";
import { connectMongo } from "../src/lib/mongo.js";
import { User } from "../src/models/index.js";

async function main() {
  const [, , email, newPassword] = process.argv;
  if (!email || !newPassword || newPassword.length < 8) {
    console.error("Usage: node scripts/reset-password.js <email> <newPassword (min 8 chars)>");
    process.exit(1);
  }

  await connectMongo();
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    console.error(`No user found for ${email}`);
    await mongoose.disconnect();
    process.exit(1);
  }

  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  console.log(`Password updated and all sessions revoked for ${user.email}.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("reset-password failed:", err.message);
  process.exit(1);
});
