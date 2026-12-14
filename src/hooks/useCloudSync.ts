import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import type { User } from "../types/user";
import {
  cloudSignature,
  mergeWithCloud,
  prefsSignature,
  toCloudData,
  type CloudData,
} from "../utils/cloudSync";

export type CloudStatus = "loading" | "synced" | "saving" | "offline" | "error";

const PUSH_DELAY = 1200;
const PULL_INTERVAL = 60_000;

interface RemoteRow {
  data: Partial<CloudData> | null;
  updatedAt: string | null;
}

async function fetchRemote(uid: string): Promise<RemoteRow> {
  const { data, error } = await supabase
    .from("user_data")
    .select("data, updated_at")
    .eq("user_id", uid)
    .maybeSingle();
  if (error) throw error;
  return {
    data: (data?.data as Partial<CloudData>) ?? null,
    updatedAt: (data?.updated_at as string) ?? null,
  };
}

/**
 * Saves only if nobody else saved since we read (optimistic locking on updated_at).
 * Returns false when another device was faster: the caller reads, merges and tries again.
 */
async function saveRemote(uid: string, data: CloudData, prevUpdatedAt: string | null) {
  const updated_at = new Date().toISOString();
  if (prevUpdatedAt === null) {
    const { error } = await supabase.from("user_data").insert({ user_id: uid, data, updated_at });
    if (error) {
      if (error.code === "23505") return false; // another device created the row first
      throw error;
    }
    return true;
  }
  const { data: rows, error } = await supabase
    .from("user_data")
    .update({ data, updated_at })
    .eq("user_id", uid)
    .eq("updated_at", prevUpdatedAt)
    .select("user_id");
  if (error) throw error;
  return (rows?.length ?? 0) > 0;
}

/**
 * Keeps the user object in sync with the cloud (Supabase table `user_data`).
 * - on start: download and merge
 * - after every local change: merge with the newest cloud copy and upload (debounced)
 * - when the app comes back to the foreground / every minute: download and merge
 */
export function useCloudSync(
  uid: string,
  user: User,
  setUser: React.Dispatch<React.SetStateAction<User>>,
) {
  const [status, setStatus] = useState<CloudStatus>("loading");
  const [ready, setReady] = useState(false);
  const lastSynced = useRef<string>(""); // signature of what the cloud has
  const lastPrefs = useRef<string>(prefsSignature(user));
  const userRef = useRef(user);
  userRef.current = user;
  const busy = useRef<Promise<boolean> | null>(null);

  // remember when preferences change so the newest device wins
  useEffect(() => {
    const sig = prefsSignature(user);
    if (sig !== lastPrefs.current) {
      lastPrefs.current = sig;
      if (ready) setUser((u) => ({ ...u, prefsUpdatedAt: new Date() }));
    }
  }, [user, ready, setUser]);

  /**
   * download, merge, and upload if the merged copy differs from the cloud.
   * Resolves true when this device and the cloud hold the same data afterwards.
   */
  const sync = useCallback(
    async (upload: boolean): Promise<boolean> => {
      // run one sync at a time
      while (busy.current) await busy.current.catch(() => false);
      const run = (async (): Promise<boolean> => {
        if (!navigator.onLine) {
          setStatus("offline");
          return false;
        }
        try {
          if (upload) setStatus("saving");
          for (let attempt = 0; attempt < 4; attempt++) {
            const remote = await fetchRemote(uid);
            const merged = mergeWithCloud(userRef.current, remote.data);
            const mergedData = toCloudData(merged);
            const mergedSig = cloudSignature(mergedData);
            const remoteSig = remote.data ? cloudSignature(remote.data) : "";

            if (mergedSig !== remoteSig) {
              const saved = await saveRemote(uid, mergedData, remote.updatedAt);
              if (!saved) continue; // someone else saved in between: read again
            }
            lastSynced.current = mergedSig;

            if (cloudSignature(toCloudData(userRef.current)) !== mergedSig) {
              lastPrefs.current = prefsSignature(merged);
              // changes made while we were syncing are merged again on the next run
              setUser((current) => mergeWithCloud(current, mergedData));
            }
            setStatus("synced");
            return true;
          }
          throw new Error("sync conflict: too many retries");
        } catch (err) {
          console.error("cloud sync failed", err);
          setStatus(navigator.onLine ? "error" : "offline");
          return false;
        }
      })();
      busy.current = run;
      try {
        return await run;
      } finally {
        busy.current = null;
      }
    },
    [uid, setUser],
  );

  // first download
  useEffect(() => {
    let cancelled = false;
    // don't keep the user waiting on a slow network: the merge also works later
    const fallback = setTimeout(() => !cancelled && setReady(true), 5000);
    sync(false).finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
      clearTimeout(fallback);
    };
  }, [sync]);

  // upload after local changes
  useEffect(() => {
    if (!ready) return;
    const sig = cloudSignature(toCloudData(user));
    if (sig === lastSynced.current) return;
    const t = setTimeout(() => sync(true), PUSH_DELAY);
    return () => clearTimeout(t);
  }, [user, ready, sync]);

  // download when coming back / periodically / back online
  useEffect(() => {
    if (!ready) return;
    const onVisible = () => document.visibilityState === "visible" && sync(false);
    const onOnline = () => sync(false);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const timer = setInterval(() => document.visibilityState === "visible" && sync(false), PULL_INTERVAL);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      clearInterval(timer);
    };
  }, [ready, sync]);

  return { status, ready, syncNow: () => sync(true) };
}
