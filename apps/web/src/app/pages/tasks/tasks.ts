import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideBell,
  LucideBellRing,
  LucideCalendarClock,
  LucideCheck,
  LucideCloudOff,
  LucideFolder,
  LucideInfo,
  LucideListTodo,
  LucideListTree,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideRepeat,
  LucideSave,
  LucideSearch,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { SyncEngineService } from '../../core/sync-engine.service';
import {
  buildNextRecurringTaskInput,
  parseTagsInput,
  VaultItemsService,
  type TaskPayload,
  type TaskRecurrence,
  type TaskSubtask,
  type VaultItem,
} from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import {
  applyDeveloperTaskTemplate,
  buildMonthCalendar,
  DEVELOPER_TASK_TEMPLATES,
  formatLocalDateKey,
  isDateInMonth,
  keyTasksByDueDate,
} from '../../core/task-planning';

type TaskItem = VaultItem<'task'>;
type TaskFilter = 'all' | 'active' | 'overdue' | 'completed';
type TaskViewMode = 'list' | 'calendar';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function currentMonthAnchor(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function fieldValue(event: Event): string {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return target.value;
  }
  return '';
}

function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function isOverdue(task: TaskPayload): boolean {
  if (task.dueDate === null || task.status === 'done') return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < startOfToday().getTime();
}

function isDueToday(dueDate: string | null): boolean {
  if (dueDate === null) return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const today = startOfToday();
  return (
    due.getFullYear() === today.getFullYear() &&
    due.getMonth() === today.getMonth() &&
    due.getDate() === today.getDate()
  );
}

function initialReminderPermission(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

@Component({
  selector: 'app-tasks-page',
  host: { '(document:keydown.escape)': 'cancelDelete()' },
  imports: [
    RouterLink,
    LucideBell,
    LucideBellRing,
    LucideCalendarClock,
    LucideCheck,
    LucideCloudOff,
    LucideFolder,
    LucideInfo,
    LucideListTodo,
    LucideListTree,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideRepeat,
    LucideSave,
    LucideSearch,
    LucideTrash,
    LucideX,
  ],
  templateUrl: './tasks.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TasksPage {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly initialAnchor = currentMonthAnchor();
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly items = inject(VaultItemsService);
  protected readonly syncEngine = inject(SyncEngineService);

  protected readonly query = signal('');
  protected readonly filter = signal<TaskFilter>('all');
  protected readonly projectFilter = signal<string | null>(null);
  protected readonly viewMode = signal<TaskViewMode>('list');
  protected readonly calendarYear = signal(this.initialAnchor.year);
  protected readonly calendarMonth = signal(this.initialAnchor.month);
  protected readonly selectedDate = signal<string | null>(null);
  protected readonly quickDueDate = signal<string | null>(null);
  protected readonly highlightedTaskId = signal<string | null>(null);
  protected readonly selectedTemplateId = signal<string | null>(null);
  protected readonly draftSubtasks = signal<readonly string[]>([]);
  protected readonly draftSubtaskInput = signal('');
  private readonly requestedItemId = signal<string | null>(null);
  protected readonly developerTemplates = DEVELOPER_TASK_TEMPLATES;
  protected readonly weekdayLabels = WEEKDAY_LABELS;
  protected readonly quickTitle = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftTitle = signal('');
  protected readonly draftNotes = signal('');
  protected readonly draftStatus = signal<TaskPayload['status']>('todo');
  protected readonly draftPriority = signal<TaskPayload['priority']>('medium');
  protected readonly draftDueDate = signal('');
  protected readonly draftTags = signal('');
  protected readonly draftProject = signal('');
  protected readonly draftRecurrence = signal<TaskRecurrence>('none');
  protected readonly subtaskDrafts = signal<Record<string, string>>({});
  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly remindersEnabled = signal(initialReminderPermission());

  protected readonly syncing = this.syncEngine.syncing;
  protected readonly pendingCount = this.items.pendingCount;

  protected readonly allProjects = computed(() => {
    const projects = new Set<string>();
    for (const task of this.items.tasks()) {
      if (task.payload.project.length > 0) projects.add(task.payload.project);
    }
    return [...projects].sort((left, right) => left.localeCompare(right));
  });

  protected readonly counts = computed(() => {
    const tasks = this.items.tasks();
    return {
      all: tasks.length,
      active: tasks.filter((task) => task.payload.status !== 'done').length,
      overdue: tasks.filter((task) => isOverdue(task.payload)).length,
      completed: tasks.filter((task) => task.payload.status === 'done').length,
    };
  });

  protected readonly filteredTasks = computed(() => {
    const query = this.query().trim().toLowerCase();
    const filter = this.filter();
    const project = this.projectFilter();
    return [...this.items.tasks()]
      .filter((task) => {
        if (filter === 'active' && task.payload.status === 'done') return false;
        if (filter === 'completed' && task.payload.status !== 'done') return false;
        if (filter === 'overdue' && !isOverdue(task.payload)) return false;
        if (project !== null && task.payload.project !== project) return false;
        if (query.length === 0) return true;
        return (
          task.payload.title.toLowerCase().includes(query) ||
          task.payload.notes.toLowerCase().includes(query) ||
          task.payload.project.toLowerCase().includes(query) ||
          task.payload.tags.some((tag) => tag.includes(query))
        );
      })
      .sort((left, right) => {
        if (left.payload.status === 'done' && right.payload.status !== 'done') return 1;
        if (right.payload.status === 'done' && left.payload.status !== 'done') return -1;
        if (left.payload.dueDate !== right.payload.dueDate) {
          if (left.payload.dueDate === null) return 1;
          if (right.payload.dueDate === null) return -1;
          return left.payload.dueDate.localeCompare(right.payload.dueDate);
        }
        return right.payload.updatedAt.localeCompare(left.payload.updatedAt);
      });
  });

  protected readonly tasksByDueDate = computed(() => keyTasksByDueDate(this.filteredTasks()));

  protected readonly calendar = computed(() =>
    buildMonthCalendar(this.calendarYear(), this.calendarMonth(), this.filteredTasks()),
  );

  protected readonly calendarLabel = computed(() => {
    const year = this.calendarYear();
    const month = this.calendarMonth();
    return `${MONTH_NAMES[month - 1] ?? ''} ${year}`;
  });

  protected readonly selectedDateTasks = computed(() => {
    const date = this.selectedDate();
    if (date === null) return [];
    return this.tasksByDueDate().get(date) ?? [];
  });

  protected readonly pendingDeleteTask = computed<TaskItem | null>(() => {
    const id = this.confirmDeleteId();
    if (id === null) return null;
    return this.items.tasks().find((task) => task.id === id) ?? null;
  });

  protected doneOverdue(task: TaskPayload): boolean {
    return isOverdue(task);
  }

  protected subtasksDone(task: TaskPayload): number {
    return task.subtasks.filter((subtask) => subtask.done).length;
  }

  protected subtaskValue(taskId: string): string {
    return this.subtaskDrafts()[taskId] ?? '';
  }

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const itemId = params.get('item');
      this.requestedItemId.set(itemId);
      if (itemId === null || itemId.trim().length === 0) {
        this.highlightedTaskId.set(null);
        return;
      }
      this.applyItemQuery();
    });
    void this.auth
      .initialize()
      .then(() => this.reload())
      .then(() => this.applyItemQuery());
  }

  protected reload(): Promise<void> {
    if (!this.items.canRead()) {
      this.items.clear();
      return Promise.resolve();
    }
    return this.items.refresh();
  }

  protected onQueryInput(event: Event): void {
    this.query.set(fieldValue(event));
  }

  protected onQuickTitleInput(event: Event): void {
    this.quickTitle.set(fieldValue(event));
  }

  protected setFilter(filter: TaskFilter): void {
    this.filter.set(filter);
  }

  protected setViewMode(mode: TaskViewMode): void {
    this.viewMode.set(mode);
  }

  protected previousMonth(): void {
    this.shiftCalendarMonth(-1);
  }

  protected nextMonth(): void {
    this.shiftCalendarMonth(1);
  }

  protected goToToday(): void {
    const now = new Date();
    const today = formatLocalDateKey(now);
    this.calendarYear.set(now.getFullYear());
    this.calendarMonth.set(now.getMonth() + 1);
    this.selectedDate.set(today);
    this.quickDueDate.set(today);
  }

  protected selectCalendarDay(date: string): void {
    this.selectedDate.set(date);
    this.quickDueDate.set(date);
  }

  protected clearQuickDueDate(): void {
    this.quickDueDate.set(null);
  }

  private shiftCalendarMonth(delta: number): void {
    const shifted = new Date(Date.UTC(this.calendarYear(), this.calendarMonth() - 1 + delta, 1));
    const year = shifted.getUTCFullYear();
    const month = shifted.getUTCMonth() + 1;
    this.calendarYear.set(year);
    this.calendarMonth.set(month);
    const selected = this.selectedDate();
    if (selected !== null && !isDateInMonth(selected, year, month)) {
      this.selectedDate.set(null);
      if (this.quickDueDate() === selected) this.quickDueDate.set(null);
    }
  }

  protected applyTemplate(templateId: string): void {
    const draft = applyDeveloperTaskTemplate(templateId);
    if (draft === null) return;
    this.editingId.set(null);
    this.selectedTemplateId.set(draft.templateId);
    this.draftTitle.set(draft.title);
    this.draftNotes.set(draft.notes);
    this.draftStatus.set('todo');
    this.draftPriority.set(draft.priority);
    this.draftDueDate.set(this.quickDueDate() ?? '');
    this.draftTags.set(draft.tags.join(', '));
    this.draftProject.set('');
    this.draftRecurrence.set('none');
    this.draftSubtasks.set(draft.subtasks.map((subtask) => subtask.title));
    this.draftSubtaskInput.set('');
    this.highlightedTaskId.set(null);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected onDraftSubtaskInput(event: Event): void {
    this.draftSubtaskInput.set(fieldValue(event));
  }

  protected addDraftSubtask(): void {
    const title = this.draftSubtaskInput().trim();
    if (title.length === 0) return;
    this.draftSubtasks.update((current) => [...current, title]);
    this.draftSubtaskInput.set('');
  }

  protected removeDraftSubtask(index: number): void {
    this.draftSubtasks.update((current) =>
      current.filter((_, currentIndex) => currentIndex !== index),
    );
  }

  protected onProjectFilterChange(event: Event): void {
    const value = fieldValue(event);
    this.projectFilter.set(value.length === 0 ? null : value);
  }

  protected async requestReminders(): Promise<void> {
    if (typeof Notification === 'undefined') {
      this.localError.set('Browser notifications are not supported in this environment.');
      return;
    }
    try {
      let permission = Notification.permission;
      if (permission === 'default') permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        this.remindersEnabled.set(false);
        this.localError.set('Notification permission was not granted.');
        return;
      }
      this.remindersEnabled.set(true);
      const dueToday = this.items
        .tasks()
        .filter((task) => task.payload.status !== 'done' && isDueToday(task.payload.dueDate));
      if (dueToday.length === 0) {
        this.notice.set('Reminders enabled. No active tasks are due today.');
        return;
      }
      new Notification('WorkDesk tasks due today', {
        body: `${dueToday.length} task(s) due today: ${dueToday
          .slice(0, 3)
          .map((task) => task.payload.title)
          .join(', ')}`,
      });
      this.notice.set(`Reminder sent for ${dueToday.length} task(s) due today.`);
    } catch {
      this.localError.set('Unable to request notification permission.');
    }
  }

  protected async quickAdd(): Promise<void> {
    if (this.busy()) return;
    if (!this.items.canRead()) {
      this.localError.set('Unlock your synced vault to add tasks.');
      return;
    }
    const title = this.quickTitle().trim();
    if (title.length === 0) return;
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      await this.items.createTask({
        title,
        notes: '',
        status: 'todo',
        priority: 'medium',
        dueDate: this.quickDueDate(),
        tags: [],
        subtasks: [],
        recurrence: 'none',
        project: '',
      });
      this.quickTitle.set('');
      this.notice.set('Task encrypted locally and queued for sync.');
    } catch {
      this.localError.set('Unable to encrypt and save the task.');
    } finally {
      this.busy.set(false);
    }
  }

  protected onTitleInput(event: Event): void {
    this.draftTitle.set(fieldValue(event));
  }

  protected onNotesInput(event: Event): void {
    this.draftNotes.set(fieldValue(event));
  }

  protected onStatusChange(event: Event): void {
    const value = fieldValue(event);
    this.draftStatus.set(value === 'doing' || value === 'done' ? value : 'todo');
  }

  protected onPriorityChange(event: Event): void {
    const value = fieldValue(event);
    this.draftPriority.set(value === 'low' || value === 'high' ? value : 'medium');
  }

  protected onDueDateChange(event: Event): void {
    this.draftDueDate.set(fieldValue(event));
  }

  protected onTagsInput(event: Event): void {
    this.draftTags.set(fieldValue(event));
  }

  protected onProjectInput(event: Event): void {
    this.draftProject.set(fieldValue(event));
  }

  protected onRecurrenceChange(event: Event): void {
    const value = fieldValue(event);
    this.draftRecurrence.set(
      value === 'daily' || value === 'weekly' || value === 'monthly' ? value : 'none',
    );
  }

  protected onSubtaskDraftInput(taskId: string, event: Event): void {
    const value = fieldValue(event);
    this.subtaskDrafts.update((current) => ({ ...current, [taskId]: value }));
  }

  protected async addSubtask(task: TaskItem): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    const title = this.subtaskValue(task.id).trim();
    if (title.length === 0) return;
    const subtasks: TaskSubtask[] = [
      ...task.payload.subtasks,
      { id: globalThis.crypto.randomUUID(), title, done: false },
    ];
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.updateTask(task.id, { ...task.payload, subtasks });
      this.subtaskDrafts.update((current) => ({ ...current, [task.id]: '' }));
    } catch {
      this.localError.set('Unable to save the subtask.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async toggleSubtask(task: TaskItem, subtaskId: string): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    const subtasks = task.payload.subtasks.map((subtask) =>
      subtask.id === subtaskId ? { ...subtask, done: !subtask.done } : subtask,
    );
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.updateTask(task.id, { ...task.payload, subtasks });
    } catch {
      this.localError.set('Unable to update the subtask.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async deleteSubtask(task: TaskItem, subtaskId: string): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    const subtasks = task.payload.subtasks.filter((subtask) => subtask.id !== subtaskId);
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.updateTask(task.id, { ...task.payload, subtasks });
    } catch {
      this.localError.set('Unable to delete the subtask.');
    } finally {
      this.busy.set(false);
    }
  }

  protected startNewEditor(): void {
    this.editingId.set(null);
    this.selectedTemplateId.set(null);
    this.draftTitle.set('');
    this.draftNotes.set('');
    this.draftStatus.set('todo');
    this.draftPriority.set('medium');
    this.draftDueDate.set('');
    this.draftTags.set('');
    this.draftProject.set('');
    this.draftRecurrence.set('none');
    this.draftSubtasks.set([]);
    this.draftSubtaskInput.set('');
    this.highlightedTaskId.set(null);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected editTask(task: TaskItem): void {
    this.editingId.set(task.id);
    this.selectedTemplateId.set(null);
    this.draftTitle.set(task.payload.title);
    this.draftNotes.set(task.payload.notes);
    this.draftStatus.set(task.payload.status);
    this.draftPriority.set(task.payload.priority);
    this.draftDueDate.set(task.payload.dueDate ?? '');
    this.draftTags.set(task.payload.tags.join(', '));
    this.draftProject.set(task.payload.project);
    this.draftRecurrence.set(task.payload.recurrence);
    this.draftSubtasks.set([]);
    this.draftSubtaskInput.set('');
    this.highlightedTaskId.set(null);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelEdit(): void {
    this.startNewEditor();
  }

  protected async saveEditedTask(): Promise<void> {
    if (this.busy()) return;
    if (!this.items.canRead()) {
      this.localError.set('Unlock your synced vault to save tasks.');
      return;
    }
    const title = this.draftTitle().trim();
    if (title.length === 0) {
      this.localError.set('Enter a task title.');
      return;
    }
    const editingId = this.editingId();
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const dueDate = this.draftDueDate().trim();
      const payload = {
        title,
        notes: this.draftNotes().trim(),
        status: this.draftStatus(),
        priority: this.draftPriority(),
        dueDate: dueDate.length === 0 ? null : dueDate,
        tags: parseTagsInput(this.draftTags()),
        recurrence: this.draftRecurrence(),
        project: this.draftProject().trim(),
      };
      if (editingId === null) {
        await this.items.createTask({
          ...payload,
          subtasks: this.draftSubtasks().map((subtaskTitle) => ({
            id: globalThis.crypto.randomUUID(),
            title: subtaskTitle,
            done: false,
          })),
        });
        this.startNewEditor();
        this.notice.set('Task encrypted locally and queued for sync.');
        return;
      }
      const existing = this.items.tasks().find((task) => task.id === editingId);
      const previousStatus = existing?.payload.status ?? 'todo';
      const updated = await this.items.updateTask(editingId, {
        ...payload,
        subtasks: existing?.payload.subtasks ?? [],
      });
      this.startNewEditor();
      if (previousStatus !== 'done' && updated.payload.status === 'done') {
        const nextInput = buildNextRecurringTaskInput(updated.payload);
        if (nextInput !== null) {
          await this.items.createTask(nextInput);
          this.notice.set('Task saved; next recurring occurrence created.');
        } else {
          this.notice.set('Task encrypted locally and queued for sync.');
        }
      } else {
        this.notice.set('Task encrypted locally and queued for sync.');
      }
    } catch {
      this.localError.set('Unable to encrypt and save the task.');
    } finally {
      this.busy.set(false);
    }
  }

  private applyItemQuery(): void {
    const itemId = this.requestedItemId()?.trim() ?? '';
    if (itemId.length === 0) return;
    const task = this.items.tasks().find((entry) => entry.id === itemId);
    if (task === undefined) return;
    this.query.set('');
    this.filter.set('all');
    this.projectFilter.set(null);
    this.viewMode.set('list');
    this.editTask(task);
    this.highlightedTaskId.set(task.id);
  }

  protected async setStatus(task: TaskItem, status: TaskPayload['status']): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      const updated = await this.items.updateTask(task.id, { ...task.payload, status });
      if (status === 'done' && task.payload.status !== 'done') {
        const nextInput = buildNextRecurringTaskInput(updated.payload);
        if (nextInput !== null) {
          await this.items.createTask(nextInput);
          this.notice.set('Recurring task completed; next occurrence created.');
        }
      }
    } catch {
      this.localError.set('Unable to update the task status.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async cycleStatus(task: TaskItem): Promise<void> {
    const next: TaskPayload['status'] =
      task.payload.status === 'todo' ? 'doing' : task.payload.status === 'doing' ? 'done' : 'todo';
    await this.setStatus(task, next);
  }

  protected askDelete(id: string): void {
    this.confirmDeleteId.set(id);
  }

  protected cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  protected async deleteTask(task: TaskItem): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.deleteItem(task);
      if (this.editingId() === task.id) this.startNewEditor();
      this.confirmDeleteId.set(null);
      this.notice.set('Task tombstone queued for sync.');
    } catch {
      this.localError.set('Unable to delete the task.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async syncNow(): Promise<void> {
    if (!this.items.canRead() || this.syncing()) return;
    await this.syncEngine.syncNow();
    await this.items.refresh();
  }
}
