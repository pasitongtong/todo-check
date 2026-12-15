import styled from "@emotion/styled";
import { CancelRounded, EditCalendarRounded, SaveRounded } from "@mui/icons-material";
import {
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  InputAdornment,
  TextField,
  TextFieldProps,
  Tooltip,
} from "@mui/material";
import { useContext, useEffect, useMemo, useState } from "react";
import { ColorPicker, CustomDialogTitle, CustomEmojiPicker } from "..";
import { DESCRIPTION_MAX_LENGTH, TASK_NAME_MAX_LENGTH } from "../../constants";
import { UserContext } from "../../contexts/UserContext";
import { DialogBtn } from "../../styles";
import { Category, Task } from "../../types/user";
import { formatDate, showToast, timeAgo } from "../../utils";
import { useTheme } from "@emotion/react";
import { ColorPalette } from "../../theme/themeConfig";
import { CategorySelect } from "../CategorySelect";

const DEFAULT_EDIT_TASK_SUBTITLE = "할일의 세부 내용을 수정해요.";

interface EditTaskProps {
  open: boolean;
  task?: Task;
  onClose: () => void;
}

export const EditTask = ({ open, task, onClose }: EditTaskProps) => {
  const { user, setUser } = useContext(UserContext);
  const { settings } = user;
  const [editedTask, setEditedTask] = useState<Task | undefined>(task);
  const [emoji, setEmoji] = useState<string | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<Category[]>([]);
  const [editLastSaveLabel, setEditLastSaveLabel] = useState<string>(DEFAULT_EDIT_TASK_SUBTITLE);

  const theme = useTheme();

  const nameError = useMemo(
    () => (editedTask?.name ? editedTask.name.length > TASK_NAME_MAX_LENGTH : undefined),
    [editedTask?.name],
  );
  const descriptionError = useMemo(
    () =>
      editedTask?.description ? editedTask.description.length > DESCRIPTION_MAX_LENGTH : undefined,
    [editedTask?.description],
  );

  // Effect hook to update the editedTask with the selected emoji.
  useEffect(() => {
    setEditedTask((prevTask) => ({
      ...(prevTask as Task),
      emoji: emoji || undefined,
    }));
  }, [emoji]);

  // Effect hook to update the editedTask when the task prop changes.
  useEffect(() => {
    setEditedTask(task);
    setSelectedCategories(task?.category ?? []);
    if (task?.lastSave) {
      setEditLastSaveLabel(
        `마지막 수정: ${timeAgo(new Date(task.lastSave))} • ${formatDate(new Date(task.lastSave))}`,
      );
    } else {
      setEditLastSaveLabel(DEFAULT_EDIT_TASK_SUBTITLE);
    }
  }, [task]);

  // Event handler for input changes in the form fields.
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;

    // Update the editedTask state with the changed value.
    setEditedTask((prevTask) => ({
      ...(prevTask as Task),
      [name]: value,
    }));
  };
  // Event handler for saving the edited task.
  const handleSave = () => {
    document.body.style.overflow = "auto";
    if (editedTask && !nameError && !descriptionError) {
      const applyEdit = (tasks: Task[]) => tasks.map((task) => {
        if (task.id === editedTask.id) {
          return {
            ...task,
            name: editedTask.name,
            color: editedTask.color,
            emoji: editedTask.emoji || undefined,
            description: editedTask.description || undefined,
            deadline: (() => {
              // datetime-local gives a local time without zone: store a real Date (UTC ISO)
              if (!editedTask.deadline) return undefined;
              const d = new Date(editedTask.deadline);
              return isNaN(d.getTime()) ? task.deadline : d;
            })(),
            category: editedTask.category?.length ? editedTask.category : undefined,
            lastSave: new Date(),
          };
        }
        return task;
      });
      setUser((prevUser) => ({
        ...prevUser,
        tasks: applyEdit(prevUser.tasks),
      }));
      onClose();
      showToast(
        <div>
          할일 <b translate="no">{editedTask.name}</b>을(를) 수정했어요.
        </div>,
      );
    }
  };

  const handleCancel = () => {
    onClose();
    setEditedTask(task);
    setSelectedCategories(task?.category ?? []);
  };

  useEffect(() => {
    setEditedTask((prevTask) => ({
      ...(prevTask as Task),
      category: (selectedCategories as Category[]) || undefined,
    }));
  }, [selectedCategories]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(editedTask) !== JSON.stringify(task) && open) {
        const message = "저장하지 않은 변경 사항이 있어요. 정말 나갈까요?";
        e.returnValue = message;
        return message;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [editedTask, open, task]);

  return (
    <Dialog
      open={open}
      onClose={() => {
        onClose();
      }}
      slotProps={{
        paper: {
          style: {
            borderRadius: "24px",
            padding: "12px",
            maxWidth: "600px",
          },
        },
      }}
    >
      <CustomDialogTitle
        title="할일 수정"
        subTitle={editLastSaveLabel}
        icon={<EditCalendarRounded />}
        onClose={onClose}
      />

      <DialogContent>
        <CustomEmojiPicker
          emoji={editedTask?.emoji || undefined}
          setEmoji={setEmoji}
          color={editedTask?.color}
          name={editedTask?.name || ""}
          type="task"
        />
        <StyledInput
          label="이름"
          name="name"
          autoComplete="off"
          value={editedTask?.name || ""}
          onChange={handleInputChange}
          error={nameError || editedTask?.name === ""}
          helperText={
            editedTask?.name
              ? editedTask?.name.length === 0
                ? "이름을 입력해 주세요"
                : editedTask?.name.length > TASK_NAME_MAX_LENGTH
                  ? `이름이 너무 길어요 (최대 ${TASK_NAME_MAX_LENGTH}자)`
                  : `${editedTask?.name?.length}/${TASK_NAME_MAX_LENGTH}`
              : "이름을 입력해 주세요"
          }
        />
        <StyledInput
          label="설명"
          name="description"
          autoComplete="off"
          value={editedTask?.description || ""}
          onChange={handleInputChange}
          multiline
          rows={4}
          margin="normal"
          error={descriptionError}
          helperText={
            editedTask?.description === "" || editedTask?.description === undefined
              ? undefined
              : descriptionError
                ? `설명이 너무 길어요 (최대 ${DESCRIPTION_MAX_LENGTH}자)`
                : `${editedTask?.description?.length}/${DESCRIPTION_MAX_LENGTH}`
          }
        />
        <StyledInput
          label="마감 날짜"
          name="deadline"
          type="datetime-local"
          value={
            editedTask?.deadline
              ? isNaN(new Date(editedTask.deadline).getTime())
                ? ""
                : new Date(editedTask.deadline).toLocaleString("sv").replace(" ", "T").slice(0, 16)
              : ""
          }
          onChange={handleInputChange}
          slotProps={{
            inputLabel: {
              shrink: true,
            },
            input: {
              startAdornment: editedTask?.deadline ? (
                <InputAdornment position="start">
                  <Tooltip title="지우기">
                    <IconButton
                      color="error"
                      onClick={() => {
                        setEditedTask((prevTask) => ({
                          ...(prevTask as Task),
                          deadline: undefined,
                        }));
                      }}
                    >
                      <CancelRounded />
                    </IconButton>
                  </Tooltip>
                </InputAdornment>
              ) : undefined,
            },
          }}
          sx={{
            colorScheme: theme.darkmode ? "dark" : "light",
            " & .MuiInputBase-root": {
              transition: ".3s all",
            },
          }}
        />

        {settings.enableCategories !== undefined && settings.enableCategories && (
          <CategorySelect
            fontColor={theme.darkmode ? ColorPalette.fontLight : ColorPalette.fontDark}
            selectedCategories={selectedCategories}
            onCategoryChange={(categories) => setSelectedCategories(categories)}
          />
        )}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            marginTop: "8px",
          }}
        >
          <ColorPicker
            width={"100%"}
            color={editedTask?.color || "#000000"}
            fontColor={theme.darkmode ? ColorPalette.fontLight : ColorPalette.fontDark}
            onColorChange={(color) => {
              setEditedTask((prevTask) => ({
                ...(prevTask as Task),
                color: color,
              }));
            }}
          />
        </div>
      </DialogContent>
      <DialogActions>
        <DialogBtn onClick={handleCancel}>취소</DialogBtn>
        <DialogBtn
          onClick={handleSave}
          color="primary"
          disabled={
            nameError ||
            editedTask?.name === "" ||
            descriptionError ||
            nameError ||
            JSON.stringify(editedTask) === JSON.stringify(task)
          }
        >
          <SaveRounded /> &nbsp; 저장
        </DialogBtn>
      </DialogActions>
    </Dialog>
  );
};

const UnstyledTextField = ({ ...props }: TextFieldProps) => <TextField fullWidth {...props} />;

const StyledInput = styled(UnstyledTextField)`
  margin: 14px 0;
  & .MuiInputBase-root {
    border-radius: 16px;
  }
`;
