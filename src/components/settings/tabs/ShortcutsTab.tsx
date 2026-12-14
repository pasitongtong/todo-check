import { systemInfo } from "../../../utils";
import ShortcutItem from "../ShortcutItem";

export default function ShortcutsTab() {
  const cmdOrCtrl = systemInfo.isAppleDevice ? "Cmd" : "Ctrl";

  return (
    <>
      <ShortcutItem
        name="빠른 내보내기"
        description="모든 할일을 저장하고 JSON 파일로 내려받아요"
        keys={[cmdOrCtrl, "S"]}
      />
      <ShortcutItem name="빠른 검색" description="검색창으로 바로 이동해요" keys={[cmdOrCtrl, "/"]} />
      <ShortcutItem
        name="할일 인쇄"
        description="지금 보이는 할일 목록을 인쇄해요"
        keys={[cmdOrCtrl, "P"]}
      />
      <ShortcutItem
        name="테마 전환"
        description="라이트 모드와 다크 모드를 바꿔요"
        keys={[cmdOrCtrl, "Shift", "L"]}
      />
      {/* <ShortcutItem
        name="Toggle Sidebar"
        description="Open or close the sidebar"
        keys={[cmdOrCtrl, "B"]}
      /> */}
    </>
  );
}
