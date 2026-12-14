// Sends due / reminder / daily push notifications.
// Run every few minutes (GitHub Actions cron). Needs env:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { computeAlarms } from "./alarms.mjs";

// not configured yet (secret key missing): skip quietly instead of failing every 5 minutes
if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.VAPID_PRIVATE_KEY) {
  console.log("reminder not configured yet: set SUPABASE_SERVICE_ROLE_KEY and VAPID_PRIVATE_KEY secrets");
  process.exit(0);
}

const env = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`missing env ${k}`);
  return v;
};

const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || "mailto:admin@example.com",
  env("VAPID_PUBLIC_KEY"),
  env("VAPID_PRIVATE_KEY"),
);

const MAX_PER_USER_PER_RUN = 5;
const MAX_DEVICES_PER_USER = 10;
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^web\.push\.apple\.com$/,
  /^[a-z0-9.-]+\.push\.apple\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9.-]+\.notify\.windows\.com$/,
];

/** only real browser push services (the database checks this too) */
function isTrustedEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}
const APP_URL = process.env.APP_URL || undefined;

async function fetchAll(table, columns) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

/** claim the key; returns false when it was already sent */
async function claim(userId, key) {
  const { data, error } = await supabase
    .from("alarm_log")
    .upsert({ user_id: userId, key }, { onConflict: "user_id,key", ignoreDuplicates: true })
    .select("key");
  if (error) throw error;
  return data.length > 0;
}

/** give the key back so the next run tries again */
async function release(userId, key) {
  await supabase.from("alarm_log").delete().eq("user_id", userId).eq("key", key);
}

async function main() {
  const now = new Date();
  const subs = await fetchAll("push_subscriptions", "endpoint,user_id,subscription");
  if (subs.length === 0) {
    console.log("no subscriptions");
    return;
  }
  const subsByUser = new Map();
  for (const s of subs) {
    if (!isTrustedEndpoint(s.endpoint) || s.subscription?.endpoint !== s.endpoint) continue;
    if (!subsByUser.has(s.user_id)) subsByUser.set(s.user_id, []);
    const list = subsByUser.get(s.user_id);
    if (list.length < MAX_DEVICES_PER_USER) list.push(s);
  }

  const users = [...subsByUser.keys()];
  let sent = 0;
  let removed = 0;
  for (let i = 0; i < users.length; i += 200) {
    const chunk = users.slice(i, i + 200);
    const { data: rows, error } = await supabase
      .from("user_data")
      .select("user_id,data")
      .in("user_id", chunk);
    if (error) throw error;

    for (const row of rows) {
      const { alarms, remaining } = computeAlarms(row.data, now);
      let count = 0;
      for (const alarm of alarms) {
        if (count >= MAX_PER_USER_PER_RUN) break;
        if (!(await claim(row.user_id, alarm.key))) continue;
        count++;
        const payload = JSON.stringify({
          title: alarm.title,
          body: alarm.body,
          tag: alarm.tag,
          count: remaining,
          ...(APP_URL ? { url: APP_URL } : {}),
        });
        let delivered = 0;
        let temporaryFailure = false;
        for (const s of subsByUser.get(row.user_id) || []) {
          try {
            await webpush.sendNotification(s.subscription, payload, {
              TTL: 3600,
              urgency: "high",
              timeout: 10_000,
            });
            sent++;
            delivered++;
          } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 410) {
              await supabase.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
              removed++;
            } else {
              temporaryFailure = true;
              console.error("push failed", err.statusCode, err.body || err.message);
            }
          }
        }
        // nothing arrived because of a temporary error: try again on the next run
        if (delivered === 0 && temporaryFailure) await release(row.user_id, alarm.key);
      }
    }
  }

  // keep the log small
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  await supabase.from("alarm_log").delete().lt("sent_at", monthAgo);

  console.log(`users=${users.length} sent=${sent} removed_subs=${removed}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
