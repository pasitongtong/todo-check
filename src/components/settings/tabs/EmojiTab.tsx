import { Emoji, EmojiStyle } from "emoji-picker-react";
import CustomRadioGroup from "../CustomRadioGroup";
import { SectionDescription, SectionHeading } from "../settings.styled";
import { useOnlineStatus } from "../../../hooks/useOnlineStatus";
import { useContext, useEffect, useState } from "react";
import { UserContext } from "../../../contexts/UserContext";
import { DeleteRounded, WifiOffRounded } from "@mui/icons-material";
import { Alert, AlertTitle, Button } from "@mui/material";
import CustomSwitch from "../CustomSwitch";
import { showToast } from "../../../utils";
import type { OptionItem } from "../settingsTypes";
import { OPTION_ICON_SIZE } from "../settingsConstants";

const emojiStyles: OptionItem<EmojiStyle>[] = [
  { label: "Apple", value: EmojiStyle.APPLE },
  { label: "Facebook", value: EmojiStyle.FACEBOOK },
  { label: "Discord", value: EmojiStyle.TWITTER },
  { label: "Google", value: EmojiStyle.GOOGLE },
  { label: "기본(기기)", value: EmojiStyle.NATIVE },
].map(({ label, value }) => ({
  label,
  value,
  icon: <Emoji emojiStyle={value} unified="1f60e" size={OPTION_ICON_SIZE} />,
}));

const offlineDisabledEmojiStyles = emojiStyles
  .map((option) => option.value)
  .filter((value) => value !== EmojiStyle.NATIVE);

export default function EmojiTab() {
  const { user, setUser } = useContext(UserContext);
  const [emojiStyleValue, setEmojiStyleValue] = useState<EmojiStyle>(user.emojisStyle);
  const [hasEmojiData, setHasEmojiData] = useState<boolean>(
    !!localStorage.getItem("epr_suggested"),
  );

  const isOnline = useOnlineStatus();
  // update local state when user settings change (e.g. after P2P sync)
  useEffect(() => {
    setEmojiStyleValue(user.emojisStyle);
  }, [user.darkmode, user.emojisStyle]);

  return (
    <>
      <SectionHeading>이모지 스타일</SectionHeading>
      <CustomRadioGroup
        options={emojiStyles}
        value={emojiStyleValue}
        onChange={(val) => {
          setEmojiStyleValue(val);
          setUser((prevUser) => ({
            ...prevUser,
            emojisStyle: val,
          }));
        }}
        disabledOptions={isOnline ? [] : offlineDisabledEmojiStyles}
      />

      {!isOnline && (
        <Alert severity="warning" sx={{ mt: "8px" }} icon={<WifiOffRounded />}>
          <AlertTitle>오프라인 모드</AlertTitle>
          지금 오프라인 상태예요. 기기 기본이 아닌 이모지 스타일은 불러오지 못할 수 있어요.
        </Alert>
      )}
      <CustomSwitch
        settingKey="simpleEmojiPicker"
        header="간단한 이모지 선택기"
        text="최근 사용한 이모지만 보여 줘서 더 빨리 열려요."
        disabled={!hasEmojiData}
        disabledReason="최근 사용한 이모지가 없어요."
      />
      <SectionHeading>이모지 데이터</SectionHeading>
      <SectionDescription>최근 사용한 이모지 기록을 지워요</SectionDescription>
      <Button
        variant="contained"
        color="error"
        onClick={() => {
          localStorage.removeItem("epr_suggested");
          showToast("이모지 데이터를 지웠어요.");
          setHasEmojiData(false);
          if (user.settings.simpleEmojiPicker) {
            setUser((prev) => ({
              ...prev,
              settings: { ...prev.settings, simpleEmojiPicker: false },
            }));
          }
        }}
      >
        <DeleteRounded /> &nbsp; 이모지 데이터 지우기
      </Button>
    </>
  );
}
