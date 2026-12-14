import { systemInfo } from "../../../utils";
import CustomSwitch from "../CustomSwitch";

export default function GeneralTab() {
  return (
    <>
      <CustomSwitch
        settingKey="enableCategories"
        header="카테고리 사용"
        text="카테고리로 할일을 정리할 수 있어요."
      />
      <CustomSwitch
        settingKey="appBadge"
        header="앱 배지"
        text="앱 아이콘에 아직 끝내지 않은 할일 개수를 배지로 보여 줘요."
        disabled={!systemInfo.isPWA || !("setAppBadge" in navigator)}
        disabledReason="앱을 PWA로 설치하고, 브라우저가 이 기능을 지원해야 쓸 수 있어요."
      />
      <CustomSwitch
        settingKey="doneToBottom"
        header="완료한 할일은 아래로"
        text="완료한 할일을 목록 맨 아래로 옮겨서 남은 할일이 더 잘 보이게 해요."
      />
      <CustomSwitch
        settingKey="showProgressBar"
        header="진행률 막대 보기"
        text="화면 위쪽에 진행률 막대를 보여 줘서 얼마나 끝냈는지 한눈에 볼 수 있어요."
      />
    </>
  );
}
