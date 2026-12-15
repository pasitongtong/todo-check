import { Box, Divider, FormGroup, FormLabel, Link, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import baner from "../../../assets/baner.webp";
import { Inventory2Rounded } from "@mui/icons-material";
import { systemInfo } from "../../../utils";

export default function AboutTab() {
  const [storageUsage, setStorageUsage] = useState<number | undefined>(undefined);

  useEffect(() => {
    const getStorageUsage = async () => {
      if (!navigator.storage?.estimate) return; // not supported here
      try {
        const storageUsage = await navigator.storage.estimate();
        setStorageUsage(storageUsage.usage);
      } catch {
        /* ignore */
      }
    };
    getStorageUsage();
  }, []);

  return (
    <>
      <Typography variant="body1" sx={{ mb: 2 }}>
        📝 React.js와 MUI로 만든 간단한 할일 앱이에요. 링크로 할일 공유하기, WebRTC를 이용한 P2P
        동기화, 테마 꾸미기, 프로그레시브 웹 앱(PWA)으로 오프라인 사용 등 다양한 기능을 갖추고 있어요.
      </Typography>
      <img src={baner} style={{ width: "100%", height: "auto" }} alt="할일 체크 스크린샷" />
      <Typography variant="caption" sx={{ display: "block", mt: 2 }}>
        만든 사람: <Link href="https://github.com/maciekt07">maciekt07</Link> <br />
        GitHub에서 프로젝트 둘러보기:{" "}
        <Link href="https://github.com/maciekt07/TodoApp" target="_blank" rel="noopener noreferrer">
          Todo App 저장소
        </Link>
      </Typography>
      {storageUsage !== undefined && storageUsage !== 0 && (
        <>
          <Divider sx={{ my: 1 }} />
          <FormGroup>
            <FormLabel sx={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Inventory2Rounded sx={{ fontSize: "18px" }} />
              저장 공간 사용량
            </FormLabel>
            <Box sx={{ mt: "2px" }}>
              {storageUsage ? `${(storageUsage / 1024 / 1024).toFixed(2)} MB` : "0 MB"}
              {systemInfo.os === "iOS" && " / 50 MB"}
            </Box>
          </FormGroup>
        </>
      )}
    </>
  );
}
