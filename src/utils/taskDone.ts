import type { Task } from "../types/user";

/** Returns the task with its done state changed, recording when it was finished. */
export function setTaskDone(task: Task, done: boolean): Task {
  const now = new Date();
  return { ...task, done, doneAt: done ? now : undefined, lastSave: now };
}

/** Date to show in the calendar for a finished task (older tasks have no doneAt) */
export function getDoneDate(task: Task): Date | null {
  if (!task.done) return null;
  const d = task.doneAt ?? task.lastSave;
  return d ? new Date(d) : null;
}

export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
