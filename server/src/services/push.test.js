import { describe, it, expect, vi } from "vitest";
import { isSafePushEndpoint, normalizePushUrl, sendPushToUser } from "./push.js";

describe("isSafePushEndpoint", () => {
  it("allows standard HTTPS push service endpoints", () => {
    expect(isSafePushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isSafePushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/xyz")).toBe(true);
    expect(isSafePushEndpoint("https://web.push.apple.com/QAbc123")).toBe(true);
  });

  it("blocks HTTP, localhost, private/IP literals, credentials, and bare hosts", () => {
    expect(isSafePushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isSafePushEndpoint("https://localhost/push")).toBe(false);
    expect(isSafePushEndpoint("https://sub.localhost/push")).toBe(false);
    expect(isSafePushEndpoint("https://127.0.0.1/push")).toBe(false);
    expect(isSafePushEndpoint("https://192.168.1.1/push")).toBe(false);
    expect(isSafePushEndpoint("https://10.0.0.1/push")).toBe(false);
    expect(isSafePushEndpoint("https://169.254.169.254/latest")).toBe(false);
    expect(isSafePushEndpoint("https://[::1]/push")).toBe(false);
    expect(isSafePushEndpoint("https://user:pass@fcm.googleapis.com/push")).toBe(false);
    expect(isSafePushEndpoint("https://intranet/push")).toBe(false);
    expect(isSafePushEndpoint("https://service.internal/push")).toBe(false);
    expect(isSafePushEndpoint("")).toBe(false);
  });
});

describe("normalizePushUrl", () => {
  it("keeps relative same-origin paths and blocks external redirects", () => {
    expect(normalizePushUrl("/?tab=planner")).toBe("/?tab=planner");
    expect(normalizePushUrl("/settings")).toBe("/settings");
    expect(normalizePushUrl("https://evil.com/phish")).toBe("/");
    expect(normalizePushUrl("//evil.com/phish")).toBe("/");
    expect(normalizePushUrl("javascript:alert(1)")).toBe("/");
    expect(normalizePushUrl("")).toBe("/");
  });
});

describe("sendPushToUser", () => {
  it("removes stale subscriptions on 410 and 404 and tracks sent count", async () => {
    const deleteOne = vi.fn().mockResolvedValue({});
    const updateOne = vi.fn().mockResolvedValue({});
    const sendNotification = vi.fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce({ statusCode: 410 })
      .mockRejectedValueOnce({ statusCode: 404 });

    const subs = [
      { _id: "s1", endpoint: "https://fcm.googleapis.com/1", keys: { p256dh: "p1", auth: "a1" } },
      { _id: "s2", endpoint: "https://fcm.googleapis.com/2", keys: { p256dh: "p2", auth: "a2" } },
      { _id: "s3", endpoint: "https://fcm.googleapis.com/3", keys: { p256dh: "p3", auth: "a3" } },
    ];

    const res = await sendPushToUser(
      "u1",
      { title: "Study reminder", body: "1 task due", url: "/?tab=planner" },
      {
        webPush: { sendNotification },
        User: { findById: () => ({ select: () => ({ lean: async () => ({ pushPrefs: { enabled: true } }) }) }) },
        PushSubscription: {
          find: () => ({ lean: async () => subs }),
          updateOne,
          deleteOne,
        },
      }
    );

    expect(res).toEqual({ sent: 1, removed: 2, skipped: false });
    expect(updateOne).toHaveBeenCalledWith({ _id: "s1" }, { $set: { lastUsedAt: expect.any(Date) } });
    expect(deleteOne).toHaveBeenCalledWith({ _id: "s2" });
    expect(deleteOne).toHaveBeenCalledWith({ _id: "s3" });
  });

  it("skips dispatch when user disabled push notifications", async () => {
    const sendNotification = vi.fn();
    const res = await sendPushToUser(
      "u1",
      { title: "Test" },
      {
        webPush: { sendNotification },
        User: { findById: () => ({ select: () => ({ lean: async () => ({ pushPrefs: { enabled: false } }) }) }) },
        PushSubscription: { find: vi.fn() },
      }
    );
    expect(res.skipped).toBe(true);
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
