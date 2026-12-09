export type SchedulePreference = {
  day: number;
  start: number;
  end: number;
  priority: number;
};

export type ScheduleTeacher = {
  id: string;
  name: string;
  preferences: SchedulePreference[];
};

export type ScheduleTask = {
  id: string;
  subject: string;
  teacher_id: string;
  group: string;
  room: string;
  duration_minutes: number;
  weekly_hours?: number;
};

export type ScheduledTask = ScheduleTask & {
  day: number;
  start: number;
  end: number;
  preference_priority: number;
  source_task_id: string;
  session_number: number;
  session_count: number;
};

export type ScheduleSimulationResult = {
  scheduled: ScheduledTask[];
  unscheduled: {
    task: ScheduleTask;
    reason: string;
    session_number?: number;
  }[];
  searched_states: number;
  search_complete: boolean;
};

type Candidate = {
  day: number;
  start: number;
  end: number;
  preference_priority: number;
};

const DAYS = [1, 2, 3, 4, 5];
const DAY_START = 7 * 60;
const DAY_END = 21 * 60;
const MAX_CONTINUOUS_MINUTES = 120;
const MAX_DAILY_MINUTES = 3 * 60;
const SEARCH_BUDGET = 40_000;
const VALID_SESSION_MINUTES = [120, 90, 60];

export function decomposeWeeklyHours(hours: number) {
  if (!Number.isFinite(hours) || hours <= 0 || hours > 40) return [];
  let remaining = Math.round(hours * 60);
  const sessions: number[] = [];
  while (remaining > 0) {
    const duration = VALID_SESSION_MINUTES.find((minutes) => minutes <= remaining);
    if (!duration) return [];
    sessions.push(duration);
    remaining -= duration;
  }
  return sessions;
}

function expandWeeklyTasks(tasks: ScheduleTask[]) {
  const sessions: (ScheduleTask & {
    source_task_id: string;
    session_number: number;
    session_count: number;
  })[] = [];
  const unscheduled: ScheduleSimulationResult["unscheduled"] = [];
  for (const task of tasks) {
    if (task.weekly_hours === undefined) {
      sessions.push({
        ...task,
        source_task_id: task.id,
        session_number: 1,
        session_count: 1,
      });
      continue;
    }
    const durations = decomposeWeeklyHours(task.weekly_hours);
    if (!durations.length) {
      unscheduled.push({
        task,
        reason: "Las horas semanales no se pueden descomponer en bloques de 1, 1.5 o 2 horas.",
      });
      continue;
    }
    durations.forEach((duration, index) => {
      sessions.push({
        ...task,
        id: `${task.id}::sesion-${index + 1}`,
        source_task_id: task.id,
        session_number: index + 1,
        session_count: durations.length,
        duration_minutes: duration,
      });
    });
  }
  return { sessions, unscheduled };
}

function intervalsOverlap(left: Candidate, right: Candidate) {
  return left.day === right.day && left.start < right.end && left.end > right.start;
}

function createCandidates(task: ScheduleTask, teacher: ScheduleTeacher | undefined) {
  if (!teacher || task.duration_minutes <= 0 || task.duration_minutes > MAX_CONTINUOUS_MINUTES) {
    return [];
  }
  const candidates = new Map<string, Candidate>();
  const preferences = teacher.preferences.length
    ? teacher.preferences
    : DAYS.map((day) => ({
        day,
        start: DAY_START,
        end: DAY_END,
        priority: 0,
      }));
  for (const preference of preferences) {
    if (!DAYS.includes(preference.day)) continue;
    const earliest = Math.max(DAY_START, Math.ceil(preference.start / 30) * 30);
    const latest = Math.min(DAY_END, preference.end);
    for (let start = earliest; start + task.duration_minutes <= latest; start += 30) {
      const candidate = {
        day: preference.day,
        start,
        end: start + task.duration_minutes,
        preference_priority: Math.max(0, preference.priority),
      };
      const key = `${candidate.day}:${candidate.start}:${candidate.end}`;
      const current = candidates.get(key);
      if (!current || candidate.preference_priority > current.preference_priority) {
        candidates.set(key, candidate);
      }
    }
  }
  return [...candidates.values()].sort((left, right) =>
    right.preference_priority - left.preference_priority ||
    left.day - right.day ||
    left.start - right.start,
  );
}

function canPlace(candidate: Candidate, task: ScheduleTask, scheduled: ScheduledTask[]) {
  const teacherEntries = scheduled.filter((entry) => entry.teacher_id === task.teacher_id);
  if (scheduled.some((entry) =>
    (entry.group === task.group || entry.room === task.room) &&
    intervalsOverlap(candidate, entry),
  )) return false;
  if (teacherEntries.some((entry) => intervalsOverlap(candidate, entry))) return false;
  const dailyMinutes = teacherEntries
    .filter((entry) => entry.day === candidate.day)
    .reduce((sum, entry) => sum + entry.duration_minutes, 0);
  return dailyMinutes + task.duration_minutes <= MAX_DAILY_MINUTES;
}

function compareSolutions(left: ScheduledTask[], right: ScheduledTask[]) {
  if (left.length !== right.length) return left.length - right.length;
  const leftMinutes = left.reduce((sum, entry) => sum + entry.duration_minutes, 0);
  const rightMinutes = right.reduce((sum, entry) => sum + entry.duration_minutes, 0);
  if (leftMinutes !== rightMinutes) return leftMinutes - rightMinutes;
  const leftPriority = left.reduce(
    (sum, entry) => sum + entry.preference_priority * entry.duration_minutes,
    0,
  );
  const rightPriority = right.reduce(
    (sum, entry) => sum + entry.preference_priority * entry.duration_minutes,
    0,
  );
  if (leftPriority !== rightPriority) return leftPriority - rightPriority;
  const leftStart = left.reduce((sum, entry) => sum + entry.day * 1440 + entry.start, 0);
  const rightStart = right.reduce((sum, entry) => sum + entry.day * 1440 + entry.start, 0);
  return rightStart - leftStart;
}

export function simulateSchedule(
  tasks: ScheduleTask[],
  teachers: ScheduleTeacher[],
): ScheduleSimulationResult {
  const teachersById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
  const expanded = expandWeeklyTasks(tasks);
  const options = expanded.sessions.map((task) => ({
    task,
    candidates: createCandidates(task, teachersById.get(task.teacher_id)),
  }));
  const ordered = [...options].sort((left, right) =>
    left.candidates.length - right.candidates.length ||
    right.task.duration_minutes - left.task.duration_minutes ||
    left.task.id.localeCompare(right.task.id),
  );
  let best: ScheduledTask[] = [];
  const current: ScheduledTask[] = [];
  let searched_states = 0;
  let budgetExceeded = false;
  const remainingCounts = Array.from({ length: ordered.length + 1 }, () => 0);
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    remainingCounts[index] = remainingCounts[index + 1] + (ordered[index].candidates.length ? 1 : 0);
  }

  function search(index: number) {
    if (searched_states >= SEARCH_BUDGET) {
      budgetExceeded = true;
      return;
    }
    searched_states += 1;
    if (current.length + remainingCounts[index] < best.length) return;
    if (index === ordered.length) {
      if (compareSolutions(current, best) > 0) best = [...current];
      return;
    }

    const { task, candidates } = ordered[index];
    for (const candidate of candidates) {
      if (!canPlace(candidate, task, current)) continue;
      current.push({ ...task, ...candidate });
      search(index + 1);
      current.pop();
      if (budgetExceeded) break;
    }
    search(index + 1);
  }

  search(0);
  const scheduledIds = new Set(best.map((entry) => entry.id));
  const unscheduled = expanded.sessions
    .filter((task) => !scheduledIds.has(task.id))
    .map((task) => {
      const teacher = teachersById.get(task.teacher_id);
      return {
        task: tasks.find((source) => source.id === task.source_task_id) ?? task,
        session_number: task.session_number,
        reason: !teacher
          ? "El docente no existe en los datos simulados."
          : task.duration_minutes > MAX_CONTINUOUS_MINUTES
            ? "La sesión excede el máximo simulado de 2 horas continuas."
            : options.find((option) => option.task.id === task.id)?.candidates.length === 0
              ? "La sesión no cabe en el horario preferido ni en la ventana simulada."
              : "No se encontró un espacio compatible sin traslapes o dentro del límite diario simulado.",
      };
    });

  return {
    scheduled: best
      .sort((left, right) =>
        left.day - right.day ||
        left.start - right.start ||
        left.group.localeCompare(right.group),
      )
      .map((entry) => ({
        ...entry,
        source_task_id: entry.source_task_id,
        session_number: entry.session_number,
        session_count: entry.session_count,
      })),
    unscheduled: [...expanded.unscheduled, ...unscheduled],
    searched_states,
    search_complete: !budgetExceeded,
  };
}

export function formatMinutes(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function parseTimeToMinutes(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}
