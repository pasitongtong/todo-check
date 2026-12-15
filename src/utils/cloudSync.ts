import type { User } from "../types/user";
import { mergeCategories, mergeFavoriteCategories, mergeTasks } from "./syncUtils";
import { normalizeRemote } from "./normalizeUser";

/** The parts of the user object that are stored in the cloud */
export type CloudData = Pick<
  User,
  | "name"
  | "tasks"
  | "deletedTasks"
  | "categories"
  | "deletedCategories"
  | "favoriteCategories"
  | "colorList"
  | "settings"
  | "theme"
  | "darkmode"
  | "prefsUpdatedAt"
>;

/** Fields that only change through preferences (newest device wins) */
export const PREF_KEYS = ["name", "colorList", "settings", "theme", "darkmode"] as const;

export function prefsSignature(u: Pick<User, (typeof PREF_KEYS)[number]>): string {
  // device-only settings (badge, voice) don't count as a shared preference change
  return canonicalJSON(
    PREF_KEYS.map((k) => (k === "settings" && u.settings ? stripDeviceSettings(u.settings) : u[k])),
  );
}

/** settings that belong to one device only (never uploaded) */
export const DEVICE_SETTINGS = ["appBadge", "voice", "voiceVolume"] as const;

function stripDeviceSettings(settings: User["settings"]): User["settings"] {
  const copy = { ...settings } as Record<string, unknown>;
  DEVICE_SETTINGS.forEach((k) => delete copy[k]);
  return copy as unknown as User["settings"];
}

export function toCloudData(user: Partial<User>): CloudData {
  return {
    name: user.name,
    tasks: user.tasks,
    deletedTasks: user.deletedTasks,
    categories: user.categories,
    deletedCategories: user.deletedCategories,
    favoriteCategories: user.favoriteCategories,
    colorList: user.colorList,
    settings: user.settings ? stripDeviceSettings(user.settings) : user.settings,
    theme: user.theme,
    darkmode: user.darkmode,
    prefsUpdatedAt: user.prefsUpdatedAt,
  } as CloudData;
}

/** Stable JSON of the cloud data: used to tell whether anything changed */
export function cloudSignature(data: Partial<CloudData>): string {
  return canonicalJSON(toCloudData(data as Partial<User>));
}

/**
 * JSON with sorted object keys: Postgres jsonb returns keys in its own order,
 * so plain JSON.stringify would see a difference where there is none.
 * Dates become ISO strings, undefined values are dropped (like JSON.stringify).
 */
export function canonicalJSON(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString();
    if (Array.isArray(v)) return v.map((x) => (x === undefined ? null : norm(x)));
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as object).sort()) {
        const x = (v as Record<string, unknown>)[k];
        if (x !== undefined && typeof x !== "function") out[k] = norm(x);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(norm(value));
}

const time = (d?: Date | string) => {
  const t = d ? new Date(d).getTime() : 0;
  return isNaN(t) ? 0 : t;
};

/** keep the deleted-id lists from growing forever */
const MAX_DELETED = 2000;

/**
 * Merges the local user with the data stored in the cloud.
 * Tasks and categories are merged item by item (newest lastSave wins, deletions win),
 * preferences come from whichever side changed them last.
 */
export function mergeWithCloud(local: User, remoteRaw: Partial<CloudData> | null): User {
  // the cloud copy may come from an older app version: check every field first
  const remote = normalizeRemote(remoteRaw);
  if (!remote) return local;

  const remoteTasks = Array.isArray(remote.tasks) ? remote.tasks : [];
  const remoteDeletedTasks = Array.isArray(remote.deletedTasks) ? remote.deletedTasks : [];
  const remoteCategories = Array.isArray(remote.categories) ? remote.categories : [];
  const remoteDeletedCategories = Array.isArray(remote.deletedCategories)
    ? remote.deletedCategories
    : [];

  // sorted so every device builds exactly the same lists (no endless re-uploads)
  const deletedTasks = Array.from(new Set([...local.deletedTasks, ...remoteDeletedTasks]))
    .sort()
    .slice(-MAX_DELETED);
  const deletedCategories = Array.from(
    new Set([...local.deletedCategories, ...remoteDeletedCategories]),
  )
    .sort()
    .slice(-MAX_DELETED);

  const tasks = mergeTasks(
    local.tasks,
    remoteTasks,
    local.deletedTasks,
    remoteDeletedTasks,
    local.deletedCategories,
    remoteDeletedCategories,
  );
  const categories = mergeCategories(
    local.categories,
    remoteCategories,
    local.deletedCategories,
    remoteDeletedCategories,
  );
  const favoriteCategories = mergeFavoriteCategories(
    local.favoriteCategories,
    Array.isArray(remote.favoriteCategories) ? remote.favoriteCategories : [],
    categories,
    remoteCategories,
  )
    .filter((id) => categories.some((c) => c.id === id))
    .sort();

  // same order on every device: creation date, then id (the list view sorts by its own
  // option / drag position, so the array order itself is not shown)
  const orderedTasks = [...tasks].sort((a, b) => {
    const d = time(a.date) - time(b.date);
    return d !== 0 ? d : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  // categories too: newest first, then id (no locale-dependent name order)
  const orderedCategories = [...categories].sort((a, b) => {
    const d = time(b.lastSave) - time(a.lastSave);
    return d !== 0 ? d : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  let merged: User = {
    ...local,
    tasks: orderedTasks,
    deletedTasks,
    categories: orderedCategories,
    deletedCategories,
    favoriteCategories,
  };

  if (time(remote.prefsUpdatedAt) > time(local.prefsUpdatedAt)) {
    merged = {
      ...merged,
      name: remote.name ?? merged.name,
      colorList: remote.colorList ?? merged.colorList,
      // device specific settings stay local
      settings: {
        ...merged.settings,
        ...(remote.settings || {}),
        appBadge: merged.settings.appBadge,
        voice: merged.settings.voice,
        voiceVolume: merged.settings.voiceVolume,
      },
      theme: remote.theme ?? merged.theme,
      darkmode: remote.darkmode ?? merged.darkmode,
      prefsUpdatedAt: remote.prefsUpdatedAt,
    };
  }

  return merged;
}
