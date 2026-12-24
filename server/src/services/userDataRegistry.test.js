import { describe, it, expect } from "vitest";
import * as models from "../models/index.js";
import {
  userDataRegistry,
  transferOrDeleteOwnedGroups,
  transferOrDeleteOwnedClassrooms,
} from "./userDataRegistry.js";

function makeCollection(initial = []) {
  let rows = initial.map((r) => ({ ...r }));
  const matches = (doc, filter) =>
    Object.entries(filter).every(([k, v]) => {
      if (v && typeof v === "object" && "$ne" in v) return doc[k] !== v.$ne;
      return doc[k] === v;
    });
  return {
    rows: () => rows,
    find(filter) {
      const matched = rows.filter((d) => matches(d, filter));
      return {
        select() { return this; },
        async lean() { return matched.map((d) => ({ ...d })); },
      };
    },
    findOne(filter) {
      let matched = rows.filter((d) => matches(d, filter));
      return {
        sort(sortSpec) {
          const entries = Object.entries(sortSpec);
          matched = [...matched].sort((a, b) => {
            for (const [k, dir] of entries) {
              if (a[k] < b[k]) return -1 * dir;
              if (a[k] > b[k]) return 1 * dir;
            }
            return 0;
          });
          return this;
        },
        async lean() { return matched[0] ? { ...matched[0] } : null; },
      };
    },
    async updateOne(filter, update) {
      const doc = rows.find((d) => matches(d, filter));
      if (doc && update.$set) Object.assign(doc, update.$set);
    },
    async deleteOne(filter) {
      const idx = rows.findIndex((d) => matches(d, filter));
      if (idx >= 0) rows.splice(idx, 1);
    },
    async deleteMany(filter) {
      rows = rows.filter((d) => !matches(d, filter));
    },
  };
}

describe("userDataRegistry completeness & orphan cleanup", () => {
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

  it("transfers StudyGroup ownership to the earliest remaining member, or deletes empty groups and posts/replies", async () => {
    const StudyGroup = makeCollection([
      { _id: "g1", ownerId: "u1" },
      { _id: "g2", ownerId: "u1" },
    ]);
    const GroupMember = makeCollection([
      { _id: "m1", groupId: "g1", userId: "u1", role: "owner", joinedAt: 1 },
      { _id: "m2", groupId: "g1", userId: "u3", role: "member", joinedAt: 3 },
      { _id: "m3", groupId: "g1", userId: "u2", role: "member", joinedAt: 2 },
      { _id: "m4", groupId: "g2", userId: "u1", role: "owner", joinedAt: 1 },
    ]);
    const GroupPost = makeCollection([
      { _id: "p1", groupId: "g1", userId: "u2" },
      { _id: "p2", groupId: "g2", userId: "u1" },
    ]);
    const GroupReply = makeCollection([
      { _id: "r1", groupId: "g1", userId: "u2" },
      { _id: "r2", groupId: "g2", userId: "u1" },
    ]);

    await transferOrDeleteOwnedGroups("u1", { StudyGroup, GroupMember, GroupPost, GroupReply });

    // g1 transferred to earliest remaining member u2
    expect(StudyGroup.rows().find((g) => g._id === "g1")?.ownerId).toBe("u2");
    expect(GroupMember.rows().find((m) => m.userId === "u2")?.role).toBe("owner");
    // g2 had no other members -> deleted along with its posts, replies, and member rows
    expect(StudyGroup.rows().find((g) => g._id === "g2")).toBeUndefined();
    expect(GroupMember.rows().filter((m) => m.groupId === "g2")).toHaveLength(0);
    expect(GroupPost.rows().filter((p) => p.groupId === "g2")).toHaveLength(0);
    expect(GroupReply.rows().filter((r) => r.groupId === "g2")).toHaveLength(0);
    // g1's posts/replies untouched
    expect(GroupPost.rows().filter((p) => p.groupId === "g1")).toHaveLength(1);
    expect(GroupReply.rows().filter((r) => r.groupId === "g1")).toHaveLength(1);
  });

  it("transfers Classroom ownership to the earliest remaining student, or deletes empty classrooms", async () => {
    const Classroom = makeCollection([
      { _id: "c1", teacherId: "t1" },
      { _id: "c2", teacherId: "t1" },
    ]);
    const ClassroomMember = makeCollection([
      { _id: "cm1", classroomId: "c1", studentId: "s2", joinedAt: 2 },
      { _id: "cm2", classroomId: "c1", studentId: "s1", joinedAt: 1 },
      { _id: "cm3", classroomId: "c2", studentId: "t1", joinedAt: 1 },
    ]);

    await transferOrDeleteOwnedClassrooms("t1", { Classroom, ClassroomMember });

    // c1 transferred to earliest remaining member s1 (removed from student members)
    expect(Classroom.rows().find((c) => c._id === "c1")?.teacherId).toBe("s1");
    expect(ClassroomMember.rows().find((m) => m.classroomId === "c1" && m.studentId === "s1")).toBeUndefined();
    expect(ClassroomMember.rows().find((m) => m.classroomId === "c1" && m.studentId === "s2")).toBeDefined();
    // c2 had no other members -> deleted along with its memberships
    expect(Classroom.rows().find((c) => c._id === "c2")).toBeUndefined();
    expect(ClassroomMember.rows().filter((m) => m.classroomId === "c2")).toHaveLength(0);
  });
});
