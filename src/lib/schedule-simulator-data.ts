import type {
  ScheduleTask,
  ScheduleTeacher,
} from "@/lib/schedule-simulator";
import type { StructureCsvPreview } from "@/lib/structure-csv-preview";

export type ScheduleSimulatorData = {
  teachers: ScheduleTeacher[];
  tasks: ScheduleTask[];
};

export type StructureScheduleImportResult = {
  data: ScheduleSimulatorData;
  imported_count: number;
  skipped_count: number;
  no_offer_count: number;
};

const MAX_IMPORTED_STRUCTURE_TASKS = 250;

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleUpperCase("es");
}

export function mergeStructureIntoScheduleSimulator(
  preview: StructureCsvPreview,
  current: ScheduleSimulatorData,
): StructureScheduleImportResult {
  const teachers = [...current.teachers];
  const tasksById = new Map(current.tasks.map((task) => [task.id, task]));
  const teachersByName = new Map(
    teachers.map((teacher) => [normalizeName(teacher.name), teacher]),
  );
  const teacherIds = new Set(teachers.map((teacher) => teacher.id));
  let imported_count = 0;
  let skipped_count = 0;
  let no_offer_count = 0;

  for (const row of preview.rows) {
    const values = row.values;
    const teacherName = (values[9] ?? "").trim();
    if (["NA", "N/A", "N_A", "NO OFERTAR", "NO_OFERTAR"].includes(normalizeName(teacherName))) {
      no_offer_count += 1;
      continue;
    }
    const subject = (values[7] ?? "").trim() || (values[5] ?? "").trim();
    const group = (values[4] ?? "").trim();
    const weeklyHours = Number((values[15] ?? "").trim().replace(",", "."));
    const room = (values[17] ?? "").trim() || `Sin aula · fila ${row.line}`;
    if (
      !subject ||
      subject.length > 150 ||
      !group ||
      group.length > 50 ||
      room.length > 80 ||
      teacherName.length > 100 ||
      !Number.isFinite(weeklyHours) ||
      weeklyHours <= 0 ||
      weeklyHours > 40
    ) {
      skipped_count += 1;
      continue;
    }
    if (imported_count >= MAX_IMPORTED_STRUCTURE_TASKS) {
      skipped_count += 1;
      continue;
    }
    let teacherId = `missing-structure-teacher-${row.line}`;
    if (teacherName) {
      const normalizedName = normalizeName(teacherName);
      const existing = teachersByName.get(normalizedName);
      if (existing) {
        teacherId = existing.id;
      } else {
        if (teachers.length >= 250) {
          skipped_count += 1;
          continue;
        }
        let id = `structure-teacher-${row.line}`;
        let suffix = 1;
        while (teacherIds.has(id)) {
          id = `structure-teacher-${row.line}-${suffix}`;
          suffix += 1;
        }
        const teacher = {
          id,
          name: teacherName,
          preferences: [],
        };
        teachers.push(teacher);
        teacherIds.add(id);
        teachersByName.set(normalizedName, teacher);
        teacherId = teacher.id;
      }
    }
    tasksById.set(`structure-row-${row.line}`, {
      id: `structure-row-${row.line}`,
      subject,
      teacher_id: teacherId,
      group,
      room,
      duration_minutes: 0,
      weekly_hours: weeklyHours,
    });
    imported_count += 1;
  }

  return {
    data: { teachers, tasks: [...tasksById.values()] },
    imported_count,
    skipped_count,
    no_offer_count,
  };
}

export function createDemoScheduleData(): ScheduleSimulatorData {
  return {
    teachers: [
      {
        id: "demo-ana",
        name: "Ana Torres (demo)",
        preferences: [
          { day: 1, start: 480, end: 600, priority: 10 },
          { day: 2, start: 540, end: 600, priority: 6 },
          { day: 3, start: 480, end: 540, priority: 7 },
        ],
      },
      {
        id: "demo-bruno",
        name: "Bruno Díaz (demo)",
        preferences: [
          { day: 1, start: 540, end: 600, priority: 7 },
          { day: 3, start: 780, end: 840, priority: 5 },
          { day: 4, start: 480, end: 600, priority: 10 },
        ],
      },
      {
        id: "demo-carla",
        name: "Carla León (demo)",
        preferences: [
          { day: 1, start: 780, end: 840, priority: 5 },
          { day: 2, start: 480, end: 600, priority: 10 },
          { day: 5, start: 600, end: 720, priority: 8 },
        ],
      },
    ],
    tasks: [
      { id: "demo-task-1", subject: "Álgebra", teacher_id: "demo-ana", group: "2IM1", room: "Aula A", duration_minutes: 120 },
      { id: "demo-task-2", subject: "Cálculo", teacher_id: "demo-ana", group: "2IM2", room: "Aula B", duration_minutes: 60 },
      { id: "demo-task-3", subject: "Física", teacher_id: "demo-bruno", group: "2IM1", room: "Laboratorio 1", duration_minutes: 120 },
      { id: "demo-task-4", subject: "Química", teacher_id: "demo-bruno", group: "2IM3", room: "Laboratorio 1", duration_minutes: 60 },
      { id: "demo-task-5", subject: "Programación", teacher_id: "demo-carla", group: "4IM1", room: "Laboratorio 2", duration_minutes: 120 },
      { id: "demo-task-6", subject: "Estadística", teacher_id: "demo-carla", group: "4IM2", room: "Aula A", duration_minutes: 60 },
    ],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPreference(value: unknown) {
  return isRecord(value) &&
    Number.isInteger(value.day) &&
    Number(value.day) >= 1 &&
    Number(value.day) <= 5 &&
    Number.isInteger(value.start) &&
    Number(value.start) >= 0 &&
    Number(value.start) < 1440 &&
    Number.isInteger(value.end) &&
    Number(value.end) <= 1440 &&
    Number(value.end) > Number(value.start) &&
    Number.isFinite(value.priority) &&
    Number(value.priority) >= 0 &&
    Number(value.priority) <= 10;
}

function isTeacher(value: unknown): value is ScheduleTeacher {
  return isRecord(value) &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    value.id.length <= 100 &&
    typeof value.name === "string" &&
    value.name.trim().length > 0 &&
    value.name.length <= 100 &&
    Array.isArray(value.preferences) &&
    value.preferences.length <= 1000 &&
    value.preferences.every(isPreference);
}

function isTask(value: unknown): value is ScheduleTask {
  if (!isRecord(value)) return false;
  const hasWeeklyHours = value.weekly_hours !== undefined;
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    value.id.length <= 100 &&
    typeof value.subject === "string" &&
    value.subject.trim().length > 0 &&
    value.subject.length <= 150 &&
    typeof value.teacher_id === "string" &&
    value.teacher_id.length > 0 &&
    typeof value.group === "string" &&
    value.group.trim().length > 0 &&
    value.group.length <= 50 &&
    typeof value.room === "string" &&
    value.room.trim().length > 0 &&
    value.room.length <= 80 &&
    Number.isInteger(value.duration_minutes) &&
    Number(value.duration_minutes) >= 0 &&
    Number(value.duration_minutes) <= 600 &&
    (hasWeeklyHours
      ? Number.isFinite(value.weekly_hours) &&
        Number(value.weekly_hours) > 0 &&
        Number(value.weekly_hours) <= 40
      : Number(value.duration_minutes) > 0)
  );
}

export function parseScheduleSimulatorData(raw: string): ScheduleSimulatorData {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Los datos guardados localmente no tienen formato JSON válido.");
  }
  if (
    !isRecord(value) ||
    !Array.isArray(value.teachers) ||
    value.teachers.length > 250 ||
    !value.teachers.every(isTeacher) ||
    !Array.isArray(value.tasks) ||
    value.tasks.length > 1000 ||
    !value.tasks.every(isTask)
  ) {
    throw new Error("Los datos locales del simulador están incompletos o tienen un formato desconocido.");
  }
  const teacherIds = value.teachers.map((teacher) => teacher.id);
  const taskIds = value.tasks.map((task) => task.id);
  if (new Set(teacherIds).size !== teacherIds.length || new Set(taskIds).size !== taskIds.length) {
    throw new Error("Los datos locales del simulador contienen identificadores repetidos.");
  }
  return { teachers: value.teachers, tasks: value.tasks };
}
