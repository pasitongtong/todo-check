import { supabase } from "../lib/supabase";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export const isPushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** iPhone/iPad only allow push for apps added to the home screen */
export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) return reg;
  // wait a little for the service worker to install on the first visit
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
  ]);
}

export async function getPushSubscription(): Promise<PushSubscription | null> {
  const reg = await getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Ask for permission, subscribe this device and store the subscription on the server */
export async function subscribePush(): Promise<"ok" | "denied" | "unsupported" | "error"> {
  if (!isPushSupported() || !VAPID_PUBLIC_KEY) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const reg = await getRegistration();
  if (!reg) return "unsupported";
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) return "error";
    const newSub = () =>
      reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    const existing = await reg.pushManager.getSubscription();
    let sub = existing ?? (await newSub());
    let created = !existing;
    let { error } = await saveSubscription(sub, uid);
    if (error && isRlsError(error)) {
      // an old subscription of another login on this device: replace it with a fresh one
      await sub.unsubscribe().catch(() => {});
      sub = await newSub();
      created = true;
      ({ error } = await saveSubscription(sub, uid));
    }
    if (error) {
      // don't leave a subscription the server doesn't know (the button would say "on")
      if (created) await sub.unsubscribe().catch(() => {});
      throw error;
    }
    window.dispatchEvent(new Event("push-permission-changed"));
    return "ok";
  } catch (err) {
    console.error("push subscribe failed", err);
    return "error";
  }
}

export async function unsubscribePush(): Promise<void> {
  const sub = await getPushSubscription();
  if (!sub) return;
  try {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  } finally {
    // always end the browser subscription, so nobody else's alarms reach this device
    await sub.unsubscribe().catch(() => {});
  }
}

async function saveSubscription(sub: PushSubscription, uid: string) {
  return supabase.from("push_subscriptions").upsert({
    endpoint: sub.endpoint,
    user_id: uid,
    subscription: sub.toJSON(),
    user_agent: navigator.userAgent.slice(0, 200),
    updated_at: new Date().toISOString(),
  });
}

/**
 * Called after login: if this device already has notification permission and a subscription,
 * make sure the server knows it (it may have been removed or belong to a previous login).
 */
export async function resyncPushSubscription(): Promise<void> {
  if (!navigator.onLine || !isPushSupported() || Notification.permission !== "granted") return;
  const sub = await getPushSubscription().catch(() => null);
  if (!sub) return;
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return;
  const { error } = await saveSubscription(sub, uid);
  // only when the row belongs to another member (RLS): a leftover from an earlier login.
  // network/server errors keep the subscription; we try again next time.
  if (error && isRlsError(error)) {
    await sub.unsubscribe().catch(() => {});
  }
}

const isRlsError = (error: { code?: string; message?: string }) =>
  error.code === "42501" || /row-level security/i.test(error.message || "");
