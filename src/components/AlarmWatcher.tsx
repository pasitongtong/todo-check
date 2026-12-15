import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, Typography } from "@mui/material";
import { AlarmRounded, CheckRounded, SnoozeRounded } from "@mui/icons-material";
import { UserContext } from "../contexts/UserContext";
import { CustomDialogTitle } from "./DialogTitle";
import type { Task, UUID } from "../types/user";
import { setTaskDone } from "../utils/taskDone";
import { getFontColor, showToast } from "../utils";
import { resyncPushSubscription } from "../utils/push";

const CHECK_EVERY = 15_000;
/** deadlines older than this are not announced again when the app opens */
const MAX_AGE = 24 * 60 * 60 * 1000;
const SNOOZE_MINUTES = 10;
const MAX_RINGS = 15;
const STORE_KEY = "alarm-state";

interface AlarmState {
  /** "<taskId>|<deadline ISO>|<kind>" that were already announced */
  fired: string[];
  /** taskId -> time (ms) until the alarm is snoozed */
  snoozed: Record<string, number>;
}

const loadState = (): AlarmState => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return {
      fired: Array.isArray(s?.fired) ? s.fired : [],
      snoozed: s?.snoozed && typeof s.snoozed === "object" && !Array.isArray(s.snoozed) ? s.snoozed : {},
    };
  } catch {
    return { fired: [], snoozed: {} };
  }
};
const saveState = (s: AlarmState) => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...s, fired: s.fired.slice(-500) }));
  } catch {
    /* storage full: alarms still work for this session */
  }
};

// ---- sound (Web Audio, no files needed) ----
let audioCtx: AudioContext | null = null;
const getAudio = () => {
  const Ctx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
};
/** browsers only allow sound after a tap: unlock the audio on the first touch */
const unlockAudio = () => {
  const ctx = getAudio();
  // iOS uses "interrupted" after the app was in the background
  if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
};

function beepPattern() {
  const ctx = getAudio();
  if (!ctx) return;
  if (ctx.state !== "running") ctx.resume().catch(() => {});
  const start = ctx.currentTime + 0.05;
  [0, 0.25, 0.5, 1.0, 1.25, 1.5].forEach((offset, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = i % 3 === 2 ? 1320 : 880;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start + offset);
    osc.stop(start + offset + 0.2);
  });
}

async function systemNotify(title: string, body: string, tag: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const options: NotificationOptions = { body, tag, requireInteraction: true, icon: `${import.meta.env.BASE_URL}logo192.png` };
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options);
  } catch (err) {
    console.error(err);
  }
}

/**
 * Watches deadlines while the app is open.
 * - a reminder a few minutes before the deadline (setting: remindBefore)
 * - an alarm (sound + vibration + dialog) when a deadline passes and the task isn't done
 * Alarms while the app is closed are sent by the server as push notifications.
 */
export const AlarmWatcher = () => {
  const { user, setUser } = useContext(UserContext);
  const [ringing, setRinging] = useState<UUID[]>([]);
  const ringTimer = useRef<number | null>(null);
  const userRef = useRef(user);
  userRef.current = user;

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && unlockAudio();
    window.addEventListener("pointerdown", unlockAudio, { passive: true });
    window.addEventListener("touchstart", unlockAudio, { passive: true });
    window.addEventListener("keydown", unlockAudio);
    document.addEventListener("visibilitychange", onVisible);
    // make sure the server still has this device's push subscription
    resyncPushSubscription().catch(() => {});
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const check = useCallback(() => {
    const { tasks, settings } = userRef.current;
    const now = Date.now();
    const state = loadState();
    const fired = new Set(state.fired);
    const toRing: UUID[] = [];
    let changed = false;

    for (const task of tasks) {
      if (task.done || !task.deadline) continue;
      const deadline = new Date(task.deadline).getTime();
      if (isNaN(deadline)) continue;
      const iso = new Date(deadline).toISOString();
      const before = Math.max(0, settings.remindBefore ?? 10) * 60_000;

      // reminder before the deadline
      const preKey = `${task.id}|${iso}|pre`;
      if (before > 0 && now >= deadline - before && now < deadline && !fired.has(preKey)) {
        fired.add(preKey);
        changed = true;
        const mins = Math.max(1, Math.round((deadline - now) / 60_000));
        const left = mins >= 60 ? `${Math.round(mins / 60)}시간` : `${mins}분`;
        showToast(`⏰ ${left} 뒤 마감: ${task.name}`, { duration: 8000 });
        systemNotify("곧 마감이에요", `${left} 뒤 마감: ${task.name}`, preKey);
      }

      // alarm at the deadline
      const dueKey = `${task.id}|${iso}|due`;
      const snoozedUntil = state.snoozed[task.id] ?? 0;
      if (now >= deadline && now - deadline < MAX_AGE) {
        if (!fired.has(dueKey) || (snoozedUntil && now >= snoozedUntil)) {
          fired.add(dueKey);
          if (snoozedUntil) delete state.snoozed[task.id];
          changed = true;
          toRing.push(task.id);
        }
      }
    }

    if (changed) saveState({ ...state, fired: Array.from(fired) });
    if (toRing.length) {
      setRinging((prev) => Array.from(new Set([...prev, ...toRing])));
      // one notification per task, same tag as the server push so they replace each other
      for (const id of toRing) {
        const t = tasks.find((x) => x.id === id);
        if (!t?.deadline) continue;
        const key = `${t.id}|${new Date(t.deadline).toISOString()}|due`;
        systemNotify("⏰ 마감 시간이 지났어요!", `아직 안 끝났어요: ${t.name}`, key);
      }
    }
  }, []);

  useEffect(() => {
    check();
    const t = setInterval(check, CHECK_EVERY);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  // drop alarms for tasks that were finished or deleted elsewhere
  useEffect(() => {
    setRinging((prev) =>
      prev.filter((id) => user.tasks.some((t) => t.id === id && !t.done)),
    );
  }, [user.tasks]);

  // ring until the dialog is answered
  useEffect(() => {
    if (ringing.length === 0) {
      if (ringTimer.current) window.clearInterval(ringTimer.current);
      ringTimer.current = null;
      return;
    }
    let rings = 0;
    const ring = () => {
      // ring for about a minute, then keep only the dialog open
      if (rings++ >= MAX_RINGS) {
        if (ringTimer.current) window.clearInterval(ringTimer.current);
        ringTimer.current = null;
        return;
      }
      if (userRef.current.settings.alarmSound !== false) beepPattern();
      navigator.vibrate?.([400, 200, 400, 200, 800]);
    };
    ring();
    ringTimer.current = window.setInterval(ring, 4000);
    return () => {
      if (ringTimer.current) window.clearInterval(ringTimer.current);
      ringTimer.current = null;
      navigator.vibrate?.(0);
    };
  }, [ringing.length]);

  const ringingTasks = ringing
    .map((id) => user.tasks.find((t) => t.id === id))
    .filter((t): t is Task => !!t);

  const finishAll = () => {
    setUser((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (ringing.includes(t.id) && !t.done ? setTaskDone(t, true) : t)),
    }));
    showToast("완료로 체크했어요 👍", { type: "success" });
    setRinging([]);
  };

  const snoozeAll = () => {
    const state = loadState();
    const until = Date.now() + SNOOZE_MINUTES * 60_000;
    ringing.forEach((id) => (state.snoozed[id] = until));
    saveState(state);
    showToast(`${SNOOZE_MINUTES}분 뒤에 다시 알려 드릴게요`);
    setRinging([]);
  };

  return (
    <Dialog open={ringingTasks.length > 0} onClose={() => setRinging([])}>
      <CustomDialogTitle
        title="마감 시간이 지났어요!"
        subTitle="아직 끝내지 않은 할일이 있어요"
        icon={<AlarmRounded />}
        onClose={() => setRinging([])}
      />
      <DialogContent>
        {ringingTasks.map((t) => (
          <Box
            key={t.id}
            sx={{
              p: 1.5,
              mb: 1,
              borderRadius: 2,
              bgcolor: t.color,
              color: getFontColor(t.color),
            }}
          >
            <Typography fontWeight={700}>{t.name}</Typography>
            {t.deadline && (
              <Typography variant="caption">
                마감 {new Date(t.deadline).toLocaleString("ko-KR")}
              </Typography>
            )}
          </Box>
        ))}
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button onClick={snoozeAll} startIcon={<SnoozeRounded />}>
          {SNOOZE_MINUTES}분 뒤 다시
        </Button>
        <Button variant="contained" onClick={finishAll} startIcon={<CheckRounded />}>
          완료했어요
        </Button>
      </DialogActions>
    </Dialog>
  );
};
