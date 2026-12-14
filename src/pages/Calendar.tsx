import { useContext, useEffect, useMemo, useState } from "react";
import styled from "@emotion/styled";
import { Box, Chip, IconButton, Typography } from "@mui/material";
import {
  AddTaskRounded,
  CheckCircleRounded,
  ChevronLeftRounded,
  ChevronRightRounded,
  EventRounded,
  RadioButtonUncheckedRounded,
  TodayRounded,
} from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { TopBar } from "../components";
import { UserContext } from "../contexts/UserContext";
import type { Task } from "../types/user";
import { dayKey, getDoneDate, setTaskDone } from "../utils/taskDone";
import { getFontColor } from "../utils";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

interface DayInfo {
  done: Task[];
  due: Task[];
  created: Task[];
}

const timeText = (d: Date) =>
  d.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });

/** Calendar of what was finished, planned (deadlines) and added on each day */
const Calendar = () => {
  const { user, setUser } = useContext(UserContext);
  const n = useNavigate();
  const today = new Date();
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(dayKey(today));

  useEffect(() => {
    document.title = "할일 체크 - 달력";
  }, []);

  const byDay = useMemo(() => {
    const map = new Map<string, DayInfo>();
    const get = (k: string) => {
      let v = map.get(k);
      if (!v) {
        v = { done: [], due: [], created: [] };
        map.set(k, v);
      }
      return v;
    };
    for (const t of user.tasks) {
      const doneDate = getDoneDate(t);
      if (doneDate && !isNaN(doneDate.getTime())) get(dayKey(doneDate)).done.push(t);
      if (t.deadline) {
        const d = new Date(t.deadline);
        if (!isNaN(d.getTime())) get(dayKey(d)).due.push(t);
      }
      const c = new Date(t.date);
      if (!isNaN(c.getTime())) get(dayKey(c)).created.push(t);
    }
    return map;
  }, [user.tasks]);

  const cells = useMemo(() => {
    const first = new Date(month);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);

  const monthDone = useMemo(
    () =>
      user.tasks.filter((t) => {
        const d = getDoneDate(t);
        return d && d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
      }).length,
    [user.tasks, month],
  );

  const info = byDay.get(selected) ?? { done: [], due: [], created: [] };
  const [sy, sm, sd] = selected.split("-").map(Number);
  const selectedDate = new Date(sy, sm - 1, sd);
  const todayKey = dayKey(today);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

  const toggle = (id: string) =>
    setUser((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? setTaskDone(t, !t.done) : t)),
    }));

  const moveMonth = (delta: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));

  const renderRow = (key: string, task: Task, extra?: string) => (
    <Row key={key} clr={task.color}>
      <IconButton
        size="small"
        onClick={() => toggle(task.id)}
        aria-label={task.done ? "완료 취소" : "완료로 체크"}
        sx={{ color: getFontColor(task.color) }}
      >
        {task.done ? <CheckCircleRounded /> : <RadioButtonUncheckedRounded />}
      </IconButton>
      <Box
        sx={{ flex: 1, minWidth: 0, cursor: "pointer" }}
        onClick={() => n(`/task/${task.id}`)}
      >
        <Typography
          fontWeight={700}
          noWrap
          sx={{ textDecoration: task.done ? "line-through" : "none" }}
        >
          {task.name}
        </Typography>
        {extra && (
          <Typography variant="caption" sx={{ opacity: 0.85 }}>
            {extra}
          </Typography>
        )}
      </Box>
    </Row>
  );

  return (
    <>
      <TopBar title="달력" />
      <Wrap>
        <Header>
          <IconButton onClick={() => moveMonth(-1)} aria-label="이전 달">
            <ChevronLeftRounded />
          </IconButton>
          <Box sx={{ textAlign: "center" }}>
            <Typography variant="h6" fontWeight={800}>
              {month.getFullYear()}년 {month.getMonth() + 1}월
            </Typography>
            <Typography variant="caption" sx={{ opacity: 0.75 }}>
              이번 달 완료 {monthDone}개
            </Typography>
          </Box>
          <IconButton onClick={() => moveMonth(1)} aria-label="다음 달">
            <ChevronRightRounded />
          </IconButton>
        </Header>
        <Box sx={{ display: "flex", justifyContent: "center", mb: 1 }}>
          <Chip
            icon={<TodayRounded />}
            label="오늘"
            size="small"
            onClick={() => {
              setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
              setSelected(todayKey);
            }}
          />
        </Box>

        <Grid>
          {WEEKDAYS.map((w, i) => (
            <Weekday key={w} sun={i === 0} sat={i === 6}>
              {w}
            </Weekday>
          ))}
          {cells.map((d) => {
            const k = dayKey(d);
            const di = byDay.get(k);
            const inMonth = d.getMonth() === month.getMonth();
            const pending = di?.due.filter((t) => !t.done).length ?? 0;
            const overdue =
              pending > 0 &&
              (d.getTime() < todayStart ||
                !!di?.due.some((t) => !t.done && new Date(t.deadline!).getTime() < Date.now()));
            return (
              <Cell
                key={k}
                type="button"
                onClick={() => {
                  setSelected(k);
                  if (!inMonth) setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                }}
                selected={k === selected}
                isToday={k === todayKey}
                dim={!inMonth}
                aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일`}
                data-testid={`day-${k}`}
              >
                <DayNum sun={d.getDay() === 0} sat={d.getDay() === 6}>
                  {d.getDate()}
                </DayNum>
                <Dots>
                  {di && di.done.length > 0 && <Dot kind="done">{di.done.length}</Dot>}
                  {pending > 0 && <Dot kind={overdue ? "late" : "due"}>{pending}</Dot>}
                </Dots>
              </Cell>
            );
          })}
        </Grid>
        <Legend>
          <span>
            <Dot kind="done">n</Dot> 완료한 일
          </span>
          <span>
            <Dot kind="due">n</Dot> 남은 일정
          </span>
          <span>
            <Dot kind="late">n</Dot> 놓친 일정
          </span>
        </Legend>

        <Section>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}>
            {selectedDate.getMonth() + 1}월 {selectedDate.getDate()}일 (
            {WEEKDAYS[selectedDate.getDay()]})
          </Typography>

          <SubTitle>
            <CheckCircleRounded fontSize="small" /> 완료한 일 {info.done.length}개
          </SubTitle>
          {info.done.length === 0 && <Empty>이 날 완료한 일이 없어요</Empty>}
          {info.done.map((t) => {
            const d = getDoneDate(t);
            return renderRow(`d-${t.id}`, t, d ? `${timeText(d)} 완료` : undefined);
          })}

          <SubTitle>
            <EventRounded fontSize="small" /> 이 날 일정(마감) {info.due.length}개
          </SubTitle>
          {info.due.length === 0 && <Empty>마감이 잡힌 일이 없어요</Empty>}
          {info.due.map((t) => (
            renderRow(
              `u-${t.id}`,
              t,
              `${timeText(new Date(t.deadline!))} 마감${t.done ? " · 완료" : ""}`,
            )
          ))}

          <SubTitle>
            <AddTaskRounded fontSize="small" /> 이 날 추가한 일 {info.created.length}개
          </SubTitle>
          {info.created.length === 0 && <Empty>추가한 일이 없어요</Empty>}
          {info.created.map((t) => renderRow(`c-${t.id}`, t, `${timeText(new Date(t.date))} 추가`))}
        </Section>
      </Wrap>
    </>
  );
};

export default Calendar;

const Wrap = styled.div`
  max-width: 640px;
  margin: 0 auto;
  padding: 0 12px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
`;

const Weekday = styled.div<{ sun?: boolean; sat?: boolean }>`
  text-align: center;
  font-size: 13px;
  font-weight: 700;
  padding: 4px 0;
  color: ${({ sun, sat }) => (sun ? "#ff6b6b" : sat ? "#5aa9ff" : "inherit")};
  opacity: 0.9;
`;

const Cell = styled.button<{ selected: boolean; isToday: boolean; dim: boolean }>`
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  min-height: 56px;
  border-radius: 12px;
  padding: 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  opacity: ${({ dim }) => (dim ? 0.35 : 1)};
  background: ${({ selected, theme }) =>
    selected ? `${theme.primary}55` : theme.darkmode ? "#ffffff0d" : "#0000000a"};
  border: 2px solid
    ${({ isToday, theme }) => (isToday ? theme.primary : "transparent")};
  transition: background 0.2s;
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.primary};
  }
`;

const DayNum = styled.span<{ sun: boolean; sat: boolean }>`
  font-size: 14px;
  font-weight: 700;
  color: ${({ sun, sat }) => (sun ? "#ff6b6b" : sat ? "#5aa9ff" : "inherit")};
`;

const Dots = styled.div`
  display: flex;
  gap: 2px;
  flex-wrap: wrap;
  justify-content: center;
`;

const DOT_COLORS = { done: "#2ecc71", due: "#f5a623", late: "#ff4d4f" };

const Dot = styled.span<{ kind: "done" | "due" | "late" }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 800;
  color: #fff;
  background: ${({ kind }) => DOT_COLORS[kind]};
`;

const Legend = styled.div`
  display: flex;
  gap: 12px;
  justify-content: center;
  flex-wrap: wrap;
  font-size: 12px;
  margin: 10px 0 4px;
  opacity: 0.85;
  & span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
`;

const Section = styled.div`
  margin-top: 16px;
`;

const SubTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  margin: 14px 0 6px;
  opacity: 0.9;
`;

const Empty = styled.div`
  font-size: 14px;
  opacity: 0.6;
  padding: 4px 2px;
`;

const Row = styled.div<{ clr: string }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px 6px 4px;
  margin-bottom: 6px;
  border-radius: 12px;
  background: ${({ clr }) => clr};
  color: ${({ clr }) => getFontColor(clr)};
`;
