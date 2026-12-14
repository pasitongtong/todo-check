import {
  EmojiEmotionsRounded,
  InfoRounded,
  KeyboardCommandKeyRounded,
  PaletteRounded,
  RecordVoiceOverRounded,
  SettingsRounded,
} from "@mui/icons-material";
import {
  Box,
  CircularProgress,
  Dialog,
  DialogContent,
  Divider,
  Tabs,
  useTheme,
} from "@mui/material";
import {
  JSX,
  lazy,
  LazyExoticComponent,
  ReactElement,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { CustomDialogTitle, TabGroupProvider } from "..";
import { UserContext } from "../../contexts/UserContext";
import { useResponsiveDisplay } from "../../hooks/useResponsiveDisplay";
import { showToast } from "../../utils";
import {
  CloseButton,
  CloseButtonContainer,
  StyledTab,
  StyledTabPanel,
  TabHeading,
} from "./settings.styled";

const settingsTabs: {
  slug: string;
  label: string;
  heading?: string;
  icon: ReactElement;
  Component: LazyExoticComponent<() => JSX.Element>;
}[] = [
  {
    slug: "Appearance",
    label: "화면",
    heading: "화면 설정",
    icon: <PaletteRounded />,
    Component: lazy(() => import("./tabs/AppearanceTab")),
  },
  {
    slug: "General",
    label: "일반",
    heading: "일반 설정",
    icon: <SettingsRounded />,
    Component: lazy(() => import("./tabs/GeneralTab")),
  },
  {
    slug: "Emoji",
    label: "이모지",
    heading: "이모지 설정",
    icon: <EmojiEmotionsRounded />,
    Component: lazy(() => import("./tabs/EmojiTab")),
  },
  {
    slug: "ReadAloud",
    label: "소리 내어 읽기",
    heading: "소리 내어 읽기 설정",
    icon: <RecordVoiceOverRounded />,
    Component: lazy(() => import("./tabs/ReadAloudTab")),
  },
  {
    slug: "Shortcuts",
    label: "단축키",
    heading: "키보드 단축키",
    icon: <KeyboardCommandKeyRounded />,
    Component: lazy(() => import("./tabs/ShortcutsTab")),
  },
  {
    slug: "About",
    label: "앱 정보",
    heading: "앱 정보",
    icon: <InfoRounded />,
    Component: lazy(() => import("./tabs/AboutTab")),
  },
];

// hash routing utils
const createTabSlug = (label: string): string => label.replace(/\s+/g, "");

const navigateToTab = (tabIndex: number): void => {
  const tabSlug = createTabSlug(settingsTabs[tabIndex].slug);
  window.location.hash = `#settings/${tabSlug}`;
};

const replaceWithTab = (tabIndex: number): void => {
  const tabSlug = createTabSlug(settingsTabs[tabIndex].slug);
  history.replaceState(
    null,
    "",
    `${window.location.pathname}${window.location.search}#settings/${tabSlug}`,
  );
};

const isSettingsHash = (hash: string): boolean => /^#settings(\/.*)?$/.test(hash);

interface SettingsProps {
  open: boolean;
  onClose: () => void;
  handleOpen: () => void;
}

export const SettingsDialog = ({ open, onClose, handleOpen }: SettingsProps) => {
  const { user } = useContext(UserContext);
  const [tabValue, setTabValue] = useState<number>(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const navigate = useNavigate();
  const isMobile = useResponsiveDisplay();
  const muiTheme = useTheme();

  const handleDialogClose = useCallback(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    onClose();
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [onClose]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
    navigateToTab(newValue);
    // reset scroll instantly for new tab
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: 0 });
    });
  };

  // validate tab
  const handleHashChange = useCallback(() => {
    const hash = window.location.hash;

    if (!isSettingsHash(hash)) {
      onClose();
      return;
    }

    if (hash === "#settings" || hash === "#settings/") {
      replaceWithTab(0);
      setTabValue(0);
      return;
    }

    const match = hash.match(/^#settings\/(\w+)/);
    if (!match) return -1;

    const slug = match[1];
    const tabIndex = settingsTabs.findIndex((tab) => createTabSlug(tab.slug) === slug);

    if (tabIndex !== -1) {
      setTabValue(tabIndex);
    } else {
      const invalidSlug = hash.match(/^#settings\/(\w+)/)?.[1];
      if (invalidSlug) {
        showToast(`"${invalidSlug}" 설정 탭을 찾을 수 없어요. 기본 탭으로 이동할게요.`, {
          type: "warning",
        });
        replaceWithTab(0);
        setTabValue(0);
      }
    }
  }, [onClose]);

  const handleHashOpen = useCallback(() => {
    if (window.location.hash.startsWith("#settings")) {
      handleOpen();
    }
  }, [handleOpen]);

  useEffect(() => {
    const onHashChange = () => {
      handleHashChange();
      handleHashOpen();
    };

    onHashChange();

    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [handleHashChange, handleHashOpen]);

  useEffect(() => {
    if (open) {
      const hash = window.location.hash;
      if (!isSettingsHash(hash)) {
        navigateToTab(0);
      }
    }
  }, [open]);

  // theme color management
  useEffect(() => {
    const themeColorMeta = document.querySelector("meta[name=theme-color]");
    const defaultThemeColor = muiTheme.palette.secondary.main;

    if (themeColorMeta) {
      // ensure this runs after App.tsx useEffect to override theme-color
      setTimeout(() => {
        if (open) {
          themeColorMeta.setAttribute(
            "content",
            muiTheme.palette.mode === "dark" ? "#383838" : "#ffffff",
          );
        } else {
          themeColorMeta.setAttribute("content", defaultThemeColor);
        }
      }, 10);
    }
  }, [muiTheme.palette.mode, muiTheme.palette.secondary.main, open, user.theme, user.darkmode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        handleDialogClose();
        navigate("/");
        setTimeout(async () => {
          // ensure all emojis are loaded before printing
          await Promise.all(
            Array.from(
              document.querySelectorAll<HTMLImageElement>("img.epr-emoji-img[loading='lazy']"),
            ).map((img) =>
              img.complete
                ? Promise.resolve()
                : new Promise<void>((resolve) => {
                    const preloader = new Image();
                    preloader.src = img.src;
                    preloader.onload = () => resolve();
                    preloader.onerror = () => resolve();
                  }),
            ),
          );
          window.print();
        }, 500);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate, handleDialogClose]);

  return (
    <Dialog
      open={open}
      onClose={handleDialogClose}
      maxWidth="md"
      fullWidth
      fullScreen={isMobile}
      slotProps={{
        paper: {
          style: {
            padding: isMobile ? "12px 0" : "12px",
            borderRadius: isMobile ? 0 : "24px",
            minWidth: "400px",
            maxHeight: isMobile ? undefined : "500px",
            overflow: "hidden",
          },
        },
      }}
    >
      <CustomDialogTitle
        icon={<SettingsRounded />}
        title="설정"
        subTitle="설정과 환경을 관리해요"
        onClose={handleDialogClose}
        removeDivider
      />
      <Divider sx={{ mb: 2 }} />
      <DialogContent sx={{ display: "flex", minHeight: 400, m: 0, p: 0, overflow: "hidden" }}>
        <Tabs
          orientation="vertical"
          value={tabValue}
          onChange={handleTabChange}
          variant="scrollable"
          aria-label="설정 탭"
          sx={{
            borderRight: 1,
            borderColor: "divider",
          }}
        >
          {settingsTabs.map((tab, index) => (
            <StyledTab
              icon={tab.icon}
              label={tab.label}
              key={index}
              {...a11yProps(index)}
              onClick={() => {
                if (index === tabValue) {
                  scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            />
          ))}
        </Tabs>
        <Box
          className="customScrollbar"
          ref={scrollRef}
          sx={{ flex: 1, p: 0, m: isMobile ? "0 12px" : "0 20px 0 20px", overflowY: "auto" }}
        >
          <TabGroupProvider value={tabValue} name="settings">
            {settingsTabs.map((tab, index) => (
              <StyledTabPanel index={index} key={index}>
                {tabValue === index && (
                  <Suspense
                    fallback={
                      <Box
                        display="flex"
                        alignItems="center"
                        justifyContent="center"
                        minHeight={isMobile ? 150 : 400}
                      >
                        <CircularProgress size={48} />
                      </Box>
                    }
                  >
                    <TabHeading>{tab.heading ?? tab.label}</TabHeading>
                    <tab.Component />
                  </Suspense>
                )}
              </StyledTabPanel>
            ))}
          </TabGroupProvider>
        </Box>
      </DialogContent>
      {isMobile && (
        <CloseButtonContainer>
          <CloseButton variant="contained" onClick={handleDialogClose}>
            닫기
          </CloseButton>
        </CloseButtonContainer>
      )}
    </Dialog>
  );
};

function a11yProps(index: number) {
  return {
    id: `vertical-tab-${index}`,
    "aria-controls": `vertical-tabpanel-${index}`,
  };
}
