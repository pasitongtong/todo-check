import { defaultUser } from "../constants/defaultUser";
import type { AppSettings, Category, Task, User, UUID } from "../types/user";
import { isHexColor } from "./colorUtils";
import { generateUUID } from "./generateUUID";

/**
 * Data reaches the app from many places: this device's storage (maybe written by an
 * older version), the cloud, a JSON file, a share link. These helpers make sure every
 * field has the type the screens expect, so a missing or odd value can never crash a page.
 *
 * They are idempotent and return the very same object when nothing needs fixing,
 * so already-valid data is not copied (no extra re-renders, no extra cloud uploads).
 */

const FALLBACK_COLOR = "#7764E8";
/** fallback for a missing creation date (a string, so nobody can change it in place) */
const EPOCH = new Date(0).toISOString() as unknown as Date;

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

const isValidDate = (v: unknown): boolean => {
  if (v === null || v === undefined || v === "") return false;
  if (!(v instanceof Date) && typeof v !== "string" && typeof v !== "number") return false;
  return !isNaN(new Date(v).getTime());
};

/** keeps a valid date as it is (Date or ISO string), otherwise undefined */
const optDate = <T>(v: T): T | undefined => (isValidDate(v) ? v : undefined);

const optString = (v: unknown): string | undefined =>
  typeof v === "string" && v !== "" ? v : undefined;

const isId = (v: unknown): v is UUID => typeof v === "string" && v.length > 0;
/** older versions used numeric ids: keep them (as text) instead of dropping the item */
const toId = (v: unknown): UUID | undefined =>
  isId(v) ? v : typeof v === "number" && Number.isFinite(v) ? (String(v) as UUID) : undefined;

/** apply a patch only if it changes something; otherwise keep the original object */
function patched<T extends object>(obj: T, patch: Partial<Record<keyof T, unknown>>): T {
  const changed = (Object.keys(patch) as (keyof T)[]).some((k) => obj[k] !== patch[k]);
  return changed ? ({ ...obj, ...patch } as T) : obj;
}

export function normalizeCategory(raw: unknown): Category | null {
  const id = isObj(raw) ? toId(raw.id) : undefined;
  if (!isObj(raw) || !id) return null;
  const cat = raw as unknown as Category;
  return patched(cat, {
    id,
    name: typeof raw.name === "string" ? raw.name : String(raw.name ?? ""),
    color: typeof raw.color === "string" && isHexColor(raw.color) ? raw.color : FALLBACK_COLOR,
    emoji: optString(raw.emoji),
    lastSave: optDate(raw.lastSave),
  });
}

const normalizeCategoryList = (raw: unknown): Category[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.map(normalizeCategory).filter((c): c is Category => c !== null);
  return list.length === raw.length && list.every((c, i) => c === raw[i]) ? raw : list;
};

/**
 * @param options.newIdIfMissing give a new id to a task without one (imports);
 *                               otherwise such a task is dropped
 */
export function normalizeTask(raw: unknown, options?: { newIdIfMissing?: boolean }): Task | null {
  if (!isObj(raw)) return null;
  let id: unknown = toId(raw.id);
  if (!id) {
    if (!options?.newIdIfMissing) return null;
    id = generateUUID();
  }
  const task = raw as unknown as Task;
  const lastSave = optDate(raw.lastSave);
  return patched(task, {
    id,
    name: typeof raw.name === "string" ? raw.name : String(raw.name ?? ""),
    done: raw.done === true,
    pinned: raw.pinned === true,
    color: typeof raw.color === "string" && isHexColor(raw.color) ? raw.color : FALLBACK_COLOR,
    date: isValidDate(raw.date) ? raw.date : (lastSave ?? EPOCH),
    description: optString(raw.description),
    emoji: optString(raw.emoji),
    sharedBy: optString(raw.sharedBy),
    deadline: optDate(raw.deadline),
    doneAt: optDate(raw.doneAt),
    lastSave,
    category: normalizeCategoryList(raw.category),
    position: typeof raw.position === "number" && isFinite(raw.position) ? raw.position : undefined,
  });
}

const normalizeTaskList = (raw: unknown): Task[] => {
  if (!Array.isArray(raw)) return [];
  const list = raw.map((t) => normalizeTask(t)).filter((t): t is Task => t !== null);
  return list.length === raw.length && list.every((t, i) => t === raw[i]) ? raw : list;
};

const idList = (raw: unknown): UUID[] => {
  if (!Array.isArray(raw)) return [];
  if (raw.every(isId)) return raw;
  return raw.map(toId).filter((v): v is UUID => v !== undefined);
};

const colorList = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return defaultUser.colorList;
  const ok = (c: unknown) => typeof c === "string" && isHexColor(c);
  return raw.every(ok) ? raw : raw.filter(ok);
};

/** fills missing settings with defaults; a null/undefined value never overrides a default */
function normalizeSettings(raw: unknown, withDefaults: boolean): AppSettings {
  const given = isObj(raw) ? raw : {};
  const defaults = defaultUser.settings as unknown as Record<string, unknown>;
  const fixed: Record<string, unknown> = withDefaults ? { ...defaults } : {};
  let changed = !isObj(raw);
  for (const [k, v] of Object.entries(given)) {
    if (v === null || v === undefined) {
      changed = true;
      continue;
    }
    const def = defaults[k];
    // a value of the wrong type (e.g. a string where a number belongs) falls back to the default
    if (
      (def !== undefined && typeof def !== typeof v) ||
      (typeof v === "number" && !Number.isFinite(v))
    ) {
      changed = true;
      continue;
    }
    fixed[k] = v;
  }
  if (withDefaults && Object.keys(defaults).some((k) => !(k in given))) changed = true;
  return (changed ? fixed : given) as unknown as AppSettings;
}

const DARK_MODES = ["system", "auto", "light", "dark"];

/** The signed-in member's whole data object, always complete and well-typed. */
export function normalizeUser(raw: unknown): User {
  if (!isObj(raw)) return { ...defaultUser, createdAt: new Date() };
  const user = raw as unknown as User;
  return patched(user, {
    name: typeof raw.name === "string" ? raw.name : null,
    createdAt: isValidDate(raw.createdAt) ? raw.createdAt : EPOCH,
    profilePicture: typeof raw.profilePicture === "string" ? raw.profilePicture : null,
    emojisStyle: typeof raw.emojisStyle === "string" ? raw.emojisStyle : defaultUser.emojisStyle,
    tasks: normalizeTaskList(raw.tasks),
    deletedTasks: idList(raw.deletedTasks),
    categories: Array.isArray(raw.categories)
      ? (normalizeCategoryList(raw.categories) ?? [])
      : defaultUser.categories,
    deletedCategories: idList(raw.deletedCategories),
    favoriteCategories: idList(raw.favoriteCategories),
    colorList: colorList(raw.colorList),
    settings: normalizeSettings(raw.settings, true),
    theme: typeof raw.theme === "string" ? raw.theme : defaultUser.theme,
    darkmode: DARK_MODES.includes(raw.darkmode as string) ? raw.darkmode : defaultUser.darkmode,
    lastSyncedAt: optDate(raw.lastSyncedAt),
    prefsUpdatedAt: optDate(raw.prefsUpdatedAt),
  });
}

/**
 * Data read from the cloud: only the fields that are there are checked
 * (a missing field means "the cloud has nothing for it", which the merge handles).
 */
export function normalizeRemote<T extends Partial<User>>(raw: T | null | undefined): T | null {
  if (!isObj(raw)) return null;
  const r = raw as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if ("name" in r) patch.name = typeof r.name === "string" ? r.name : null;
  if ("tasks" in r) patch.tasks = normalizeTaskList(r.tasks);
  if ("deletedTasks" in r) patch.deletedTasks = idList(r.deletedTasks);
  if ("categories" in r) patch.categories = normalizeCategoryList(r.categories) ?? [];
  if ("deletedCategories" in r) patch.deletedCategories = idList(r.deletedCategories);
  if ("favoriteCategories" in r) patch.favoriteCategories = idList(r.favoriteCategories);
  if ("colorList" in r) patch.colorList = colorList(r.colorList);
  if ("settings" in r) patch.settings = normalizeSettings(r.settings, false);
  if ("theme" in r) patch.theme = typeof r.theme === "string" ? r.theme : defaultUser.theme;
  if ("darkmode" in r)
    patch.darkmode = DARK_MODES.includes(r.darkmode as string) ? r.darkmode : defaultUser.darkmode;
  if ("prefsUpdatedAt" in r) patch.prefsUpdatedAt = optDate(r.prefsUpdatedAt);
  return patched(raw, patch as Partial<Record<keyof T, unknown>>);
}
