import { describe, expect, it, vi } from "vitest";
import type { User } from "../types/user";

// a stand-in for the default member data (the real module needs a browser)
vi.mock("../constants/defaultUser", () => ({
  defaultUser: {
    name: null,
    createdAt: new Date(0),
    profilePicture: null,
    emojisStyle: "apple",
    tasks: [],
    deletedTasks: [],
    theme: "system",
    darkmode: "auto",
    settings: {
      enableCategories: true,
      doneToBottom: false,
      enableGlow: true,
      simpleEmojiPicker: false,
      enableReadAloud: true,
      voice: "Heami::ko-KR",
      voiceVolume: 0.6,
      appBadge: true,
      showProgressBar: true,
      sortOption: "dateCreated",
      reduceMotion: "system",
      alarmSound: true,
      remindBefore: 10,
      dailyReminderHour: 21,
      timeZone: "Asia/Seoul",
    },
    categories: [{ id: "857f0db6-43b2-43eb-8143-ec4e26472516", name: "집", color: "#53e45d" }],
    deletedCategories: [],
    favoriteCategories: [],
    colorList: ["#FF69B4", "#4898F4"],
  },
}));

const { defaultUser } = await import("../constants/defaultUser");
const { normalizeRemote, normalizeTask, normalizeUser } = await import("./normalizeUser");

const goodTask = {
  id: "11111111-1111-1111-1111-111111111111",
  done: false,
  pinned: false,
  name: "장보기",
  color: "#7764E8",
  date: "2026-12-14T00:00:00.000Z",
  deadline: "2026-12-15T00:00:00.000Z",
  category: [{ id: "22222222-2222-2222-2222-222222222222", name: "집", color: "#53e45d" }],
};

describe("normalizeUser", () => {
  it("keeps valid data as the very same object", () => {
    const user = { ...defaultUser, tasks: [goodTask] } as unknown as User;
    expect(normalizeUser(user)).toBe(user);
    expect(normalizeTask(goodTask)).toBe(goodTask);
  });

  it("is idempotent", () => {
    const once = normalizeUser({ tasks: [{ id: "x", name: 3, date: "bad", category: "no" }] });
    expect(normalizeUser(once)).toBe(once);
  });

  it("fills missing fields of an old or damaged copy", () => {
    const u = normalizeUser({ name: "철수", settings: null, tasks: null, colorList: "x" });
    expect(u.tasks).toEqual([]);
    expect(u.deletedTasks).toEqual([]);
    expect(u.favoriteCategories).toEqual([]);
    expect(u.settings.sortOption).toBe(defaultUser.settings.sortOption);
    expect(u.colorList).toEqual(defaultUser.colorList);
    expect(u.categories.length).toBeGreaterThan(0);
  });

  it("returns a complete user for null / garbage", () => {
    for (const raw of [null, undefined, "null", 5, []]) {
      const u = normalizeUser(raw);
      expect(Array.isArray(u.tasks)).toBe(true);
      expect(typeof u.settings.enableCategories).toBe("boolean");
    }
  });

  it("does not let a null setting override the default", () => {
    const u = normalizeUser({ ...defaultUser, settings: { ...defaultUser.settings, voice: null } });
    expect(u.settings.voice).toBe(defaultUser.settings.voice);
  });

  it("repairs task fields that screens read", () => {
    const t = normalizeTask({
      id: "a",
      name: undefined,
      color: "red",
      date: "nope",
      deadline: "nope",
      description: 42,
      category: [null, { id: "c", color: "#000000" }],
    })!;
    expect(t.name).toBe("");
    expect(t.color).toMatch(/^#/);
    expect(isNaN(new Date(t.date).getTime())).toBe(false);
    expect(t.deadline).toBeUndefined();
    expect(t.description).toBeUndefined();
    expect(t.category).toHaveLength(1);
    expect(t.category![0].name).toBe("");
  });

  it("drops tasks without id, or gives a new one on import", () => {
    expect(normalizeTask({ name: "a" })).toBeNull();
    expect(normalizeTask({ name: "a" }, { newIdIfMissing: true })!.id).toBeTruthy();
  });

  it("checks only the fields present in cloud data", () => {
    const r = normalizeRemote({ tasks: [goodTask, null] } as unknown as Partial<User>)!;
    expect(r.tasks).toHaveLength(1);
    expect("settings" in r).toBe(false);
  });
  it("keeps tasks with numeric ids from older versions (as text)", () => {
    const u = normalizeUser({
      tasks: [{ id: 1712345678.12, name: "옛 할일", color: "#000000", date: "2024-01-01" }],
      deletedTasks: [5],
      favoriteCategories: [7],
    });
    expect(u.tasks).toHaveLength(1);
    expect(u.tasks[0].id).toBe("1712345678.12");
    expect(u.deletedTasks).toEqual(["5"]);
    expect(normalizeUser(u)).toBe(u);
  });

  it("replaces NaN numbers in settings with the default", () => {
    const u = normalizeUser({ settings: { voiceVolume: NaN, remindBefore: Infinity } });
    expect(u.settings.voiceVolume).toBe(defaultUser.settings.voiceVolume);
    expect(u.settings.remindBefore).toBe(defaultUser.settings.remindBefore);
    const keep = normalizeUser({ settings: { remindBefore: 0, dailyReminderHour: -1 } });
    expect(keep.settings.remindBefore).toBe(0);
    expect(keep.settings.dailyReminderHour).toBe(-1);
  });
});
