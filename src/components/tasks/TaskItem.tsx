import { safeFormat } from "../../utils/taskDone";
import { useRef, memo, useContext } from "react";
import { Emoji } from "emoji-picker-react";
import {
  DoneRounded,
  PushPinRounded,
  Link,
  DragIndicatorRounded,
  CheckCircleRounded,
  RadioButtonUncheckedRounded,
} from "@mui/icons-material";
import { IconButton, Tooltip } from "@mui/material";
import type { Task, UUID } from "../../types/user";
import {
  TaskContainer,
  EmojiContainer,
  TaskInfo,
  Pinned,
  TaskHeader,
  TaskName,
  TaskDate,
  TaskDescription,
  TimeLeft,
  RingAlarm,
  StyledRadio,
  RadioChecked,
  RadioUnchecked,
  TaskCategoriesContainer,
  SharedByContainer,
  TaskActionsContainer,
  DragHandle,
} from "./tasks.styled";
import { calculateDateDifference, formatDate, getFontColor, systemInfo } from "../../utils";
import { RenderTaskDescription } from "./RenderTaskDescription";
import { CategoryBadge } from "..";
import { UserContext } from "../../contexts/UserContext";
import { TaskContext } from "../../contexts/TaskContext";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface TaskItemProps {
  task: Task;
  features?: {
    enableLinks?: boolean;
    enableGlow?: boolean;
    enableSelection?: boolean;
    enableMoveMode?: boolean;
  };
  selection?: {
    selectedIds?: UUID[];
    onSelect?: (taskId: UUID) => void;
    onDeselect?: (taskId: UUID) => void;
  };
  onContextMenu?: (e: React.MouseEvent<Element>) => void;
  actions?: React.ReactNode;
  /** shows a big check button that marks the task as done / not done */
  onToggleDone?: (taskId: UUID) => void;
  blur?: boolean;
  textHighlighter?: (text: string) => React.ReactNode;
}
/**
 * A reusable task component that displays task information with configurable features.
 * used across different views (TasksList, Share, ShareDialog) with consistent styling but varied behavior.
 */
export const TaskItem = memo(
  ({
    task,
    features = {},
    selection,
    onContextMenu,
    actions,
    onToggleDone,
    blur,
    textHighlighter = (text) => text,
  }: TaskItemProps & { draggingId?: string; draggingHeight?: number }) => {
    const { user } = useContext(UserContext);
    const { settings } = user;
    const { moveMode } = useContext(TaskContext);

    // dnd-kit sortable logic
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
      id: task?.id ?? "missing-task",
      disabled: !moveMode || !task,
    });

    const itemRef = useRef<HTMLDivElement>(null);

    const {
      enableLinks = true,
      enableGlow = settings.enableGlow,
      enableSelection = false,
      enableMoveMode = false,
    } = features;

    const { selectedIds = [], onSelect, onDeselect } = selection || {};

    const isSelected = task ? selectedIds.includes(task.id) : false;

    const handleSelectChange = (taskId: UUID) => {
      if (isSelected) {
        onDeselect?.(taskId);
      } else {
        onSelect?.(taskId);
      }
    };

    if (!task) {
      return null;
    }

    return (
      <TaskContainer
        ref={(node) => {
          setNodeRef(node);
          itemRef.current = node;
        }}
        id={task.id}
        onContextMenu={onContextMenu}
        backgroundColor={task.color}
        glow={enableGlow && !moveMode}
        done={task.done}
        blur={blur}
        isDragging={isDragging}
        data-testid="task-container"
        style={{
          transform: CSS.Transform.toString(transform),
          transition,
          opacity: isDragging ? 0.5 : 1,
          cursor: undefined,
        }}
        {...attributes}
      >
        {enableMoveMode && moveMode && (
          <DragHandle {...listeners}>
            <DragIndicatorRounded sx={{ mr: "4px", ml: "-8px" }} />
          </DragHandle>
        )}
        {enableSelection && selectedIds.length > 0 && (
          <StyledRadio
            clr={getFontColor(task.color)}
            checked={isSelected}
            icon={<RadioUnchecked />}
            checkedIcon={<RadioChecked />}
            onChange={() => handleSelectChange(task.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleSelectChange(task.id);
              }
            }}
            tabIndex={0}
            role="checkbox"
            aria-checked={isSelected}
          />
        )}

        {onToggleDone && !(enableSelection && selectedIds.length > 0) && !(moveMode && enableMoveMode) && (
          <Tooltip title={task.done ? "완료 취소" : "완료로 체크"}>
            <IconButton
              aria-label={task.done ? "완료 취소" : "완료로 체크"}
              data-testid="toggle-done"
              onClick={(e) => {
                e.stopPropagation();
                onToggleDone(task.id);
              }}
              sx={{
                color: getFontColor(task.color),
                mr: "6px",
                ml: "-6px",
                p: "6px",
              }}
            >
              {task.done ? (
                <CheckCircleRounded sx={{ fontSize: 34 }} />
              ) : (
                <RadioButtonUncheckedRounded sx={{ fontSize: 34 }} />
              )}
            </IconButton>
          </Tooltip>
        )}
        {(task.emoji || (task.done && !onToggleDone)) && (
          <EmojiContainer clr={getFontColor(task.color)}>
            {task.done && !onToggleDone ? (
              <DoneRounded fontSize="large" />
            ) : (
              <Emoji
                size={systemInfo.os === "iOS" || systemInfo.os === "macOS" ? 50 : 38}
                unified={task.emoji || ""}
                emojiStyle={user.emojisStyle}
                lazyLoad
              />
            )}
          </EmojiContainer>
        )}

        <TaskInfo translate="no">
          {task.pinned && (
            <Pinned translate="yes">
              <PushPinRounded fontSize="small" /> &nbsp; 고정됨
            </Pinned>
          )}
          <TaskHeader>
            <TaskName done={task.done}>{textHighlighter(task.name)}</TaskName>
            <Tooltip
              title={
                moveMode && enableMoveMode
                  ? ""
                  : safeFormat(new Intl.DateTimeFormat("ko-KR", {
                      dateStyle: "full",
                      timeStyle: "medium",
                    }), task.date)
              }
            >
              <TaskDate>{formatDate(new Date(task.date))}</TaskDate>
            </Tooltip>
          </TaskHeader>

          <TaskDescription done={task.done}>
            <RenderTaskDescription
              task={task}
              textHighlighter={textHighlighter}
              enableLinks={enableLinks}
              enableMoreButton={!!actions}
            />
          </TaskDescription>

          {task.deadline && (
            <Tooltip
              title={
                moveMode && enableMoveMode
                  ? ""
                  : safeFormat(new Intl.DateTimeFormat("ko-KR", {
                      dateStyle: "full",
                      timeStyle: "medium",
                    }), task.deadline)
              }
              placement="bottom-start"
            >
              <TimeLeft done={task.done} translate="yes">
                <RingAlarm
                  fontSize="small"
                  animate={new Date() > new Date(task.deadline) && !task.done}
                  sx={{
                    color: `${getFontColor(task.color)} !important`,
                  }}
                />{" "}
                &nbsp;
                {new Date(task.deadline).toLocaleDateString("ko-KR")} {" • "}
                {new Date(task.deadline).toLocaleTimeString("ko-KR")}
                {!task.done && (
                  <>
                    {" • "}
                    {calculateDateDifference(new Date(task.deadline))}
                  </>
                )}
              </TimeLeft>
            </Tooltip>
          )}

          {task.sharedBy && (
            <SharedByContainer translate="yes">
              <Link /> 공유한 사람{" "}
              <span translate={task.sharedBy === "User" ? "yes" : "no"}>{task.sharedBy === "User" ? "사용자" : task.sharedBy}</span>
            </SharedByContainer>
          )}

          {settings.enableCategories && task.category && (
            <TaskCategoriesContainer>
              {task.category.map((category) => (
                <CategoryBadge
                  key={category.id}
                  category={category}
                  borderclr={getFontColor(task.color)}
                  sx={{
                    ...(features.enableGlow === false ? { boxShadow: "none" } : {}),
                  }}
                />
              ))}
            </TaskCategoriesContainer>
          )}
        </TaskInfo>
        <TaskActionsContainer>{actions}</TaskActionsContainer>
      </TaskContainer>
    );
  },
);
