import {
  User,
  ChatMessage,
  Quiz,
  Attempt,
  Goal,
  Task,
  Assignment,
  Doubt,
  CareerPlan,
  ActivityEvent,
  AiQuota,
  Job,
  AiCallLog,
  TopicMastery,
  DailyRollup,
  UserStats,
  Insight,
  SyllabusWeight,
  ExamCalibration,
  Friendship,
  DuoStreak,
  Nudge,
  SharedGoal,
  UserBadge,
  UserReport,
  MockSession,
  MockItem,
  SkillInventory,
  RoadmapVersion,
  NoteSource,
  NoteArtefact,
  StudyProfile,
  StudyGroup,
  GroupMember,
  GroupPost,
  GroupReply,
  ChatSessionMeta,
  Flashcard,
  SharedDeck,
  Notification,
  PushSubscription,
  Classroom,
  ClassroomMember,
  EmailToken,
  MediaAsset,
} from "../models/index.js";
import { deleteAsset } from "./media/cloudinary.js";

/**
 * Transfer ownership of any StudyGroup owned by `userId` to the earliest
 * remaining member, or delete the group and all its members/posts/replies if
 * no other member exists.
 */
export async function transferOrDeleteOwnedGroups(
  userId,
  models = { StudyGroup, GroupMember, GroupPost, GroupReply }
) {
  const ownedGroups = await models.StudyGroup.find({ ownerId: userId }).select("_id").lean();
  for (const group of ownedGroups) {
    const nextOwner = await models.GroupMember.findOne({
      groupId: group._id,
      userId: { $ne: userId },
    })
      .sort({ joinedAt: 1, _id: 1 })
      .lean();

    if (nextOwner) {
      await models.StudyGroup.updateOne({ _id: group._id }, { $set: { ownerId: nextOwner.userId } });
      await models.GroupMember.updateOne({ _id: nextOwner._id }, { $set: { role: "owner" } });
    } else {
      await models.GroupReply.deleteMany({ groupId: group._id });
      await models.GroupPost.deleteMany({ groupId: group._id });
      await models.GroupMember.deleteMany({ groupId: group._id });
      await models.StudyGroup.deleteOne({ _id: group._id });
    }
  }
}

/**
 * Transfer ownership of any Classroom taught by `userId` to the earliest
 * remaining member, or delete the classroom and its memberships if empty.
 */
export async function transferOrDeleteOwnedClassrooms(
  userId,
  models = { Classroom, ClassroomMember }
) {
  const ownedClassrooms = await models.Classroom.find({ teacherId: userId }).select("_id").lean();
  for (const cls of ownedClassrooms) {
    const nextTeacher = await models.ClassroomMember.findOne({
      classroomId: cls._id,
      studentId: { $ne: userId },
    })
      .sort({ joinedAt: 1, _id: 1 })
      .lean();

    if (nextTeacher) {
      await models.Classroom.updateOne({ _id: cls._id }, { $set: { teacherId: nextTeacher.studentId } });
      await models.ClassroomMember.deleteOne({ _id: nextTeacher._id });
    } else {
      await models.ClassroomMember.deleteMany({ classroomId: cls._id });
      await models.Classroom.deleteOne({ _id: cls._id });
    }
  }
}

/**
 * Registry of every collection that holds user-owned data (Phase 4.7).
 * Every entry defines `export(userId)` and `erase(userId)` so account export
 * and deletion can never miss a feature's collection.
 */
export const userDataRegistry = [
  {
    name: "User",
    export: (userId) => User.findById(userId).lean(),
    erase: (userId) => User.deleteOne({ _id: userId }),
  },
  {
    name: "ChatMessage",
    export: (userId) => ChatMessage.find({ user: userId }).lean(),
    erase: (userId) => ChatMessage.deleteMany({ user: userId }),
  },
  {
    name: "Quiz",
    export: (userId) => Quiz.find({ user: userId }).lean(),
    erase: (userId) => Quiz.deleteMany({ user: userId }),
  },
  {
    name: "Attempt",
    export: (userId) => Attempt.find({ user: userId }).lean(),
    erase: (userId) => Attempt.deleteMany({ user: userId }),
  },
  {
    name: "Goal",
    export: (userId) => Goal.find({ user: userId }).lean(),
    erase: (userId) => Goal.deleteMany({ user: userId }),
  },
  {
    name: "Task",
    export: (userId) => Task.find({ user: userId }).lean(),
    erase: (userId) => Task.deleteMany({ user: userId }),
  },
  {
    name: "Assignment",
    export: (userId) => Assignment.find({ user: userId }).lean(),
    erase: (userId) => Assignment.deleteMany({ user: userId }),
  },
  {
    name: "Doubt",
    export: (userId) => Doubt.find({ user: userId }).lean(),
    // 4.1=A: anonymise community doubts & answers instead of deleting peer discussions
    erase: async (userId) => {
      await Doubt.updateMany(
        { user: userId },
        { $set: { user: null, authorName: "Deleted user" } }
      );
      await Doubt.updateMany(
        { "answers.author": userId },
        {
          $set: {
            "answers.$[elem].author": null,
            "answers.$[elem].authorName": "Deleted user",
          },
        },
        { arrayFilters: [{ "elem.author": userId }] }
      );
    },
  },
  {
    name: "CareerPlan",
    export: (userId) => CareerPlan.find({ user: userId }).lean(),
    erase: (userId) => CareerPlan.deleteMany({ user: userId }),
  },
  {
    name: "ActivityEvent",
    export: (userId) => ActivityEvent.find({ userId }).lean(),
    erase: (userId) => ActivityEvent.deleteMany({ userId }),
  },
  {
    name: "AiQuota",
    export: (userId) => AiQuota.find({ userId }).lean(),
    erase: (userId) => AiQuota.deleteMany({ userId }),
  },
  {
    name: "Job",
    export: (userId) => Job.find({ userId }).lean(),
    erase: (userId) => Job.deleteMany({ userId }),
  },
  {
    name: "AiCallLog",
    export: (userId) => AiCallLog.find({ userId }).lean(),
    erase: (userId) => AiCallLog.deleteMany({ userId }),
  },
  {
    name: "TopicMastery",
    export: (userId) => TopicMastery.find({ userId }).lean(),
    erase: (userId) => TopicMastery.deleteMany({ userId }),
  },
  {
    name: "DailyRollup",
    export: (userId) => DailyRollup.find({ userId }).lean(),
    erase: (userId) => DailyRollup.deleteMany({ userId }),
  },
  {
    name: "UserStats",
    export: (userId) => UserStats.find({ userId }).lean(),
    erase: (userId) => UserStats.deleteMany({ userId }),
  },
  {
    name: "Insight",
    export: (userId) => Insight.find({ userId }).lean(),
    erase: (userId) => Insight.deleteMany({ userId }),
  },
  {
    name: "SyllabusWeight",
    export: (userId) => SyllabusWeight.find({ userId }).lean(),
    erase: (userId) => SyllabusWeight.deleteMany({ userId }),
  },
  {
    name: "ExamCalibration",
    export: (userId) => ExamCalibration.find({ userId }).lean(),
    erase: (userId) => ExamCalibration.deleteMany({ userId }),
  },
  {
    name: "Friendship",
    export: (userId) => Friendship.find({ $or: [{ requester: userId }, { recipient: userId }] }).lean(),
    erase: (userId) => Friendship.deleteMany({ $or: [{ requester: userId }, { recipient: userId }] }),
  },
  {
    name: "DuoStreak",
    export: (userId) => DuoStreak.find({ users: userId }).lean(),
    erase: (userId) => DuoStreak.deleteMany({ users: userId }),
  },
  {
    name: "Nudge",
    export: (userId) => Nudge.find({ $or: [{ fromUser: userId }, { toUser: userId }] }).lean(),
    erase: (userId) => Nudge.deleteMany({ $or: [{ fromUser: userId }, { toUser: userId }] }),
  },
  {
    name: "SharedGoal",
    export: (userId) => SharedGoal.find({ participants: userId }).lean(),
    erase: (userId) => SharedGoal.deleteMany({ participants: userId }),
  },
  {
    name: "UserBadge",
    export: (userId) => UserBadge.find({ userId }).lean(),
    erase: (userId) => UserBadge.deleteMany({ userId }),
  },
  {
    name: "UserReport",
    export: (userId) => UserReport.find({ reporterId: userId }).lean(),
    erase: (userId) => UserReport.deleteMany({ reporterId: userId }),
  },
  {
    name: "MockSession",
    export: (userId) => MockSession.find({ userId }).lean(),
    erase: (userId) => MockSession.deleteMany({ userId }),
  },
  {
    name: "MockItem",
    export: (userId) => MockItem.find({ userId }).lean(),
    erase: (userId) => MockItem.deleteMany({ userId }),
  },
  {
    name: "SkillInventory",
    export: (userId) => SkillInventory.find({ userId }).lean(),
    erase: (userId) => SkillInventory.deleteMany({ userId }),
  },
  {
    name: "RoadmapVersion",
    export: (userId) => RoadmapVersion.find({ userId }).lean(),
    erase: (userId) => RoadmapVersion.deleteMany({ userId }),
  },
  {
    name: "NoteSource",
    export: (userId) => NoteSource.find({ userId }).lean(),
    erase: (userId) => NoteSource.deleteMany({ userId }),
  },
  {
    name: "NoteArtefact",
    export: (userId) => NoteArtefact.find({ userId }).lean(),
    erase: (userId) => NoteArtefact.deleteMany({ userId }),
  },
  {
    name: "StudyProfile",
    export: (userId) => StudyProfile.find({ userId }).lean(),
    erase: (userId) => StudyProfile.deleteMany({ userId }),
  },
  {
    name: "StudyGroup",
    export: (userId) => StudyGroup.find({ ownerId: userId }).lean(),
    erase: (userId) => transferOrDeleteOwnedGroups(userId),
  },
  {
    name: "GroupMember",
    export: (userId) => GroupMember.find({ userId }).lean(),
    erase: (userId) => GroupMember.deleteMany({ userId }),
  },
  {
    name: "GroupPost",
    export: (userId) => GroupPost.find({ userId }).lean(),
    erase: async (userId) => {
      await GroupPost.updateMany({ hiddenFor: userId }, { $pull: { hiddenFor: userId } });
      await GroupPost.deleteMany({ userId });
    },
  },
  {
    name: "GroupReply",
    export: (userId) => GroupReply.find({ userId }).lean(),
    erase: (userId) => GroupReply.deleteMany({ userId }),
  },
  {
    name: "ChatSessionMeta",
    export: (userId) => ChatSessionMeta.find({ userId }).lean(),
    erase: (userId) => ChatSessionMeta.deleteMany({ userId }),
  },
  {
    name: "Flashcard",
    export: (userId) => Flashcard.find({ userId }).lean(),
    erase: (userId) => Flashcard.deleteMany({ userId }),
  },
  {
    name: "SharedDeck",
    export: (userId) => SharedDeck.find({ userId }).lean(),
    erase: (userId) => SharedDeck.deleteMany({ userId }),
  },
  {
    name: "Notification",
    export: (userId) => Notification.find({ userId }).lean(),
    erase: (userId) => Notification.deleteMany({ userId }),
  },
  {
    name: "PushSubscription",
    export: (userId) => PushSubscription.find({ userId }).lean(),
    erase: (userId) => PushSubscription.deleteMany({ userId }),
  },
  {
    name: "Classroom",
    export: (userId) => Classroom.find({ teacherId: userId }).lean(),
    erase: (userId) => transferOrDeleteOwnedClassrooms(userId),
  },
  {
    name: "ClassroomMember",
    export: (userId) => ClassroomMember.find({ studentId: userId }).lean(),
    erase: (userId) => ClassroomMember.deleteMany({ studentId: userId }),
  },
  {
    name: "EmailToken",
    export: (userId) => EmailToken.find({ userId }).lean(),
    erase: (userId) => EmailToken.deleteMany({ userId }),
  },
  {
    name: "MediaAsset",
    export: (userId) => MediaAsset.find({ userId }).lean(),
    erase: async (userId) => {
      const assets = await MediaAsset.find({ userId }).select("publicId resourceType").lean();
      for (const a of assets) {
        await deleteAsset(a.publicId, a.resourceType || "image");
      }
      await MediaAsset.deleteMany({ userId });
    },
  },
];

export async function exportAllUserData(userId) {
  const out = {};
  for (const entry of userDataRegistry) {
    out[entry.name] = await entry.export(userId);
  }
  return out;
}

export async function eraseAllUserData(userId) {
  // Erase child collections first, User last
  for (const entry of [...userDataRegistry].reverse()) {
    await entry.erase(userId);
  }
}
