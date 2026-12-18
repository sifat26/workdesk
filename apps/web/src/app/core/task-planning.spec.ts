import { describe, expect, it } from 'vitest';
import type { TaskPriority, TaskStatus } from './vault-items.service';
import {
  applyDeveloperTaskTemplate,
  buildMonthCalendar,
  buildMonthCalendarForDate,
  DEVELOPER_TASK_TEMPLATES,
  formatLocalDateKey,
  isDateInMonth,
  keyTasksByDueDate,
  parseDateOnly,
  type CalendarDay,
  type CalendarTask,
  type MonthCalendar,
} from './task-planning';

interface TaskOptions {
  readonly title?: string;
  readonly status?: TaskStatus;
  readonly priority?: TaskPriority;
  readonly updatedAt?: string;
}

function task(id: string, dueDate: string | null, options: TaskOptions = {}): CalendarTask {
  return {
    id,
    payload: {
      title: options.title ?? id,
      dueDate,
      status: options.status ?? 'todo',
      priority: options.priority ?? 'medium',
      updatedAt: options.updatedAt ?? '2026-12-18T12:00:00.000Z',
    },
  };
}

function allDays<TTask extends CalendarTask>(calendar: MonthCalendar<TTask>): CalendarDay<TTask>[] {
  return calendar.weeks.flatMap((week) => week.days);
}

describe('task planning calendar helpers', () => {
  it('builds full Sunday-Saturday weeks across month and year boundaries', () => {
    const calendar = buildMonthCalendar(2026, 12, [], '2026-12-18');

    expect(calendar.year).toBe(2026);
    expect(calendar.month).toBe(12);
    expect(calendar.weeks).toHaveLength(5);
    expect(calendar.weeks.every((week) => week.days.length === 7)).toBe(true);

    const days = allDays(calendar);
    expect(days).toHaveLength(35);
    expect(days[0]?.date).toBe('2026-11-29');
    expect(days[0]?.inCurrentMonth).toBe(false);
    expect(days[1]?.date).toBe('2026-11-30');
    expect(days[2]?.date).toBe('2026-12-01');
    expect(days[2]?.inCurrentMonth).toBe(true);
    expect(days[32]?.date).toBe('2026-12-31');
    expect(days[33]?.date).toBe('2027-01-01');
    expect(days[33]?.inCurrentMonth).toBe(false);
    expect(days[34]?.date).toBe('2027-01-02');
    expect(days[34]?.inCurrentMonth).toBe(false);
    expect(days.filter((day) => day.inCurrentMonth)).toHaveLength(31);
    for (const day of days) {
      const weekday = new Date(`${day.date}T00:00:00.000Z`).getUTCDay();
      const index = days.indexOf(day);
      expect(weekday).toBe(index % 7);
    }
  });

  it('emits six weeks when the month requires six Sunday-Saturday rows', () => {
    const calendar = buildMonthCalendar(2026, 8, [], '2026-08-15');
    const days = allDays(calendar);

    expect(calendar.weeks).toHaveLength(6);
    expect(days).toHaveLength(42);
    expect(days[0]?.date).toBe('2026-07-26');
    expect(days[41]?.date).toBe('2026-09-05');
  });

  it('handles leap-year February and non-leap February', () => {
    const leap = buildMonthCalendar(2024, 2, [], '2024-02-10');
    const leapDays = allDays(leap);

    expect(leapDays[0]?.date).toBe('2024-01-28');
    expect(leapDays.at(-1)?.date).toBe('2024-03-02');
    expect(leapDays.filter((day) => day.inCurrentMonth)).toHaveLength(29);
    expect(leapDays.some((day) => day.date === '2024-02-29' && day.inCurrentMonth)).toBe(true);

    const common = buildMonthCalendar(2023, 2, [], '2023-02-10');
    const commonDays = allDays(common);

    expect(commonDays.filter((day) => day.inCurrentMonth)).toHaveLength(28);
    expect(commonDays.some((day) => day.date === '2023-02-29')).toBe(false);

    expect(parseDateOnly('2024-02-29')).not.toBeNull();
    expect(parseDateOnly('2023-02-29')).toBeNull();
    expect(parseDateOnly('2100-02-29')).toBeNull();
    expect(parseDateOnly('2000-02-29')).not.toBeNull();
  });

  it('places sorted tasks on their due-date cells and ignores missing/invalid due dates', () => {
    const tasks: CalendarTask[] = [
      task('done-high', '2026-12-18', { title: 'Z done', status: 'done', priority: 'high' }),
      task('doing-low', '2026-12-18', { title: 'B doing', status: 'doing', priority: 'low' }),
      task('todo-high-b', '2026-12-18', { title: 'B todo', status: 'todo', priority: 'high' }),
      task('todo-high-a', '2026-12-18', { title: 'A todo', status: 'todo', priority: 'high' }),
      task('trailing', '2027-01-02', { title: 'Trailing task' }),
      task('missing', null, { title: 'No due date' }),
      task('invalid-date', '2026-02-30', { title: 'Invalid calendar date' }),
      task('invalid-format', 'not-a-date', { title: 'Invalid format' }),
      task('empty', '   ', { title: 'Blank due date' }),
    ];
    const calendar = buildMonthCalendar(2026, 12, tasks, '2026-12-18');
    const days = allDays(calendar);
    const selected = days.find((day) => day.date === '2026-12-18');
    const trailing = days.find((day) => day.date === '2027-01-02');

    expect(selected?.tasks.map((entry) => entry.id)).toEqual([
      'todo-high-a',
      'todo-high-b',
      'doing-low',
      'done-high',
    ]);
    expect(trailing?.tasks.map((entry) => entry.id)).toEqual(['trailing']);
    expect(days.reduce((count, day) => count + day.tasks.length, 0)).toBe(5);
  });

  it('keys valid tasks by due date with sorted groups', () => {
    const tasks: CalendarTask[] = [
      task('later', '2026-12-19'),
      task('day-done', '2026-12-18', { status: 'done' }),
      task('day-high', '2026-12-18', { priority: 'high' }),
      task('invalid', '2026-13-01'),
      task('missing', null),
    ];
    const keyed = keyTasksByDueDate(tasks);

    expect([...keyed.keys()]).toEqual(['2026-12-19', '2026-12-18']);
    expect(keyed.get('2026-12-18')?.map((entry) => entry.id)).toEqual(['day-high', 'day-done']);
    expect(keyed.get('2026-12-19')?.map((entry) => entry.id)).toEqual(['later']);
    expect(keyed.has('2026-13-01')).toBe(false);
  });

  it('marks today using the supplied date key or local date parts', () => {
    const fromKey = buildMonthCalendar(2026, 12, [], '2026-12-18');
    expect(
      allDays(fromKey)
        .filter((day) => day.isToday)
        .map((day) => day.date),
    ).toEqual(['2026-12-18']);

    const localToday = new Date(2026, 11, 18, 23, 30);
    expect(formatLocalDateKey(localToday)).toBe('2026-12-18');
    const fromDate = buildMonthCalendar(2026, 12, [], localToday);
    expect(
      allDays(fromDate)
        .filter((day) => day.isToday)
        .map((day) => day.date),
    ).toEqual(['2026-12-18']);

    const invalidToday = buildMonthCalendar(2026, 12, [], 'invalid');
    expect(allDays(invalidToday).some((day) => day.isToday)).toBe(false);
  });

  it('builds from an anchor date and checks month membership', () => {
    const calendar = buildMonthCalendarForDate(new Date(2026, 11, 20), [], '2026-12-18');

    expect(calendar.year).toBe(2026);
    expect(calendar.month).toBe(12);
    expect(isDateInMonth('2026-12-18', 2026, 12)).toBe(true);
    expect(isDateInMonth('2027-01-01', 2026, 12)).toBe(false);
    expect(isDateInMonth('invalid', 2026, 12)).toBe(false);
  });

  it('rejects invalid year and month inputs', () => {
    expect(() => buildMonthCalendar(2026, 0, [])).toThrow(RangeError);
    expect(() => buildMonthCalendar(2026, 13, [])).toThrow(RangeError);
    expect(() => buildMonthCalendar(2026.5, 12, [])).toThrow(RangeError);
    expect(() => buildMonthCalendar(0, 12, [])).toThrow(RangeError);
  });
});

describe('developer task templates', () => {
  const expectedNames = [
    'Bug Fix',
    'Feature Development',
    'Code Review',
    'Deployment',
    'API Testing',
    'Research Experiment',
  ];

  it('exports all six exact templates with recommended starter content', () => {
    expect(DEVELOPER_TASK_TEMPLATES.map((template) => template.name)).toEqual(expectedNames);
    expect(new Set(DEVELOPER_TASK_TEMPLATES.map((template) => template.id)).size).toBe(6);

    for (const template of DEVELOPER_TASK_TEMPLATES) {
      expect(template.title.trim().length).toBeGreaterThan(0);
      expect(template.notes.trim().length).toBeGreaterThan(0);
      expect(template.tags.length).toBeGreaterThan(0);
      expect(template.subtasks.length).toBeGreaterThan(0);
      expect(template.tags.every((tag) => tag.trim().length > 0)).toBe(true);
      expect(template.subtasks.every((subtask) => subtask.trim().length > 0)).toBe(true);
      expect(new Set(template.tags).size).toBe(template.tags.length);
      expect(new Set(template.subtasks).size).toBe(template.subtasks.length);
    }
  });

  it('keeps exported template data immutable', () => {
    expect(Object.isFrozen(DEVELOPER_TASK_TEMPLATES)).toBe(true);
    for (const template of DEVELOPER_TASK_TEMPLATES) {
      expect(Object.isFrozen(template)).toBe(true);
      expect(Object.isFrozen(template.tags)).toBe(true);
      expect(Object.isFrozen(template.subtasks)).toBe(true);
    }
  });

  it('applies templates to fresh tags and subtask drafts', () => {
    for (const template of DEVELOPER_TASK_TEMPLATES) {
      const first = applyDeveloperTaskTemplate(template.id);
      const second = applyDeveloperTaskTemplate(template.id);

      expect(first).not.toBeNull();
      expect(second).not.toBeNull();
      if (first === null || second === null) continue;

      expect(first.templateId).toBe(template.id);
      expect(first.title).toBe(template.title);
      expect(first.notes).toBe(template.notes);
      expect(first.priority).toBe(template.priority);
      expect(first.tags).toEqual([...template.tags]);
      expect(first.subtasks.map((subtask) => subtask.title)).toEqual([...template.subtasks]);
      expect(first.subtasks.every((subtask) => subtask.done === false)).toBe(true);
      expect(first.tags).not.toBe(second.tags);
      expect(first.subtasks).not.toBe(second.subtasks);
      expect(first.subtasks[0]).not.toBe(second.subtasks[0]);
      expect(first.tags).not.toBe(template.tags);
    }
    expect(applyDeveloperTaskTemplate('unknown-template')).toBeNull();
  });
});
