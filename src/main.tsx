import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import { BrowserRouter } from "react-router-dom";
import { initColors } from "ntc-ts";
import { ORIGINAL_COLORS } from "ntc-ts";
import { UserContextProvider } from "./contexts/UserProvider.tsx";
import { registerSW } from "virtual:pwa-register";
import { showToast } from "./utils/showToast.tsx";
import { updatePrompt } from "./utils/updatePrompt.tsx";
import { CircularProgress } from "@mui/material";
import toast from "react-hot-toast";
import { TaskProvider } from "./contexts/TaskProvider.tsx";
import { AuthProvider, useAuth } from "./contexts/AuthContext.tsx";
import { Loading } from "./components/Loading.tsx";
import { lazy, Suspense } from "react";

const AuthPage = lazy(() => import("./pages/Auth.tsx"));

/** Only signed-in members get the app; everyone else sees the login screen. */
function Root() {
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  if (!session) {
    return (
      <Suspense fallback={<Loading />}>
        <AuthPage />
      </Suspense>
    );
  }
  const meta = session.user.user_metadata as { name?: string } | undefined;
  return (
    // key: switching accounts remounts everything with that member's data
    <UserContextProvider key={session.user.id} uid={session.user.id} displayName={meta?.name}>
      <TaskProvider>
        <App />
      </TaskProvider>
    </UserContextProvider>
  );
}

// initialize ntc colors
initColors(ORIGINAL_COLORS);

// storage can be blocked (strict privacy settings): never let that stop the app from starting
const readStore = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const writeStore = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
};

const offlinePreparationCount = parseInt(
  // prevent toast from showing infinitely on older versions of the app
  readStore("offlinePreparationCount") || "0",
  10,
);

if (
  offlinePreparationCount < 3 &&
  !readStore("initialCachingComplete") &&
  process.env.NODE_ENV !== "development"
) {
  showToast("오프라인 사용 준비 중...", {
    duration: Infinity,
    type: "blank",
    id: "initial-offline-preparation",
    icon: <CircularProgress size={20} thickness={4} />,
  });

  writeStore("offlinePreparationCount", (offlinePreparationCount + 1).toString());
}

// Show a prompt to update the app when a new version is available
registerSW({
  onRegistered(r) {
    if (r) {
      updatePrompt(r);
    }
  },
  onOfflineReady() {
    toast.dismiss("initial-offline-preparation");

    if (!readStore("initialCachingComplete")) {
      showToast("이제 오프라인에서도 쓸 수 있어요.", { type: "success" });
      writeStore("initialCachingComplete", "true");
    }
  },
});

// Listen for the `SKIP_WAITING` message and reload the page when the new SW takes over
navigator.serviceWorker?.addEventListener("controllerchange", () => {
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
    <AuthProvider>
      <Root />
    </AuthProvider>
  </BrowserRouter>,
);
