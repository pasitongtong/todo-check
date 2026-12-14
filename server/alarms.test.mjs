import assert from "node:assert/strict";
import { computeAlarms, localParts } from "./alarms.mjs";

const now = new Date("2026-12-14T12:00:00Z"); // 21:00 KST
const mk = (id, deadline, done = false) => ({ id, name: `task ${id}`, deadline, done });

// due: deadline 5 minutes ago
let r = computeAlarms({ tasks: [mk("a", "2026-12-14T11:55:00Z")], settings: { dailyReminderHour: -1 } }, now);
assert.equal(r.alarms.length, 1);
assert.equal(r.alarms[0].key, "a|2026-12-14T11:55:00.000Z|due");
assert.equal(r.remaining, 1);

// pre: deadline in 8 minutes, remind 10 minutes before
r = computeAlarms({ tasks: [mk("b", "2026-12-14T12:08:00Z")], settings: { remindBefore: 10, dailyReminderHour: -1 } }, now);
assert.equal(r.alarms[0].key, "b|2026-12-14T12:08:00.000Z|pre");
assert.match(r.alarms[0].body, /8분 뒤/);

// pre off
r = computeAlarms({ tasks: [mk("b", "2026-12-14T12:08:00Z")], settings: { remindBefore: 0, dailyReminderHour: -1 } }, now);
assert.equal(r.alarms.length, 0);

// done tasks and very old deadlines are ignored
r = computeAlarms({ tasks: [mk("c", "2026-12-14T11:00:00Z", true), mk("d", "2026-12-13T00:00:00Z")], settings: { dailyReminderHour: -1 } }, now);
assert.equal(r.alarms.length, 0);
assert.equal(r.remaining, 1);

// daily at 21 KST
r = computeAlarms({ tasks: [mk("e")], settings: { dailyReminderHour: 21, timeZone: "Asia/Seoul" } }, now);
assert.equal(r.alarms.length, 1);
assert.equal(r.alarms[0].key, "daily|2026-12-14");
assert.equal(r.alarms[0].title, "남은 할일 1개");
// daily not yet (20 KST)
r = computeAlarms({ tasks: [mk("e")], settings: { dailyReminderHour: 22, timeZone: "Asia/Seoul" } }, now);
assert.equal(r.alarms.length, 0);
// no daily when everything is done
r = computeAlarms({ tasks: [mk("e", undefined, true)], settings: { dailyReminderHour: 21 } }, now);
assert.equal(r.alarms.length, 0);

// bad input does not crash
assert.deepEqual(computeAlarms(null, now).alarms, []);
assert.deepEqual(computeAlarms({ tasks: [null, { deadline: "nope" }] }, now).alarms.length, 1); // daily only (1 undone valid object)
assert.equal(localParts(now, "Bad/Zone").hour, 21);

// pre-reminder a day before still works when the task is added late
r = computeAlarms({ tasks: [mk("f", "2026-12-15T02:00:00Z")], settings: { remindBefore: 1440, dailyReminderHour: -1 } }, now);
assert.equal(r.alarms.length, 1);
assert.match(r.alarms[0].key, /\|pre$/);
// daily 23시, run at 00:30 KST the next day -> still yesterday's reminder
const after = new Date("2026-12-14T15:30:00Z"); // 2026-12-15 00:30 KST
r = computeAlarms({ tasks: [mk("g")], settings: { dailyReminderHour: 23, timeZone: "Asia/Seoul" } }, after);
assert.equal(r.alarms[0].key, "daily|2026-12-14");
// daily 22시, run at 01:59 KST -> in window (since=3? no: 3 is out)
r = computeAlarms({ tasks: [mk("g")], settings: { dailyReminderHour: 22, timeZone: "Asia/Seoul" } }, new Date("2026-12-14T16:59:00Z"));
assert.equal(r.alarms.length, 0);
console.log("alarms tests passed");
