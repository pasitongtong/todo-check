import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  CssBaseline,
  InputAdornment,
  IconButton,
  Tab,
  Tabs,
  TextField,
  ThemeProvider,
  Typography,
} from "@mui/material";
import { VisibilityOffRounded, VisibilityRounded } from "@mui/icons-material";
import { createCustomTheme } from "../theme/createTheme";
import { USER_NAME_MAX_LENGTH } from "../constants";
import { isBackendConfigured, loginIdToEmail, supabase } from "../lib/supabase";

const theme = createCustomTheme("#7764E8", "#171D34", "dark");

const ID_PATTERN = /^[a-z0-9._-]{3,20}$/;

function translateError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "아이디 또는 비밀번호가 맞지 않아요.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "이미 사용 중인 아이디예요.";
  if (m.includes("password should be")) return "비밀번호는 6자 이상이어야 해요.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.";
  if (m.includes("failed to fetch") || m.includes("network"))
    return "인터넷 연결을 확인해 주세요.";
  if (m.includes("email not confirmed")) return "가입 확인이 아직 안 됐어요. 관리자에게 문의해 주세요.";
  return message;
}

/** Sign in / sign up screen. Only members can use the app. */
export default function Auth() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const normalizedId = id.trim().toLowerCase();
  const idValid = normalizedId.includes("@")
    ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedId)
    : ID_PATTERN.test(normalizedId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    if (!idValid) {
      setError("아이디는 영문 소문자·숫자 3~20자로 입력해 주세요.");
      return;
    }
    if (password.length < 6) {
      setError("비밀번호는 6자 이상이어야 해요.");
      return;
    }
    if (mode === "signup") {
      if (password !== password2) {
        setError("비밀번호 확인이 일치하지 않아요.");
        return;
      }
      if (!name.trim()) {
        setError("이름(별명)을 입력해 주세요.");
        return;
      }
    }
    setBusy(true);
    try {
      const email = loginIdToEmail(normalizedId);
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { name: name.trim(), login_id: normalizedId } },
        });
        if (error) throw error;
        // Supabase answers a duplicate sign-up with an empty identities list
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          throw new Error("already registered");
        }
        if (!data.session) {
          setInfo("가입 신청이 접수됐어요. 확인 후 로그인할 수 있어요.");
          setMode("login");
        }
      }
    } catch (err) {
      setError(translateError(err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: 2,
          background: "linear-gradient(160deg, #171D34 0%, #2a2350 100%)",
        }}
      >
        <Box
          component="form"
          onSubmit={submit}
          sx={{
            width: "100%",
            maxWidth: 380,
            p: 3,
            borderRadius: 4,
            bgcolor: "rgba(255,255,255,0.06)",
            backdropFilter: "blur(12px)",
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <Box sx={{ textAlign: "center" }}>
            <img
              src={`${import.meta.env.BASE_URL}logo192.png`}
              alt=""
              width={64}
              height={64}
              style={{ borderRadius: 16 }}
            />
            <Typography variant="h5" fontWeight={800} mt={1}>
              할일 체크
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.7 }}>
              오늘 할 일, 남은 일, 해낸 일을 한눈에
            </Typography>
          </Box>

          <Tabs
            value={mode}
            onChange={(_, v) => {
              setMode(v);
              setError("");
              setInfo("");
            }}
            variant="fullWidth"
          >
            <Tab value="login" label="로그인" />
            <Tab value="signup" label="회원가입" />
          </Tabs>

          {!isBackendConfigured && (
            <Alert severity="warning">서버 주소가 설정되지 않았어요 (.env 확인).</Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {info && <Alert severity="success">{info}</Alert>}

          <TextField
            label="아이디"
            value={id}
            onChange={(e) => setId(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            inputProps={{ "data-testid": "login-id" }}
            helperText={mode === "signup" ? "영문 소문자·숫자 3~20자" : undefined}
            error={id.length > 0 && !idValid}
            required
          />
          {mode === "signup" && (
            <TextField
              label="이름(별명)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              inputProps={{ maxLength: USER_NAME_MAX_LENGTH, "data-testid": "signup-name" }}
              required
            />
          )}
          <TextField
            label="비밀번호"
            type={showPw ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            inputProps={{ "data-testid": "login-pw" }}
            helperText={mode === "signup" ? "6자 이상" : undefined}
            required
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="비밀번호 보기"
                    edge="end"
                  >
                    {showPw ? <VisibilityOffRounded /> : <VisibilityRounded />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          {mode === "signup" && (
            <TextField
              label="비밀번호 확인"
              type={showPw ? "text" : "password"}
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              inputProps={{ "data-testid": "signup-pw2" }}
              required
            />
          )}

          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={busy}
            sx={{ py: 1.4, borderRadius: 3, fontWeight: 700 }}
          >
            {busy ? <CircularProgress size={24} /> : mode === "login" ? "로그인" : "가입하기"}
          </Button>
          <Typography variant="caption" sx={{ opacity: 0.6, textAlign: "center" }}>
            비밀번호를 잊으면 관리자에게 초기화를 요청해 주세요.
          </Typography>
        </Box>
      </Box>
    </ThemeProvider>
  );
}
