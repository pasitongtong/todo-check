import { Alert, AlertTitle, Dialog, DialogActions, DialogContent } from "@mui/material";
import { DialogBtn } from "../styles";
import { useLocation, useNavigate } from "react-router-dom";
import { useContext, useEffect, useState } from "react";
import type { Task } from "../types/user";
import { generateUUID, isHexColor, showToast } from "../utils";
import { normalizeTask } from "../utils/normalizeUser";
import { UserContext } from "../contexts/UserContext";
import { AddTaskRounded, DoNotDisturbAltRounded, ErrorRounded } from "@mui/icons-material";
import { URL_REGEX, USER_NAME_MAX_LENGTH } from "../constants";
import { CustomDialogTitle } from "../components";
import { TaskItem } from "../components/tasks/TaskItem";
import Home from "./Home";
import LZString from "lz-string";
//FIXME: make everything type-safe
const SharePage = () => {
  const { setUser } = useContext(UserContext);
  const n = useNavigate();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const taskParam = queryParams.get("task");
  const userNameParam = queryParams.get("userName");

  const [taskData, setTaskData] = useState<Task | null>(null);
  const [userName, setUserName] = useState<string>("");
  const [error, setError] = useState<boolean>(false);
  const [errorDetails, setErrorDetails] = useState<string | undefined>();

  useEffect(() => {
    document.title = `할일 체크 - 받은 할일 ${taskData ? "(" + taskData.name + ")" : ""}`;
  }, [taskData]);

  useEffect(() => {
    const handleTaskData = (decodedTask: string) => {
      const raw: unknown = JSON.parse(decodedTask);
      if (!raw || typeof raw !== "object" || typeof (raw as Task).name !== "string") {
        setError(true);
        setErrorDetails("할일 데이터 형식이 올바르지 않아요.");
        return;
      }
      if (!isHexColor((raw as Task).color)) {
        setError(true);
        setErrorDetails("할일 또는 카테고리의 색상 형식이 올바르지 않아요.");
        return;
      }
      const task = normalizeTask({ ...raw, id: generateUUID() });
      if (!task) {
        setError(true);
        setErrorDetails("할일 데이터 형식이 올바르지 않아요.");
        return;
      }

      if (
        (task.category && task.category.some((cat) => !isHexColor(cat.color)))
      ) {
        setError(true);
        setErrorDetails("할일 또는 카테고리의 색상 형식이 올바르지 않아요.");
        return;
      }

      setTaskData(task);
    };

    if (taskParam) {
      try {
        let decodedTask = decodeURIComponent(taskParam);

        if (decodedTask.startsWith("{") || decodedTask.startsWith("[")) {
          // old JSON format
          handleTaskData(decodedTask);
        } else {
          // new compressed format
          decodedTask = LZString.decompressFromEncodedURIComponent(decodedTask);
          if (!decodedTask) throw new Error("압축 해제에 실패했어요.");
          handleTaskData(decodedTask);
        }
      } catch (error) {
        console.error("Error decoding task data:", error);
        setError(true);
        setErrorDetails("할일 데이터를 해석하지 못했어요. 링크가 손상되었을 수 있어요. " + error);
      }
    } else {
      setError(true);
      setErrorDetails("링크에 할일 데이터가 없어요.");
    }

    if (userNameParam) {
      let decodedUserName = userNameParam;
      try {
        decodedUserName = decodeURIComponent(userNameParam);
      } catch {
        // a cut-off link: show the name as it is
      }
      if (decodedUserName.length > USER_NAME_MAX_LENGTH) {
        setError(true);
        setErrorDetails("사용자 이름이 너무 길어요.");
      }
      setUserName(decodedUserName);
    }
  }, [taskParam, userNameParam]);

  const handleAddTask = () => {
    if (taskData) {
      setUser((prevUser) => {
        const now = new Date();
        const categories = [...prevUser.categories];
        const deletedCats = new Set(prevUser.deletedCategories);
        // keep the receiver's own categories; a category they deleted comes back with a new id
        // (otherwise the cloud sync would remove it again)
        const taskCategories = taskData.category?.map((cat) => {
          const existing = categories.find((c) => c.id === cat.id);
          if (existing) return existing;
          const fixed = deletedCats.has(cat.id) ? { ...cat, id: generateUUID(), lastSave: now } : { ...cat, lastSave: now };
          categories.push(fixed);
          return fixed;
        });
        return {
          ...prevUser,
          categories,
          tasks: [
            ...prevUser.tasks.filter(Boolean),
            {
              ...taskData,
              id: generateUUID(),
              category: taskCategories,
              sharedBy: userName,
              done: false,
              doneAt: undefined,
              lastSave: now,
            },
          ],
        };
      });

      n("/");
      showToast(
        <div>
          공유받은 할일을 추가했어요 - <b translate="no">{taskData.name}</b>
        </div>,
        {
          icon: <AddTaskRounded />,
        },
      );
    }
  };

  return (
    <>
      <Home />
      <Dialog
        open
        fullWidth
        slotProps={{
          paper: {
            style: {
              borderRadius: "24px",
              padding: " 10px 6px",
              width: "100% !important",
            },
          },
        }}
      >
        {!error && taskData ? (
          <>
            <CustomDialogTitle
              title="받은 할일"
              subTitle="내 목록에 추가할 수 있어요."
              icon={<AddTaskRounded />}
            />
            <DialogContent>
              <p style={{ fontSize: "16px", marginLeft: "6px" }}>
                <b translate={userName === "User" ? "yes" : "no"}>{userName === "User" ? "사용자" : userName}</b>님이 할일을 공유했어요.
              </p>
              <TaskItem
                task={taskData}
                features={{
                  enableLinks: false,
                  enableGlow: false,
                }}
              />
              {taskData && taskData.description && taskData.description.match(URL_REGEX) && (
                <Alert sx={{ mt: "20px" }} severity="warning">
                  <AlertTitle>이 할일에는 다음 링크가 들어 있어요:</AlertTitle>{" "}
                  {(() => {
                    const links = taskData.description.match(URL_REGEX)?.map((link) => link);
                    if (links) {
                      const listFormatter = new Intl.ListFormat("ko-KR", {
                        style: "long",
                        type: "conjunction",
                      });
                      return (
                        <span style={{ wordBreak: "break-all" }}>
                          {listFormatter.format(links)}
                        </span>
                      );
                    }
                    return null;
                  })()}
                </Alert>
              )}
            </DialogContent>
            <DialogActions>
              <DialogBtn color="error" onClick={() => n("/")}>
                <DoNotDisturbAltRounded /> &nbsp; 거절
              </DialogBtn>
              <DialogBtn
                onClick={() => {
                  handleAddTask();
                }}
              >
                <AddTaskRounded /> &nbsp; 할일 추가
              </DialogBtn>
            </DialogActions>
          </>
        ) : (
          <>
            <CustomDialogTitle
              title="할일을 받지 못했어요"
              subTitle="이 할일을 처리할 수 없어요."
              onClose={() => n("/")}
              icon={<ErrorRounded />}
            />
            <DialogContent>
              <Alert severity="error">
                <AlertTitle>오류: 할일을 처리하지 못했어요</AlertTitle>
                {errorDetails}
              </Alert>
            </DialogContent>
            <DialogActions>
              <DialogBtn onClick={() => n("/")}>닫기</DialogBtn>
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
};

export default SharePage;
