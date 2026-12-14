import { useContext, useState } from "react";
import CustomRadioGroup from "../CustomRadioGroup";
import {
  SectionDescription,
  SectionHeading,
  StyledMenuItem,
  StyledSelect,
} from "../settings.styled";
import { UserContext } from "../../../contexts/UserContext";
import {
  BrightnessAutoRounded,
  DarkModeRounded,
  ExpandMoreRounded,
  LightModeRounded,
  MotionPhotosAutoRounded,
  MotionPhotosOffRounded,
  PersonalVideoRounded,
} from "@mui/icons-material";
import type { DarkModeOptions, ReduceMotionOption } from "../../../types/user";
import { SelectChangeEvent } from "@mui/material";
import { OPTION_ICON_SIZE } from "../settingsConstants";
import type { OptionItem } from "../settingsTypes";
import CustomSwitch from "../CustomSwitch";
import { useSystemTheme } from "../../../hooks/useSystemTheme";
import { Themes } from "../../../theme/createTheme";
import { ColorElement } from "../../../styles";

const darkModeOptions: OptionItem<DarkModeOptions>[] = [
  {
    label: "자동",
    value: "auto",
    icon: <BrightnessAutoRounded sx={{ fontSize: OPTION_ICON_SIZE }} />,
  },
  {
    label: "시스템",
    value: "system",
    icon: <PersonalVideoRounded sx={{ fontSize: OPTION_ICON_SIZE }} />,
  },
  {
    label: "라이트",
    value: "light",
    icon: <LightModeRounded sx={{ fontSize: OPTION_ICON_SIZE }} />,
  },
  {
    label: "다크",
    value: "dark",
    icon: <DarkModeRounded sx={{ fontSize: OPTION_ICON_SIZE }} />,
  },
];

const reduceMotionOptions: OptionItem<ReduceMotionOption>[] = [
  {
    label: "시스템",
    value: "system",
    icon: <PersonalVideoRounded sx={{ fontSize: OPTION_ICON_SIZE }} />,
  },
  {
    label: "항상",
    value: "on",
    icon: <MotionPhotosOffRounded sx={{ fontSize: OPTION_ICON_SIZE }} />,
  },
  {
    label: "사용 안 함",
    value: "off",
    icon: <MotionPhotosAutoRounded sx={{ fontSize: OPTION_ICON_SIZE }} />,
  },
];

export default function AppearanceTab() {
  const { user, setUser } = useContext(UserContext);
  const [darkModeValue, setDarkModeValue] = useState<DarkModeOptions>(() => user.darkmode);
  const [reduceMotionValue, setReduceMotionValue] = useState<ReduceMotionOption>(
    () => user.settings.reduceMotion,
  );
  const systemTheme = useSystemTheme();

  const disableTransitions = () => {
    // if (!prefersReducedMotion) return;
    const root = document.documentElement; // <html>
    root.classList.add("no-transition");

    requestAnimationFrame(() => {
      root.classList.remove("no-transition");
    });
  };

  const handleAppThemeChange = (event: SelectChangeEvent<unknown>) => {
    disableTransitions();
    const selectedTheme = event.target.value as string;
    setUser((prevUser) => ({
      ...prevUser,
      theme: selectedTheme,
    }));
  };

  return (
    <>
      <SectionHeading>다크 모드</SectionHeading>
      <CustomRadioGroup
        options={darkModeOptions}
        value={darkModeValue}
        onChange={(val) => {
          disableTransitions();
          setDarkModeValue(val);
          setUser((prevUser) => ({
            ...prevUser,
            darkmode: val,
          }));
        }}
      />
      <SectionHeading>테마 선택</SectionHeading>
      <StyledSelect
        value={user.theme}
        onChange={handleAppThemeChange}
        IconComponent={ExpandMoreRounded}
      >
        <StyledMenuItem value="system">
          <PersonalVideoRounded />
          &nbsp; 시스템 ({systemTheme === "dark" ? Themes[0].name : Themes[1].name})
        </StyledMenuItem>
        {Themes.map((theme) => (
          <StyledMenuItem key={theme.name} value={theme.name}>
            <ColorElement
              tabIndex={-1}
              clr={theme.MuiTheme.palette.primary.main}
              secondClr={theme.MuiTheme.palette.secondary.main}
              aria-label={`테마 변경 - ${theme.name}`}
              size="24px"
              disableHover
            />
            &nbsp;
            {theme.name}
          </StyledMenuItem>
        ))}
      </StyledSelect>
      <SectionHeading>움직임 줄이기</SectionHeading>
      <SectionDescription>
        애니메이션과 전환 효과를 줄여 화면을 더 차분하게 보여 줘요.
      </SectionDescription>
      <CustomRadioGroup
        options={reduceMotionOptions}
        value={reduceMotionValue}
        onChange={(val) => {
          setReduceMotionValue(val);
          setUser((prevUser) => ({
            ...prevUser,
            settings: {
              ...prevUser.settings,
              reduceMotion: val,
            },
          }));
        }}
      />
      <CustomSwitch
        settingKey="enableGlow"
        header="빛나는 효과 사용"
        text="할일에 은은한 빛 효과를 더해 더 잘 보이게 해요."
      />
    </>
  );
}
