import { Dialog, DialogActions, DialogContent } from "@mui/material";
import { CustomDialogTitle } from "./DialogTitle";
import { DialogBtn } from "../styles";
import { Logout } from "@mui/icons-material";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useCloud } from "../contexts/UserProvider";
import toast from "react-hot-toast";
import { deleteProfilePictureFromDB, showToast } from "../utils";
import { unsubscribePush } from "../utils/push";

interface LogoutDialogProps {
  open: boolean;
  onClose: () => void;
}

export function LogoutDialog({ open, onClose }: LogoutDialogProps) {
  const { syncNow } = useCloud();
  const n = useNavigate();
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  const close = () => {
    setUnsaved(false);
    onClose();
  };

  const handleLogout = async (force = false) => {
    setBusy(true);
    try {
      // save the newest changes before leaving
      const saved = force ? true : await syncNow();
      if (!saved && !force) {
        setUnsaved(true);
        return;
      }
      await unsubscribePush().catch(() => {});
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      await deleteProfilePictureFromDB().catch(() => {});
      await navigator.clearAppBadge?.().catch(() => {});
      n("/", { replace: true });
      // the app (and its toaster) closes on sign-out: clear toasts so none pops up after the next login
      toast.dismiss();
      await supabase.auth.signOut({ scope: "local" });
      // the data stays in the cloud; remove everything this member left on the device
      try {
        if (uid) localStorage.removeItem(`user:${uid}`);
        localStorage.removeItem("alarm-state");
        sessionStorage.clear();
      } catch {
        /* storage blocked */
      }
    } catch (err) {
      console.error(err);
      showToast("로그아웃 중 오류가 났어요", { type: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={close}>
      <CustomDialogTitle title="로그아웃" onClose={close} icon={<Logout />} />
      <DialogContent>
        {unsaved ? (
          <>
            <b>아직 서버에 저장되지 않은 내용이 있어요.</b> (인터넷 연결 확인)
            <br />
            지금 로그아웃하면 이 기기에서 바꾼 내용이 사라질 수 있어요.
          </>
        ) : (
          <>로그아웃할까요? 할일은 서버에 저장돼 있어서 다시 로그인하면 그대로 볼 수 있어요.</>
        )}
      </DialogContent>
      <DialogActions>
        <DialogBtn onClick={close}>취소</DialogBtn>
        {unsaved ? (
          <DialogBtn onClick={() => handleLogout(true)} color="error" disabled={busy}>
            그래도 로그아웃
          </DialogBtn>
        ) : (
          <DialogBtn onClick={() => handleLogout()} color="error" disabled={busy}>
            <Logout /> &nbsp; 로그아웃
          </DialogBtn>
        )}
      </DialogActions>
    </Dialog>
  );
}
