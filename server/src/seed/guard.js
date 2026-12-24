import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import * as models from "../models/index.js";

const EDUMIND_MODELS = Object.values(models).filter(
  (m) => m && typeof m.deleteMany === "function" && m.modelName
);

/**
 * Connects to MongoDB and enforces Phase 0 safety guards:
 * - requires explicit `--confirm` CLI flag
 * - refuses to operate unless the connected database name starts with "edumind"
 */
export async function guardAndConnect(actionName) {
  if (!process.argv.includes("--confirm")) {
    throw new Error(
      `Refusing to run ${actionName} without --confirm. Pass --confirm to proceed.`
    );
  }

  await connectDB();
  const dbName = mongoose.connection.name;
  const host = mongoose.connection.host;

  if (!dbName || !dbName.toLowerCase().startsWith("edumind")) {
    await mongoose.disconnect();
    throw new Error(
      `Refusing to wipe "${host}/${dbName}": database name must start with "edumind".`
    );
  }

  console.log(`About to wipe: ${host}/${dbName}`);
  return { dbName, host };
}

/**
 * Clears all collections owned by EduMind models.
 */
export async function clearEdumindCollections() {
  console.log(`Clearing ${EDUMIND_MODELS.length} EduMind collections...`);
  await Promise.all(EDUMIND_MODELS.map((Model) => Model.deleteMany({})));
}
