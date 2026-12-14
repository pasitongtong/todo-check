import { useContext, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  Typography,
} from "@mui/material";
import { NotificationsActiveRounded, NotificationsOffRounded } from "@mui/icons-material";
import { UserContext } from "../contexts/UserContext";
import {
  getPushSubscription,
  isIOS,
  isPushSupported,
  isStandalone,
  subscribePush,
  unsubscribePush,
} from "../utils/push";
import { showToast } from "../utils";

type PushState = "on" | "off" | "denied" | "unsupported" | "ios-install" | "checking";

/** Notification / alarm settings (shown on the profile page) */
export const AlarmSettings = () => {
  const { user, setUser } = useContext(UserContext);
  const { settings } = user;
  const [push, setPush] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    if (isIOS() && !isStandalone()) return setPush("ios-install");
    if (!isPushSupported()) return setPush("unsupported");
    if (Notification.permission === "denied") return setPush("denied");
    const sub = await getPushSubscription().catch(() => null);
    setPush(sub && Notification.permission === "granted" ? "on" : "off");
  };

  useEffect(() => {
    refresh();
  }, []);

  // keep the reminder server on this device's time zone
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && settings.timeZone !== tz) {
      setUser((u) => ({ ...u, settings: { ...u.settings, timeZone: tz } }));
    }
  }, [settings.timeZone, setUser]);

  const update = (patch: Partial<typeof settings>) =>
    setUser((u) => ({ ...u, settings: { ...u.settings, ...patch } }));

  const togglePush = async () => {
    setBusy(true);
    try {
      if (push === "on") {
        await unsubscribePush();
        showToast("이 기기의 알림을 껐어요");
      } else {
        const r = await subscribePush();
        if (r === "ok") showToast("알림을 켰어요! 마감이 지나면 알려 드릴게요", { type: "success" });
        else if (r === "denied") showToast("알림 권한이 거부됐어요", { type: "error" });
        else if (r === "unsupported") showToast("이 브라우저는 알림을 지원하지 않아요", { type: "error" });
        else showToast("알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요", { type: "error" });
      }
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  const testAlarm = async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const left = user.tasks.filter((t) => !t.done).length;
      const body = left ? `남은 할일 ${left}개` : "남은 할일이 없어요 🎉";
      if (reg && Notification.permission === "granted") {
        await reg.showNotification("알림 테스트", { body, tag: "test" });
      } else {
        showToast(`알림 테스트: ${body}`);
      }
    } catch {
      showToast("테스트 알림을 띄우지 못했어요", { type: "error" });
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, width: "100%", mt: 2 }}>
      <Typography variant="h6" fontWeight={800}>
        🔔 알림·알람
      </Typography>

      {push === "ios-install" && (
        <Alert severity="info">
          아이폰은 Safari에서 <b>공유 → 홈 화면에 추가</b>로 설치한 뒤 그 아이콘으로 열어야 알림과
          아이콘 숫자를 쓸 수 있어요 (iOS 16.4 이상).
        </Alert>
      )}
      {push === "denied" && (
        <Alert severity="warning">
          알림 권한이 막혀 있어요. 휴대폰 설정 → 앱(브라우저) → 알림에서 허용해 주세요.
        </Alert>
      )}
      {push === "unsupported" && (
        <Alert severity="warning">이 브라우저에서는 푸시 알림을 쓸 수 없어요.</Alert>
      )}

      <Button
        variant={push === "on" ? "outlined" : "contained"}
        onClick={togglePush}
        disabled={busy || push === "checking" || push === "ios-install" || push === "unsupported"}
        startIcon={push === "on" ? <NotificationsOffRounded /> : <NotificationsActiveRounded />}
        sx={{ py: 1.2, borderRadius: 3 }}
        data-testid="push-toggle"
      >
        {push === "on" ? "이 기기 알림 끄기" : "이 기기에서 알림 받기"}
      </Button>
      <Typography variant="caption" sx={{ opacity: 0.7, mt: -1 }}>
        앱을 닫아 둬도 마감 알림이 와요 (서버가 몇 분마다 확인해서 몇 분 늦을 수 있어요).
      </Typography>

      <FormControl fullWidth size="small">
        <InputLabel id="remind-before">마감 전 미리 알림</InputLabel>
        <Select
          labelId="remind-before"
          label="마감 전 미리 알림"
          value={settings.remindBefore ?? 10}
          onChange={(e) => update({ remindBefore: Number(e.target.value) })}
        >
          <MenuItem value={0}>안 받기 (마감 때만)</MenuItem>
          <MenuItem value={10}>10분 전</MenuItem>
          <MenuItem value={30}>30분 전</MenuItem>
          <MenuItem value={60}>1시간 전</MenuItem>
          <MenuItem value={180}>3시간 전</MenuItem>
          <MenuItem value={1440}>하루 전</MenuItem>
        </Select>
      </FormControl>

      <FormControl fullWidth size="small">
        <InputLabel id="daily-hour">매일 남은 할일 알림</InputLabel>
        <Select
          labelId="daily-hour"
          label="매일 남은 할일 알림"
          value={settings.dailyReminderHour ?? 21}
          onChange={(e) => update({ dailyReminderHour: Number(e.target.value) })}
        >
          <MenuItem value={-1}>안 받기</MenuItem>
          {Array.from({ length: 18 }, (_, i) => i + 6).map((h) => (
            <MenuItem key={h} value={h}>
              매일 {h < 12 ? `오전 ${h}` : h === 12 ? "낮 12" : `오후 ${h - 12}`}시
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControlLabel
        control={
          <Switch
            checked={settings.alarmSound !== false}
            onChange={(e) => update({ alarmSound: e.target.checked })}
          />
        }
        label="앱을 보고 있을 때 마감되면 알람 소리"
      />
      <FormControlLabel
        control={
          <Switch
            checked={settings.appBadge}
            onChange={(e) => update({ appBadge: e.target.checked })}
          />
        }
        label="앱 아이콘에 남은 할일 숫자 표시"
      />
      <Button size="small" onClick={testAlarm} sx={{ alignSelf: "flex-start" }}>
        테스트 알림 보내기
      </Button>
    </Box>
  );
};
