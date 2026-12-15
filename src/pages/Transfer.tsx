import { useCallback, useContext, useEffect, useRef, useState } from "react";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import { TopBar } from "../components";
import { Category, Task, UUID } from "../types/user";
import Typography from "@mui/material/Typography";
import { Emoji } from "emoji-picker-react";
import {
  FileDownload,
  FileUpload,
  IntegrationInstructionsRounded,
  Link as LinkIcon,
  PhonelinkRounded,
  QrCodeScannerRounded,
} from "@mui/icons-material";
import { exportTasksToJson, generateUUID, isHexColor, showToast, systemInfo } from "../utils";
import { normalizeTask } from "../utils/normalizeUser";
import { Tooltip } from "@mui/material";
import {
  CATEGORY_NAME_MAX_LENGTH,
  DESCRIPTION_MAX_LENGTH,
  TASK_NAME_MAX_LENGTH,
} from "../constants";
import { UserContext } from "../contexts/UserContext";
import { useStorageState } from "../hooks/useStorageState";
import {
  DropZone,
  ListContent,
  ManagementButton,
  ManagementButtonsContainer,
  ManagementContainer,
  ManagementHeader,
  TaskManagementContainer,
  VisuallyHiddenInput,
} from "../styles";
import { Link, useNavigate } from "react-router-dom";
import QRCodeScannerDialog from "../components/QRCodeScannerDialog";

/** true only for links to this app (same origin), e.g. shared task links */
function isOwnAppUrl(text: string): boolean {
  try {
    return new URL(text).origin === window.location.origin;
  } catch {
    return false;
  }
}

const Transfer = () => {
  const { user, setUser } = useContext(UserContext);
  const [selectedTasks, setSelectedTasks] = useStorageState<UUID[]>(
    [],
    "tasksToExport",
    "sessionStorage",
  ); // Array of selected task IDs
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const n = useNavigate();

  useEffect(() => {
    document.title = "할일 체크 - 할일 옮기기";
  }, []);

  // clear file input after logout
  useEffect(() => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [user.createdAt]);

  const handleTaskClick = (taskId: UUID) => {
    setSelectedTasks((prevSelectedTasks) => {
      if (prevSelectedTasks.includes(taskId)) {
        return prevSelectedTasks.filter((id) => id !== taskId);
      } else {
        return [...prevSelectedTasks, taskId];
      }
    });
  };

  const handleExport = () => {
    const tasksToExport = user.tasks.filter((task) => selectedTasks.includes(task.id));
    exportTasksToJson(tasksToExport);
    showToast(
      <div>
        내보낸 할일:{" "}
        <ul>
          {tasksToExport.map((task) => (
            <li key={task.id}>
              <ListContent>
                <Emoji unified={task.emoji || ""} size={20} emojiStyle={user.emojisStyle} />
                <span translate="no">{task.name}</span>
              </ListContent>
            </li>
          ))}
        </ul>
      </div>,
      { dismissButton: true, type: "blank" },
    );
  };

  const handleExportAll = () => {
    if (user.tasks.length === 0) {
      showToast("내보낼 할일이 없어요", { type: "error" });
      return;
    }
    exportTasksToJson(user.tasks);
    showToast(`모든 할일을 내보냈어요 (${user.tasks.length}개)`);
  };

  const handleImport = useCallback(
    (taskFile: File) => {
      const file = taskFile;

      if (file) {
        if (file.type !== "application/json") {
          showToast(
            <div>
              지원하지 않는 파일 형식이에요{file.type !== "" && <span translate="no"> ({file.type})</span>}.
              JSON 파일을 선택해 주세요.
            </div>,
            { type: "error" },
          );
          return;
        }

        const reader = new FileReader();

        reader.onload = (e: ProgressEvent<FileReader>) => {
          try {
            const parsed: unknown = JSON.parse(e.target?.result as string);

            if (!Array.isArray(parsed)) {
              showToast("가져온 파일의 구조가 올바르지 않아요.", { type: "error" });
              return;
            }

            // every task must at least be an object with a name; then fill/fix all fields
            if (
              parsed.some(
                (t) => !t || typeof t !== "object" || typeof t.name !== "string" || !t.name.trim(),
              )
            ) {
              showToast("가져온 파일에 이름이 없거나 형식이 잘못된 할일이 있어요.", {
                type: "error",
              });
              return;
            }
            const importedTasks: Task[] = parsed
              .map((t) => normalizeTask(t, { newIdIfMissing: true }))
              .filter((t): t is Task => t !== null);

            /**
             * TODO: write separate util function to check if task is not invalid
             */

            // Check if any imported task property exceeds the maximum length
            const invalidTasks = importedTasks.filter((task) => {
              const isInvalid =
                (task.name && task.name.length > TASK_NAME_MAX_LENGTH) ||
                (task.description && task.description.length > DESCRIPTION_MAX_LENGTH) ||
                (task.category &&
                  task.category.some((cat) => cat.name.length > CATEGORY_NAME_MAX_LENGTH));

              return isInvalid;
            });

            if (invalidTasks.length > 0) {
              const invalidTaskNames = invalidTasks.map((task) => task.name).join(", ");
              console.error(
                `These tasks cannot be imported due to exceeding maximum character lengths: ${invalidTaskNames}`,
              );
              showToast(
                `글자 수 제한을 넘어서 가져올 수 없는 할일이 있어요: ${invalidTaskNames}`,
                { type: "error" },
              );
              return;
            }

            const isCategoryColorValid = (category: Category) =>
              category.color && isHexColor(category.color);

            const hasInvalidColors = importedTasks.some((task) => {
              return (
                (task.color && !isHexColor(task.color)) ||
                (task.category && !task.category.every((cat) => isCategoryColorValid(cat)))
              );
            });

            if (hasInvalidColors) {
              showToast("가져온 파일에 색상 형식이 올바르지 않은 할일이 있어요.", {
                type: "error",
              });
              return;
            }

            const maxFileSize = 6 * 1024 * 1024; //MB
            if (file.size > maxFileSize) {
              const formatMB = new Intl.NumberFormat("en-US", {
                style: "unit",
                unit: "megabyte",
                maximumFractionDigits: 2,
              });

              const fileSizeMB = file.size / (1024 * 1024);
              const maxSizeMB = maxFileSize / (1024 * 1024);

              showToast(
                `파일 크기가 너무 커요 (${formatMB.format(fileSizeMB)}/${formatMB.format(maxSizeMB)})`,
                { type: "error" },
              );
              return;
            }

            // one update: merge categories and tasks into the newest state.
            // Items whose id is on a "deleted" list get a new id, otherwise the cloud
            // sync (which also knows the server's deleted list) would remove them again.
            setUser((prevUser) => {
              const now = new Date();
              const deletedTaskIds = new Set(prevUser.deletedTasks);
              const deletedCatIds = new Set(prevUser.deletedCategories);
              const catIdMap = new Map<string, UUID>();
              const categories = prevUser.categories.slice();

              const fixCategory = (cat: Category): Category => {
                const newId = deletedCatIds.has(cat.id)
                  ? (catIdMap.get(cat.id) ?? generateUUID())
                  : cat.id;
                catIdMap.set(cat.id, newId);
                return { ...cat, id: newId, lastSave: now };
              };

              const fixedTasks = importedTasks.map((task) => {
                const category = task.category?.map(fixCategory);
                category?.forEach((cat) => {
                  const idx = categories.findIndex((c) => c.id === cat.id);
                  if (idx === -1) categories.push(cat);
                  else categories[idx] = { ...categories[idx], ...cat };
                });
                return {
                  ...task,
                  id: deletedTaskIds.has(task.id) ? generateUUID() : task.id,
                  category,
                  lastSave: now,
                };
              });

              const byId = new Map(prevUser.tasks.map((t) => [t.id, t]));
              fixedTasks.forEach((t) => byId.set(t.id, t));

              return { ...prevUser, categories, tasks: Array.from(byId.values()) };
            });

            // Prepare the list of imported task names
            const importedTaskNames = importedTasks.map((task) => task.name).join(", ");

            // Display the alert with the list of imported task names
            console.log(`Imported Tasks: ${importedTaskNames}`);

            showToast(
              <div>
                할일을 가져왔어요 <br />
                <i translate="no" style={{ wordBreak: "break-all" }}>
                  {file.name}
                </i>
                <ul>
                  {importedTasks.map((task) => (
                    <li key={task.id}>
                      <ListContent>
                        <Emoji unified={task.emoji || ""} size={20} emojiStyle={user.emojisStyle} />
                        <span translate="no">{task.name}</span>
                      </ListContent>
                    </li>
                  ))}
                </ul>
              </div>,
              { dismissButton: true, type: "blank" },
            );

            if (fileInputRef.current) {
              fileInputRef.current.value = "";
            }
          } catch (error) {
            console.error(`Error parsing the imported file ${file.name}:`, error);
            showToast(
              <div style={{ wordBreak: "break-all" }}>
                가져온 파일을 읽지 못했어요: <br /> <i>{file.name}</i>
              </div>,
              { type: "error" },
            );
            if (fileInputRef.current) {
              fileInputRef.current.value = "";
            }
          }
        };

        reader.readAsText(file);
      }
    },
    [user.categories, user.emojisStyle, user.tasks, setUser],
  );

  const handleImportFromLink = async (): Promise<void> => {
    try {
      const text = await navigator.clipboard.readText();
      if (isOwnAppUrl(text)) {
        window.open(text, "_self");
      } else {
        showToast(
          <div>
            링크에서 할일을 가져오지 못했어요. 링크가 제대로 복사되었는지 확인해 주세요.
          </div>,
          { type: "error" },
        );
      }
    } catch (err) {
      console.error("Failed to read clipboard contents: ", err);
    }
  };

  const handleImportFromQRCode = (qrCodeData: string) => {
    try {
      if (isOwnAppUrl(qrCodeData)) {
        const url = new URL(qrCodeData);
        // the router adds the base path itself (/todo-check/...)
        const base = import.meta.env.BASE_URL.replace(/\/$/, "");
        const pathname = base && url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname;
        n((pathname || "/") + url.search + url.hash);
      } else {
        showToast(<div>QR 코드에서 할일을 가져오지 못했어요.</div>, { type: "error" });
      }
    } catch (err) {
      console.error("Failed to read clipboard contents: ", err);
    }
  };

  const handleImportFromClipboard = async (): Promise<void> => {
    try {
      const text = await navigator.clipboard.readText();
      const file = new File([text], "Clipboard", { type: "application/json" });
      handleImport(file);
    } catch (err) {
      console.error("Failed to read clipboard contents: ", err);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setIsDragging(true);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return; // text or a link was dropped, not a file
    if (file.size === 0 || file.type === "") {
      showToast(
        <div>
          알 수 없는 파일 형식이에요{" "}
          <i translate="no" style={{ wordBreak: "break-all" }}>
            {file.name}
          </i>
        </div>,
        { type: "error" },
      );
      return;
    }
    handleImport(file);
  };

  const handleSelectChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      handleImport(file);
    }
  };

  // Experimental feature that allows the PWA to open JSON files directly from the file system
  // and import tasks from the file when the app is launched with a JSON file.
  useEffect(() => {
    if (window.launchQueue && "setConsumer" in window.launchQueue) {
      window.launchQueue.setConsumer((launchParams) => {
        if (!launchParams.files?.length) return;

        for (const fileHandle of launchParams.files) {
          fileHandle.getFile().then((file) => {
            handleImport(file);
          });
        }
      });
    }
  }, [handleImport]);

  return (
    <>
      <TopBar title="옮기기" />
      <ManagementHeader>모든 데이터 동기화</ManagementHeader>
      <ManagementButtonsContainer>
        <Link to="/sync" tabIndex={-1}>
          <ManagementButton variant="contained" size="large" sx={{ mb: 1 }}>
            <PhonelinkRounded /> &nbsp; 다른 기기와 동기화
          </ManagementButton>
        </Link>
      </ManagementButtonsContainer>
      <ManagementHeader>할일을 JSON으로 내보내기</ManagementHeader>
      <ManagementContainer>
        {user.tasks.length > 0 ? (
          user.tasks.map((task: Task) => (
            <TaskManagementContainer
              key={task.id}
              backgroundClr={task.color}
              onClick={() => handleTaskClick(task.id)}
              selected={selectedTasks.includes(task.id)}
              translate="no"
            >
              <Checkbox color="primary" size="medium" checked={selectedTasks.includes(task.id)} />
              <Typography
                variant="body1"
                component="span"
                sx={{ display: "flex", alignItems: "center", gap: "6px", wordBreak: "break-word" }}
              >
                <Emoji size={24} unified={task.emoji || ""} emojiStyle={user.emojisStyle} />{" "}
                {task.name}
              </Typography>
            </TaskManagementContainer>
          ))
        ) : (
          <h3 style={{ opacity: 0.8, fontStyle: "italic" }}>내보낼 할일이 없어요</h3>
        )}
      </ManagementContainer>

      <ManagementButtonsContainer>
        <Tooltip
          title={
            selectedTasks.length > 0
              ? `선택한 할일: ${new Intl.ListFormat("ko-KR", {
                  style: "long",
                  type: "conjunction",
                }).format(
                  selectedTasks.map((taskId) => {
                    const selectedTask = user.tasks.find((task) => task.id === taskId);
                    return selectedTask ? selectedTask.name : "";
                  }),
                )}`
              : undefined
          }
        >
          <ManagementButton onClick={handleExport} disabled={selectedTasks.length === 0}>
            <FileDownload /> &nbsp; 선택한 할일 JSON으로 내보내기{" "}
            {selectedTasks.length > 0 && `[${selectedTasks.length}]`}
          </ManagementButton>
        </Tooltip>
        <ManagementButton onClick={handleExportAll} disabled={user.tasks.length === 0}>
          <FileDownload /> &nbsp; 모든 할일 JSON으로 내보내기
        </ManagementButton>

        <h2 style={{ textAlign: "center" }}>JSON에서 할일 가져오기</h2>

        {systemInfo.os !== "Android" && systemInfo.os !== "iOS" && (
          <div style={{ width: "300px" }}>
            <DropZone
              onDragOver={handleDragOver}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              isDragging={isDragging}
            >
              <FileUpload fontSize="large" color="primary" />
              <div>여기에 JSON 파일을 끌어다 놓으면 할일을 가져와요</div>
            </DropZone>
          </div>
        )}

        <Button
          component="label"
          role={undefined}
          tabIndex={-1}
          variant="outlined"
          sx={{
            p: "12px 20px",
            borderRadius: "14px",
            width: "300px",
          }}
        >
          <FileUpload /> &nbsp; JSON 파일 선택
          <VisuallyHiddenInput
            accept=".json"
            type="file"
            ref={fileInputRef}
            onChange={handleSelectChange}
          />
        </Button>

        <ManagementButton onClick={handleImportFromClipboard}>
          <IntegrationInstructionsRounded /> &nbsp; 클립보드에서 JSON 가져오기
        </ManagementButton>
        <h2 style={{ textAlign: "center" }}>링크로 할일 가져오기</h2>
        <ManagementButton onClick={() => setIsScannerOpen(true)}>
          <QrCodeScannerRounded /> &nbsp; QR 코드 스캔
        </ManagementButton>
        {/* Solution for PWA on iOS: */}
        <ManagementButton onClick={handleImportFromLink}>
          <LinkIcon /> &nbsp; 링크 붙여넣기
        </ManagementButton>
      </ManagementButtonsContainer>
      <QRCodeScannerDialog
        subTitle="QR 코드를 스캔해서 할일을 가져와요"
        open={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={(result) => {
          showToast("QR 코드를 스캔했어요!");
          setIsScannerOpen(false);
          if (result?.[0]?.rawValue) {
            handleImportFromQRCode(result[0].rawValue);
          }
        }}
      />
    </>
  );
};

export default Transfer;
