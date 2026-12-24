import "dotenv/config";
import mongoose from "mongoose";
import { guardAndConnect, clearEdumindCollections } from "./guard.js";

async function run() {
  const { host, dbName } = await guardAndConnect("db:reset");
  await clearEdumindCollections();
  console.log(`Reset complete on ${host}/${dbName}.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("db:reset failed:", err.message);
  process.exit(1);
});
