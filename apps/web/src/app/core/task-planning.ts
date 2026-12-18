import type { TaskPriority, TaskStatus } from './vault-items.service';

export interface CalendarTaskPayload {
  readonly title: string;
  readonly dueDate: string | null;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly updatedAt?: string;
}

export interface CalendarTask {
  readonly id: string;
  readonly payload: CalendarTaskPayload;
}

export interface CalendarDay<TTask extends CalendarTask = CalendarTask> {
  readonly date: string;
  readonly dayOfMonth: number;
  readonly inCurrentMonth: boolean;
  readonly isToday: boolean;
  readonly tasks: readonly TTask[];
}

export interface CalendarWeek<TTask extends CalendarTask = CalendarTask> {
  readonly days: readonly CalendarDay<TTask>[];
}

export interface MonthCalendar<TTask extends CalendarTask = CalendarTask> {
  readonly year: number;
  readonly month: number;
  readonly weeks: readonly CalendarWeek<TTask>[];
}

export interface ParsedDateOnly {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export function parseDateOnly(value: string): ParsedDateOnly | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value.trim());
  if (match === null) return null;
  const year = Number.parseInt(match[1] ?? '', 10);
  const month = Number.parseInt(match[2] ?? '', 10);
  const day = Number.parseInt(match[3] ?? '', 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const check = new Date(0);
  check.setUTCHours(0, 0, 0, 0);
  check.setUTCFullYear(year, month - 1, day);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function utcDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, monthIndex, day);
  return date;
}

function formatUtcDate(date: Date): string {
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function formatLocalDateKey(date: Date = new Date()): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isDateInMonth(dateKey: string, year: number, month: number): boolean {
  const parts = parseDateOnly(dateKey);
  return parts !== null && parts.year === year && parts.month === month;
}

function statusRank(status: TaskStatus): number {
  return status === 'todo' ? 0 : status === 'doing' ? 1 : 2;
}

function priorityRank(priority: TaskPriority): number {
  return priority === 'high' ? 0 : priority === 'medium' ? 1 : 2;
}

function compareCalendarTasks<TTask extends CalendarTask>(left: TTask, right: TTask): number {
  const status = statusRank(left.payload.status) - statusRank(right.payload.status);
  if (status !== 0) return status;
  const priority = priorityRank(left.payload.priority) - priorityRank(right.payload.priority);
  if (priority !== 0) return priority;
  const title = left.payload.title.localeCompare(right.payload.title);
  if (title !== 0) return title;
  const updated = (right.payload.updatedAt ?? '').localeCompare(left.payload.updatedAt ?? '');
  if (updated !== 0) return updated;
  return left.id.localeCompare(right.id);
}

export function keyTasksByDueDate<TTask extends CalendarTask>(
  tasks: readonly TTask[],
): ReadonlyMap<string, readonly TTask[]> {
  const grouped = new Map<string, TTask[]>();
  for (const task of tasks) {
    const dueDate = task.payload.dueDate;
    if (dueDate === null) continue;
    const trimmed = dueDate.trim();
    if (parseDateOnly(trimmed) === null) continue;
    const matching = grouped.get(trimmed);
    if (matching === undefined) grouped.set(trimmed, [task]);
    else matching.push(task);
  }
  const sorted = new Map<string, readonly TTask[]>();
  for (const [date, matching] of grouped) {
    sorted.set(date, [...matching].sort(compareCalendarTasks));
  }
  return sorted;
}

export function buildMonthCalendar<TTask extends CalendarTask>(
  year: number,
  month: number,
  tasks: readonly TTask[],
  today: Date | string = new Date(),
): MonthCalendar<TTask> {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new RangeError('Year must be an integer between 1 and 9999.');
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError('Month must be an integer between 1 and 12.');
  }
  const tasksByDate = keyTasksByDueDate(tasks);
  let todayKey: string | null;
  if (typeof today === 'string') {
    todayKey = parseDateOnly(today) === null ? null : today.trim();
  } else {
    todayKey = formatLocalDateKey(today);
  }
  const firstOfMonth = utcDate(year, month - 1, 1);
  const lastOfMonth = utcDate(year, month, 0);
  const gridStart = utcDate(year, month - 1, 1 - firstOfMonth.getUTCDay());
  const gridEnd = utcDate(
    year,
    month - 1,
    lastOfMonth.getUTCDate() + (6 - lastOfMonth.getUTCDay()),
  );
  const weeks: CalendarWeek<TTask>[] = [];
  let currentWeek: CalendarDay<TTask>[] = [];
  const cursor = new Date(gridStart.getTime());
  while (cursor.getTime() <= gridEnd.getTime()) {
    const date = formatUtcDate(cursor);
    currentWeek.push({
      date,
      dayOfMonth: cursor.getUTCDate(),
      inCurrentMonth: cursor.getUTCFullYear() === year && cursor.getUTCMonth() === month - 1,
      isToday: todayKey !== null && date === todayKey,
      tasks: tasksByDate.get(date) ?? [],
    });
    if (currentWeek.length === 7) {
      weeks.push({ days: currentWeek });
      currentWeek = [];
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return { year, month, weeks };
}

export function buildMonthCalendarForDate<TTask extends CalendarTask>(
  anchor: Date,
  tasks: readonly TTask[],
  today: Date | string = new Date(),
): MonthCalendar<TTask> {
  return buildMonthCalendar(anchor.getFullYear(), anchor.getMonth() + 1, tasks, today);
}

export interface TemplateSubtaskDraft {
  readonly title: string;
  readonly done: boolean;
}

export interface DeveloperTaskTemplate {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly notes: string;
  readonly priority: TaskPriority;
  readonly tags: readonly string[];
  readonly subtasks: readonly string[];
}

export interface DeveloperTaskTemplateDraft {
  readonly templateId: string;
  readonly name: string;
  readonly title: string;
  readonly notes: string;
  readonly priority: TaskPriority;
  readonly tags: string[];
  readonly subtasks: TemplateSubtaskDraft[];
}

function createTemplate(
  id: string,
  name: string,
  title: string,
  notes: string,
  priority: TaskPriority,
  tags: readonly string[],
  subtasks: readonly string[],
): DeveloperTaskTemplate {
  return Object.freeze({
    id,
    name,
    title,
    notes,
    priority,
    tags: Object.freeze([...tags]),
    subtasks: Object.freeze([...subtasks]),
  });
}

export const DEVELOPER_TASK_TEMPLATES: readonly DeveloperTaskTemplate[] = Object.freeze([
  createTemplate(
    'bug-fix',
    'Bug Fix',
    'Fix bug',
    'Reproduce, isolate, fix and verify the issue before closing.',
    'high',
    ['bug', 'regression', 'triage'],
    [
      'Reproduce the bug with clear steps',
      'Identify root cause and affected scope',
      'Implement a minimal fix',
      'Add or update regression tests',
      'Verify fix and document outcome',
    ],
  ),
  createTemplate(
    'feature-development',
    'Feature Development',
    'Develop feature',
    'Define scope, implement incrementally and verify the feature end to end.',
    'medium',
    ['feature', 'enhancement', 'planning'],
    [
      'Clarify requirements and acceptance criteria',
      'Design the implementation approach',
      'Implement the feature',
      'Add or update tests',
      'Update documentation and review changes',
    ],
  ),
  createTemplate(
    'code-review',
    'Code Review',
    'Review code changes',
    'Review correctness, security, maintainability and test coverage.',
    'medium',
    ['review', 'quality', 'checklist'],
    [
      'Read changed files and understand intent',
      'Check correctness and edge cases',
      'Check security and error handling',
      'Verify tests cover the change',
      'Leave actionable review comments',
    ],
  ),
  createTemplate(
    'deployment',
    'Deployment',
    'Prepare deployment',
    'Confirm release readiness, deploy safely and verify production health.',
    'high',
    ['deployment', 'release', 'rollback'],
    [
      'Confirm release scope and approvals',
      'Run pre-deployment checks',
      'Create a backup and rollback plan',
      'Deploy the release',
      'Verify health and monitor logs',
    ],
  ),
  createTemplate(
    'api-testing',
    'API Testing',
    'Test API endpoints',
    'Validate API behavior, contracts, errors and edge cases.',
    'medium',
    ['api', 'testing', 'contract'],
    [
      'List endpoints and required scenarios',
      'Test valid requests and responses',
      'Test validation and error responses',
      'Verify authentication and authorization',
      'Capture results and file issues',
    ],
  ),
  createTemplate(
    'research-experiment',
    'Research Experiment',
    'Run research experiment',
    'Define a question, test assumptions and record findings.',
    'low',
    ['research', 'experiment', 'spike'],
    [
      'Define the question and hypothesis',
      'Choose method and success criteria',
      'Run the experiment',
      'Analyze results and limitations',
      'Summarize findings and next steps',
    ],
  ),
]);

export function findDeveloperTaskTemplate(templateId: string): DeveloperTaskTemplate | undefined {
  return DEVELOPER_TASK_TEMPLATES.find((template) => template.id === templateId);
}

export function applyDeveloperTaskTemplate(templateId: string): DeveloperTaskTemplateDraft | null {
  const template = findDeveloperTaskTemplate(templateId);
  if (template === undefined) return null;
  return {
    templateId: template.id,
    name: template.name,
    title: template.title,
    notes: template.notes,
    priority: template.priority,
    tags: [...template.tags],
    subtasks: template.subtasks.map((title) => ({ title, done: false })),
  };
}
