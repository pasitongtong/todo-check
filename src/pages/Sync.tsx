import styled from "@emotion/styled";
import {
  AccessTimeRounded,
  DevicesRounded,
  QrCodeRounded,
  QrCodeScannerRounded,
  RestartAltRounded,
  SyncProblemRounded,
  WifiOffRounded,
  WifiTetheringRounded,
} from "@mui/icons-material";
import {
  Alert,
  AlertTitle,
  Button,
  CircularProgress,
  Container,
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { useContext, useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";
import { TopBar } from "../components";
import QRCodeScannerDialog from "../components/QRCodeScannerDialog";
import { UserContext } from "../contexts/UserContext";
import { useResponsiveDisplay } from "../hooks/useResponsiveDisplay";
import { usePeerSync } from "../hooks/usePeerSync";
import type { OtherDataSyncOption, SyncStatus } from "../types/sync";
import { getFontColor, showToast, timeAgo } from "../utils";
import { safeFormat } from "../utils/taskDone";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import DisabledThemeProvider from "../contexts/DisabledThemeProvider";

export default function Sync() {
  const { user } = useContext(UserContext);

  const isMobile = useResponsiveDisplay();
  const isOnline = useOnlineStatus();
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);

  const {
    mode,
    setMode,
    hostPeerId,
    syncStatus,
    startHost,
    connectToHost,
    otherDataSyncOption,
    setOtherDataSyncOption,
    otherDataSource,
    resetAll,
  } = usePeerSync();

  const otherDataSyncOptionRef = useRef(otherDataSyncOption);

  useEffect(() => {
    otherDataSyncOptionRef.current = otherDataSyncOption;
  }, [otherDataSyncOption]);

  useEffect(() => {
    document.title = "할일 체크 - 데이터 동기화";
  }, []);

  const handleScan = (text: string | null) => {
    if (!text) return;
    setScannerOpen(false);
    try {
      const scannedId = text.trim();
      setMode("scan");
      connectToHost(scannedId);
    } catch (err) {
      showToast("QR 코드를 스캔하지 못했어요", { type: "error" });
      console.error("Error scanning QR Code:", err);
    }
  };

  const getOtherDataSourceLabel = (src: OtherDataSyncOption | null) => {
    if (!src) return null;

    if (src === "this_device") {
      return mode === "display" ? "이 기기" : "호스트 기기";
    }

    if (src === "other_device") {
      return mode === "display" ? "다른 기기" : "이 기기";
    }

    return null;
  };

  return (
    <>
      <TopBar title="데이터 동기화" />
      <MainContainer>
        {!mode && (
          <>
            <FeatureDescription>
              <DevicesRounded sx={{ fontSize: 40, color: (theme) => theme.palette.primary.main }} />
              <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
                기기 간 데이터 동기화
              </Typography>
              <Typography variant="body1" sx={{ mb: 2, opacity: 0.9 }}>
                QR 코드 한 번만 스캔하면 P2P 연결로 할일, 카테고리 등 데이터를 기기 간에 안전하게
                옮길 수 있어요. 외부 서버에 데이터를 저장하거나 처리하지 않아요.
              </Typography>
              {user.lastSyncedAt && (
                <Tooltip
                  title={safeFormat(
                    new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "medium" }),
                    user.lastSyncedAt,
                  )}
                  placement="top"
                >
                  <LastSyncedText>
                    <AccessTimeRounded /> &nbsp; 마지막 동기화 {timeAgo(new Date(user.lastSyncedAt))}
                  </LastSyncedText>
                </Tooltip>
              )}
              {!isOnline && (
                <Alert icon={<WifiOffRounded />} severity="error" sx={{ textAlign: "left", mt: 4 }}>
                  <AlertTitle>오프라인</AlertTitle>
                  오프라인 상태예요. P2P 동기화를 시작하려면 두 기기 모두 온라인이어야 해요.
                </Alert>
              )}
            </FeatureDescription>
            <ModeSelectionContainer>
              <DisabledThemeProvider>
                <SyncButton
                  variant="contained"
                  disabled={!isOnline}
                  onClick={() => {
                    setOtherDataSyncOption("this_device");
                    setMode("display");
                    startHost();
                  }}
                  startIcon={<QrCodeRounded />}
                >
                  QR 코드 보여주기
                </SyncButton>
                <SyncButton
                  variant="outlined"
                  disabled={!isOnline}
                  onClick={() => {
                    setScannerOpen(true);
                  }}
                  startIcon={<QrCodeScannerRounded />}
                >
                  QR 코드 스캔
                </SyncButton>
              </DisabledThemeProvider>
            </ModeSelectionContainer>
          </>
        )}

        {mode === "display" && (
          <StyledPaper>
            <ModeHeader>
              <WifiTetheringRounded /> 호스트 모드
            </ModeHeader>
            {hostPeerId ? (
              isSeverity(syncStatus.severity, "success") ? (
                <SyncSuccessScreen
                  syncStatus={syncStatus}
                  otherDataSource={otherDataSource}
                  getOtherDataSourceLabel={getOtherDataSourceLabel}
                  resetAll={resetAll}
                />
              ) : (
                <Stack spacing={2} alignItems="center">
                  <QRCode
                    value={hostPeerId}
                    size={300}
                    style={{ backgroundColor: "white", borderRadius: "8px", padding: "8px" }}
                  />
                  <QRCodeLabel>다른 기기로 이 QR 코드를 스캔하면 데이터가 동기화돼요</QRCodeLabel>
                  <FormControl>
                    <StyledFormLabel id="sync-radio-buttons-group-label">
                      앱 설정 및 기타 데이터 동기화
                    </StyledFormLabel>
                    <RadioGroup
                      row={!isMobile}
                      aria-labelledby="sync-radio-buttons-group-label"
                      name="row-radio-buttons-group"
                      value={otherDataSyncOption}
                      onChange={(e) =>
                        setOtherDataSyncOption(e.target.value as OtherDataSyncOption)
                      }
                    >
                      <StyledFormControlLabel
                        value="this_device"
                        control={<Radio />}
                        label="이 기기"
                      />
                      <StyledFormControlLabel
                        value="other_device"
                        control={<Radio />}
                        label="다른 기기"
                      />
                      <StyledFormControlLabel
                        value="no_sync"
                        control={<Radio />}
                        label="동기화 안 함"
                      />
                    </RadioGroup>
                  </FormControl>
                  <Typography
                    sx={{
                      opacity: 0.8,
                      color: (theme) => (theme.palette.mode === "dark" ? "#ffffff" : "#000000"),
                    }}
                  >
                    할일과 카테고리는 자동으로 동기화돼요.
                  </Typography>
                  <SyncStatusAlert syncStatus={syncStatus} />
                  <SyncButton
                    variant="outlined"
                    onClick={resetAll}
                    color={isSeverity(syncStatus.severity, "error") ? "error" : "primary"}
                  >
                    {isSeverity(syncStatus.severity, "error") ? (
                      "다시 시도"
                    ) : (
                      <>
                        <RestartAltRounded /> &nbsp; 초기화
                      </>
                    )}
                  </SyncButton>
                </Stack>
              )
            ) : (
              <LoadingContainer>
                <CircularProgress size={24} />
                <LoadingText>준비 중...</LoadingText>
              </LoadingContainer>
            )}
          </StyledPaper>
        )}

        {mode === "scan" && (
          <StyledPaper>
            <ModeHeader>
              <QrCodeScannerRounded /> 스캔 모드
            </ModeHeader>
            {isSeverity(syncStatus.severity, "success") ? (
              <SyncSuccessScreen
                syncStatus={syncStatus}
                otherDataSource={otherDataSource}
                getOtherDataSourceLabel={getOtherDataSourceLabel}
                resetAll={resetAll}
              />
            ) : (
              <Stack spacing={2} alignItems="center">
                <SyncStatusAlert syncStatus={syncStatus} />
                {(syncStatus.message === "상대 기기에 연결하는 중..." ||
                  syncStatus.message === "연결됐어요. 내 데이터를 보내는 중...") && (
                  <LoadingContainer>
                    <CircularProgress size={24} />
                    <LoadingText>{syncStatus.message}</LoadingText>
                  </LoadingContainer>
                )}
                <SyncButton
                  variant="outlined"
                  onClick={resetAll}
                  color={isSeverity(syncStatus.severity, "error") ? "error" : "primary"}
                >
                  {isSeverity(syncStatus.severity, "error") ? (
                    "다시 시도"
                  ) : (
                    <>
                      <RestartAltRounded /> &nbsp; 초기화
                    </>
                  )}
                </SyncButton>
              </Stack>
            )}
          </StyledPaper>
        )}

        <QRCodeScannerDialog
          subTitle="QR 코드를 스캔해서 동기화하세요."
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={(result) => {
            if (result && result[0]?.rawValue) handleScan(result[0].rawValue);
          }}
          onError={(err) => {
            console.error("QR scan error:", err);
            showToast("QR 코드 스캔 중 오류가 났어요.", { type: "error" });
            setScannerOpen(false);
          }}
        />
      </MainContainer>
    </>
  );
}
export function SyncSuccessScreen({
  syncStatus,
  otherDataSource,
  getOtherDataSourceLabel,
  resetAll,
}: {
  syncStatus: SyncStatus;
  otherDataSource: OtherDataSyncOption | null;
  getOtherDataSourceLabel: (src: OtherDataSyncOption | null) => string | null;
  resetAll: () => void;
}) {
  return (
    <Stack spacing={2} alignItems="center">
      <StyledAlert severity={syncStatus.severity} icon={undefined}>
        <b>동기화 완료</b>
        <div>{syncStatus.message || "대기 중"}</div>
      </StyledAlert>
      {otherDataSource && (
        <Typography
          sx={{
            fontSize: 12,
            opacity: 0.8,
            color: (theme) => (theme.palette.mode === "dark" ? "#ffffff" : "#000000"),
          }}
        >
          {otherDataSource === "no_sync" ? (
            "설정 및 기타 데이터는 동기화하지 않았어요."
          ) : (
            <>
              설정 및 기타 데이터를 <b>{getOtherDataSourceLabel(otherDataSource)}</b>에서 가져왔어요.
            </>
          )}
        </Typography>
      )}
      <SyncButton
        variant="outlined"
        onClick={resetAll}
        color={syncStatus.severity === "success" ? "success" : "primary"}
      >
        완료
      </SyncButton>
    </Stack>
  );
}

function SyncStatusAlert({ syncStatus }: { syncStatus: SyncStatus }) {
  return (
    <StyledAlert
      severity={syncStatus.severity}
      //@ts-expect-error it works
      color={isSeverity(syncStatus.severity, "info") ? "primary" : undefined}
      icon={
        syncStatus.severity === "error" || syncStatus.severity === "warning" ? (
          <SyncProblemRounded />
        ) : undefined
      }
    >
      <AlertTitle>
        {syncStatus.severity === "error"
          ? "오류"
          : syncStatus.severity === "warning"
            ? "경고"
            : "상태"}
      </AlertTitle>
      {syncStatus.message || "대기 중"}
    </StyledAlert>
  );
}

function isSeverity<T extends SyncStatus["severity"]>(
  sev: SyncStatus["severity"],
  value: T,
): sev is T {
  return sev === value;
}

const MainContainer = styled(Container)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 32px;
  padding: 20px;
  max-width: 600px !important;
`;

const FeatureDescription = styled.div`
  text-align: center;
  margin-bottom: 16px;
`;

const ModeHeader = styled.h5`
  color: ${({ theme }) => (theme.darkmode ? "#ffffff" : "#000000")};
  font-weight: 600;
  font-size: 1.4rem;
  text-align: center;
  margin: 0;
  margin-bottom: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
`;

const LastSyncedText = styled(Typography)`
  color: ${({ theme }) => getFontColor(theme.secondary)};
  opacity: 0.9;
  font-size: 0.9rem;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const ModeSelectionContainer = styled.div`
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  justify-content: center;
`;

const StyledPaper = styled.div`
  padding: 24px;
  border-radius: 24px;
  background: ${({ theme }) => (theme.darkmode ? "#1f1f1f" : "#ffffff")};
  width: 100%;
  text-align: center;
`;

const QRCodeLabel = styled(Typography)`
  font-weight: 600;
  max-width: 310px;
  margin: 0;
  color: ${({ theme }) => (theme.darkmode ? "#ffffff" : "#000000")};
`;

const LoadingContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin: 20px 0;
`;

const SyncButton = styled(Button)`
  padding: 12px 24px;
  border-radius: 14px;
  font-weight: 600;
  min-width: 180px;
`;

const StyledAlert = styled(Alert)`
  width: 100%;
  max-width: 400px;
  text-align: left;
  & .MuiAlert-message {
    width: 100%;
  }
  @media (max-width: 768px) {
    max-width: 350px;
  }
`;

const LoadingText = styled(Typography)`
  color: ${({ theme }) => (theme.darkmode ? "#ffffff" : "#000000")};
`;

const StyledFormLabel = styled(FormLabel)`
  color: ${({ theme }) => (theme.darkmode ? "#ffffff" : "#000000")};
  opacity: 0.8;
  &.Mui-focused {
    color: ${({ theme }) => (theme.darkmode ? "#ffffff" : "#000000")};
  }
`;

const StyledFormControlLabel = styled(FormControlLabel)`
  color: ${({ theme }) => (theme.darkmode ? "#ffffff" : "#000000")};
`;
