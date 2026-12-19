import { describe, it, expect } from "vitest";
import * as models from "../models/index.js";
import { userDataRegistry } from "./userDataRegistry.js";

describe("userDataRegistry completeness", () => {
  it("registers every Mongoose model that has a user or userId field", () => {
    const registered = new Set(userDataRegistry.map((e) => e.name));
    for (const [name, Model] of Object.entries(models)) {
      if (!Model?.schema?.paths) continue;
      const hasUserField = Boolean(Model.schema.paths.user || Model.schema.paths.userId);
      if (hasUserField) {
        expect(registered.has(name), `Model "${name}" has user/userId but is missing from userDataRegistry`).toBe(true);
      }
    }
  });
});
