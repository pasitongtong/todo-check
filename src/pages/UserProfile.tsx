import {
  Alert,
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  Divider,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useContext, useEffect, useState } from "react";
import styled from "@emotion/styled";
import {
  AddAPhotoRounded,
  Delete,
  LinkRounded,
  Logout,
  SaveRounded,
  Settings,
  TodayRounded,
  UploadRounded,
} from "@mui/icons-material";
import { PFP_MAX_SIZE, PROFILE_PICTURE_MAX_LENGTH, USER_NAME_MAX_LENGTH } from "../constants";
import { CustomDialogTitle, LogoutDialog, TopBar } from "../components";
import { AlarmSettings } from "../components/AlarmSettings";
import { useAuth } from "../contexts/AuthContext";
import { emailToLoginId } from "../lib/supabase";
import { DialogBtn, fadeIn, UserAvatar, VisuallyHiddenInput } from "../styles";
import { UserContext } from "../contexts/UserContext";
import { timeAgo, getFontColor, showToast } from "../utils";
import { safeFormat } from "../utils/taskDone";
import {
  initDB,
  saveProfilePictureInDB,
  deleteProfilePictureFromDB,
  validateImageFile,
  fileToBase64,
  getProfilePictureFromDB,
  optimizeProfilePicture,
  ALLOWED_PFP_TYPES,
} from "../utils/profilePictureStorage";
import { ColorPalette } from "../theme/themeConfig";

// TODO: move this to settings dialog
const UserProfile = () => {
  const { user, setUser } = useContext(UserContext);
  const { name, profilePicture, createdAt } = user;
  const { session } = useAuth();
  const loginId = emailToLoginId(session?.user.email);
  const [userName, setUserName] = useState<string>("");
  const [profilePictureURL, setProfilePictureURL] = useState<string>("");
  const [openChangeImage, setOpenChangeImage] = useState<boolean>(false);
  const [openLogoutDialog, setOpenLogoutDialog] = useState<boolean>(false);
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [showBrokenPfpAlert, setShowBrokenPfpAlert] = useState(false);

  useEffect(() => {
    document.title = `할일 체크 - 내 정보 ${name ? `(${name})` : ""}`;
  }, [name]);

  useEffect(() => {
    const loadAvatar = async () => {
      const src = await getProfilePictureFromDB(profilePicture);
      setAvatarSrc(src);
    };

    loadAvatar();
  }, [profilePicture]);

  useEffect(() => {
    setShowBrokenPfpAlert(false);

    const timer = setTimeout(() => {
      setShowBrokenPfpAlert(true);
    }, 1500);

    return () => clearTimeout(timer);
  }, [avatarSrc, profilePicture]);

  useEffect(() => {
    // Initialize IndexedDB
    initDB().catch((error) => {
      console.error("Error initializing IndexedDB:", error);
    });
  }, []);

  const handleSaveName = () => {
    if (userName.trim() && userName.length <= USER_NAME_MAX_LENGTH && userName !== name) {
      setUser({ ...user, name: userName });
      showToast("이름을 변경했어요");
      setUserName("");
    }
  };

  const handleOpenImageDialog = () => {
    setOpenChangeImage(true);
  };
  const handleCloseImageDialog = () => {
    setOpenChangeImage(false);
    setProfilePictureURL("");
  };

  const handleSaveImageLink = () => {
    if (
      profilePictureURL.length <= PROFILE_PICTURE_MAX_LENGTH &&
      profilePictureURL.startsWith("https://")
    ) {
      if (user.profilePicture && user.profilePicture.startsWith("LOCAL_FILE_")) {
        handleDeleteImage(() => {
          setUser((prevUser) => ({
            ...prevUser,
            profilePicture: profilePictureURL,
          }));
          setProfilePictureURL("");
          handleCloseImageDialog();
          showToast("링크로 프로필 사진을 바꿨어요.");
        });
      } else {
        setUser((prevUser) => ({
          ...prevUser,
          profilePicture: profilePictureURL,
        }));
        setProfilePictureURL("");
        handleCloseImageDialog();
        showToast("링크로 프로필 사진을 바꿨어요.");
      }
    } else {
      showToast("프로필 사진 주소가 올바르지 않아요.", { type: "error" });
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const error = validateImageFile(file);
    if (error) {
      showToast(error, { type: "error" });
      return;
    }

    try {
      const originalSize = file.size;
      // crop image to square first
      const croppedBlob = await optimizeProfilePicture(file);
      const croppedFile = new File([croppedBlob], file.name, { type: croppedBlob.type });

      const base64 = await fileToBase64(croppedFile);
      const newId = await saveProfilePictureInDB(base64);

      setUser((prevUser) => ({
        ...prevUser,
        profilePicture: newId,
      }));

      handleCloseImageDialog();

      const formatBytes = (bytes: number): string => {
        const units = ["byte", "kilobyte", "megabyte"] as const;
        const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
        const value = bytes / 1024 ** i;

        return new Intl.NumberFormat("ko-KR", {
          style: "unit",
          unit: units[i],
          maximumFractionDigits: 1,
        }).format(value);
      };

      // calculate actual byte size including the header
      const base64Size = new TextEncoder().encode(base64).length;

      const compressionPercent = Number(((1 - base64Size / originalSize) * 100).toFixed(1));

      showToast(
        compressionPercent > 10 ? (
          <>
            <strong>프로필 사진을 올렸어요.</strong>
            <br />
            용량 압축: <b style={{ whiteSpace: "nowrap" }}>
              {formatBytes(originalSize)}
            </b> → <b style={{ whiteSpace: "nowrap" }}>{formatBytes(base64Size)}</b> (
            {compressionPercent}% 줄었어요)
          </>
        ) : (
          "프로필 사진을 올렸어요."
        ),
        { duration: 7000 },
      );
    } catch (error) {
      console.error("Error uploading file:", error);
      showToast("프로필 사진을 올리지 못했어요.", { type: "error" });
    }
  };

  const handleDeleteImage = async (callback?: () => void) => {
    try {
      await deleteProfilePictureFromDB();
      setUser((prevUser) => ({ ...prevUser, profilePicture: null }));
    } catch (error) {
      console.error("Error deleting profile picture:", error);
      showToast("프로필 사진을 삭제하지 못했어요.", { type: "error" });
    } finally {
      callback?.();
    }
  };

  return (
    <>
      <TopBar title="내 정보" />
      <Container glow={user.settings.enableGlow}>
        <Tooltip title="앱 설정">
          <IconButton
            onClick={() => (window.location.hash = "#settings")}
            aria-label="설정"
            size="large"
            sx={{
              position: "absolute",
              top: "24px",
              right: "24px",
            }}
          >
            <Settings fontSize="large" />
          </IconButton>
        </Tooltip>
        <Tooltip title={profilePicture ? "프로필 사진 변경" : "프로필 사진 추가"}>
          <Badge
            overlap="circular"
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            badgeContent={
              <Avatar
                onClick={handleOpenImageDialog}
                tabIndex={0}
                role="button"
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleOpenImageDialog();
                  }
                }}
                sx={{
                  background: "#9c9c9c81",
                  backdropFilter: "blur(10px)",
                  cursor: "pointer",
                }}
              >
                <AddAPhotoRounded />
              </Avatar>
            }
          >
            <UserAvatar
              onClick={handleOpenImageDialog}
              src={avatarSrc || undefined}
              hasimage={profilePicture !== null}
              style={{ cursor: "pointer" }}
              size="96px"
            >
              {name ? name[0].toUpperCase() : undefined}
            </UserAvatar>
          </Badge>
        </Tooltip>
        {showBrokenPfpAlert &&
          (!avatarSrc || !avatarSrc.startsWith("data:")) &&
          profilePicture?.startsWith("LOCAL_FILE") && (
            <BrokenPfpAlert severity="warning" variant="outlined">
              프로필 사진이 깨졌을 수 있어요. 사진을 삭제해 보세요.
            </BrokenPfpAlert>
          )}
        <UserName translate={name ? "no" : "yes"}>{name || "사용자"}</UserName>
        <Typography variant="body2" sx={{ opacity: 0.7 }}>
          아이디: {loginId}
        </Typography>
        <Tooltip
          title={safeFormat(
            new Intl.DateTimeFormat("ko-KR", { dateStyle: "full", timeStyle: "medium" }),
            createdAt,
          )}
        >
          <CreatedAtDate>
            <TodayRounded fontSize="small" />
            &nbsp;가입 {timeAgo(createdAt)}
          </CreatedAtDate>
        </Tooltip>

        <TextField
          sx={{ width: "100%", maxWidth: "300px", marginTop: "8px" }}
          label={name === null ? "이름 추가" : "이름 변경"}
          value={userName}
          onChange={(e) => setUserName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSaveName()}
          error={userName.length > USER_NAME_MAX_LENGTH || (userName === name && name !== "")}
          helperText={
            userName.length > USER_NAME_MAX_LENGTH
              ? `이름은 ${USER_NAME_MAX_LENGTH}자를 넘을 수 없어요`
              : userName.length > 0 && userName !== name
                ? `${userName.length}/${USER_NAME_MAX_LENGTH}`
                : userName === name && name !== ""
                  ? "지금 이름과 같아요."
                  : ""
          }
          autoComplete="given-name"
        />

        <SaveBtn
          onClick={handleSaveName}
          disabled={!userName.trim() || userName.length > USER_NAME_MAX_LENGTH || userName === name}
        >
          이름 저장
        </SaveBtn>
        <Button
          color="error"
          variant="outlined"
          sx={{ p: "12px 20px", borderRadius: "14px", marginTop: "8px" }}
          onClick={() => setOpenLogoutDialog(true)}
        >
          <Logout />
          &nbsp; 로그아웃
        </Button>
        <AlarmSettings />
      </Container>
      <Dialog open={openChangeImage} onClose={handleCloseImageDialog}>
        <CustomDialogTitle
          title="프로필 사진"
          subTitle="프로필 사진을 바꾸거나 삭제해요"
          onClose={handleCloseImageDialog}
          icon={<AddAPhotoRounded />}
        />
        <DialogContent>
          <TextField
            label="프로필 사진 링크"
            placeholder="프로필 사진 링크를 입력하세요..."
            sx={{ my: "8px", width: "100%" }}
            value={profilePictureURL}
            onChange={(e) => {
              setProfilePictureURL(e.target.value);
            }}
            onKeyDown={(e) => e.key === "Enter" && handleSaveImageLink()}
            error={profilePictureURL.length > PROFILE_PICTURE_MAX_LENGTH}
            helperText={
              profilePictureURL.length > PROFILE_PICTURE_MAX_LENGTH
                ? `주소가 너무 길어요 (최대 ${PROFILE_PICTURE_MAX_LENGTH}자)`
                : ""
            }
            autoComplete="url"
            type="url"
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <LinkRounded />
                  </InputAdornment>
                ),
              },
            }}
          />

          <StyledDivider>
            <span style={{ opacity: 0.8 }}>또는</span>
          </StyledDivider>

          <Button
            component="label"
            variant="contained"
            role={undefined}
            tabIndex={-1}
            fullWidth
            sx={{ my: "8px" }}
          >
            <UploadRounded /> &nbsp; 파일에서 올리기
            <VisuallyHiddenInput accept="image/*" type="file" onChange={handleFileUpload} />
          </Button>

          <Typography sx={{ opacity: 0.6, textAlign: "center", fontSize: "14px" }}>
            {ALLOWED_PFP_TYPES.map((type) => type.replace("image/", "").toUpperCase()).join(", ")}{" "}
            ·{" "}
            {new Intl.NumberFormat("en-US", {
              style: "unit",
              unit: "megabyte",
              maximumFractionDigits: 2,
            }).format(PFP_MAX_SIZE / (1024 * 1024))}{" "}
            이하
          </Typography>

          {profilePicture !== null && (
            <>
              <Divider sx={{ my: "12px" }} />
              <Button
                fullWidth
                onClick={() => {
                  handleDeleteImage(() => {
                    setUser((prevUser) => ({ ...prevUser, profilePicture: null }));
                    handleCloseImageDialog();
                    showToast("프로필 사진을 삭제했어요.");
                  });
                }}
                color="error"
                variant="outlined"
                sx={{ my: "8px" }}
              >
                <Delete /> &nbsp; 프로필 사진 삭제
              </Button>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <DialogBtn onClick={handleCloseImageDialog}>취소</DialogBtn>
          <DialogBtn
            disabled={
              profilePictureURL.length > PROFILE_PICTURE_MAX_LENGTH ||
              !profilePictureURL.startsWith("https://")
            }
            onClick={handleSaveImageLink}
          >
            <SaveRounded /> &nbsp; 저장
          </DialogBtn>
        </DialogActions>
      </Dialog>
      <LogoutDialog open={openLogoutDialog} onClose={() => setOpenLogoutDialog(false)} />
    </>
  );
};

export default UserProfile;

const Container = styled.div<{ glow: boolean }>`
  margin: 0 auto;
  max-width: 400px;
  padding: 64px 38px;
  border-radius: 48px;
  background: ${({ theme }) => (theme.darkmode ? "#383838" : "#f5f5f5")};
  color: ${({ theme }) => (theme.darkmode ? ColorPalette.fontLight : ColorPalette.fontDark)};
  transition:
    border 0.3s,
    box-shadow 0.3s;
  border: 4px solid ${({ theme }) => theme.primary};
  box-shadow: ${({ glow, theme }) => (glow ? `0 0 72px -1px ${theme.primary}bf` : "none")};
  display: flex;
  gap: 14px;
  flex-direction: column;
  align-items: center;
  position: relative;
  width: calc(100% - 24px);
  box-sizing: border-box;
  margin: 8px auto 32px;
  @media (max-width: 520px) {
    padding: 48px 20px;
    border-radius: 32px;
  }
`;

const SaveBtn = styled(Button)`
  width: 100%;
  max-width: 300px;
  font-weight: 600;
  border: none;
  background: ${({ theme }) => theme.primary};
  color: ${({ theme }) => getFontColor(theme.primary)};
  font-size: 18px;
  padding: 14px;
  border-radius: 16px;
  cursor: pointer;
  text-transform: capitalize;
  transition:
    background 0.3s,
    color 0.3s;
  &:hover {
    background: ${({ theme }) => theme.primary};
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.7;
    color: white;
  }
`;

const UserName = styled.span`
  font-size: 20px;
  font-weight: 500;
`;

const CreatedAtDate = styled.span`
  display: flex;
  align-items: center;
  font-style: italic;
  font-weight: 400;
  opacity: 0.8;
  margin-top: -8px;
  margin-bottom: 2px;
  // fix for browser translate
  & font {
    margin: 0 1px;
  }
`;

const StyledDivider = styled(Divider)`
  &::before,
  &::after {
    border-color: ${({ theme }) => (theme.darkmode ? "#ffffff83" : "#00000083")};
  }
`;

const BrokenPfpAlert = styled(Alert)`
  margin: 0;
  max-width: 260px;
  font-size: 0.7rem;
  padding: 0 8px;
  align-items: center;
  animation: ${fadeIn} 0.5s ease-in;
`;
