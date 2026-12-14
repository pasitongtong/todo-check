// Pure alarm logic (no network) so it can be tested.

/** Alarms older than this are not sent any more (the server may have been down) */
export const LATE_LIMIT_MS = 6 * 60 * 60 * 1000;
/** the daily reminder may be sent up to this many hours after the chosen hour */
export const DAILY_WINDOW_HOURS = 3;

/** date + hour in a time zone, e.g. { date: "2026-12-14", hour: 21 } */
export function localParts(now, timeZone) {
  let tz = timeZone;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
  } catch {
    tz = "Asia/Seoul";
  }
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

function fmtTime(date, timeZone) {
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: timeZone || "Asia/Seoul",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

/**
 * Works out which notifications a member should get right now.
 * Each alarm has a unique key; the caller sends it only if the key was never sent before.
 * @returns {{key: string, title: string, body: string, tag: string}[]}
 */
export function computeAlarms(data, now = new Date()) {
  const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const settings = data?.settings || {};
  const tz = settings.timeZone || "Asia/Seoul";
  const before = Math.max(0, Number(settings.remindBefore ?? 10)) * 60_000;
  const t = now.getTime();
  const alarms = [];
  const undone = tasks.filter((x) => x && !x.done);

  for (const task of undone) {
    if (!task.deadline) continue;
    const dl = new Date(task.deadline).getTime();
    if (isNaN(dl)) continue;
    const iso = new Date(dl).toISOString();
    const name = String(task.name || "할일").slice(0, 80);

    if (t >= dl && t - dl < LATE_LIMIT_MS) {
      const key = `${task.id}|${iso}|due`;
      alarms.push({
        key,
        tag: key,
        title: "⏰ 마감 시간이 지났어요!",
        body: `아직 안 끝났어요: ${name} (마감 ${fmtTime(new Date(dl), tz)})`,
      });
    } else if (before > 0 && t >= dl - before && t < dl) {
      const key = `${task.id}|${iso}|pre`;
      const mins = Math.max(1, Math.round((dl - t) / 60_000));
      const left = mins >= 60 ? `${Math.round(mins / 60)}시간` : `${mins}분`;
      alarms.push({
        key,
        tag: key,
        title: "곧 마감이에요",
        body: `${left} 뒤 마감: ${name}`,
      });
    }
  }

  const hour = Number(settings.dailyReminderHour ?? 21);
  if (Number.isInteger(hour) && hour >= 0 && hour <= 23 && undone.length > 0) {
    const local = localParts(now, tz);
    // hours since the chosen time, wrapping past midnight (23시 설정 + 00:30 실행 = 1)
    const since = (local.hour - hour + 24) % 24;
    if (since < DAILY_WINDOW_HOURS) {
      // after midnight the reminder still belongs to the day it was meant for
      // previous calendar day (pure date math, safe with daylight saving)
      const [yy, mm, dd] = local.date.split("-").map(Number);
      const day =
        since > local.hour
          ? new Date(Date.UTC(yy, mm - 1, dd - 1)).toISOString().slice(0, 10)
          : local.date;
      const key = `daily|${day}`;
      const names = undone
        .slice(0, 3)
        .map((x) => String(x.name || "").slice(0, 30))
        .join(", ");
      alarms.push({
        key,
        tag: "daily",
        title: `남은 할일 ${undone.length}개`,
        body: `${names}${undone.length > 3 ? " 외" : ""} — 오늘 안에 끝내 볼까요?`,
      });
    }
  }

  return { alarms, remaining: undone.length };
}
