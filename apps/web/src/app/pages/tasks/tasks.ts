import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideCalendarClock,
  LucideCheck,
  LucideCloudOff,
  LucideInfo,
  LucideListTodo,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideSave,
  LucideSearch,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { SyncEngineService } from '../../core/sync-engine.service';
import {
  parseTagsInput,
  VaultItemsService,
  type TaskPayload,
  type VaultItem,
} from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';

type TaskItem = VaultItem<'task'>;
type TaskFilter = 'all' | 'active' | 'overdue' | 'completed';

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

@Component({
  selector: 'app-tasks-page',
  imports: [
    RouterLink,
    LucideCalendarClock,
    LucideCheck,
    LucideCloudOff,
    LucideInfo,
    LucideListTodo,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideSave,
    LucideSearch,
    LucideTrash,
    LucideX,
  ],
  templateUrl: './tasks.html',
})
export class TasksPage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly items = inject(VaultItemsService);
  protected readonly syncEngine = inject(SyncEngineService);

  protected readonly query = signal('');
  protected readonly filter = signal<TaskFilter>('all');
  protected readonly quickTitle = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftTitle = signal('');
  protected readonly draftNotes = signal('');
  protected readonly draftStatus = signal<TaskPayload['status']>('todo');
  protected readonly draftPriority = signal<TaskPayload['priority']>('medium');
  protected readonly draftDueDate = signal('');
  protected readonly draftTags = signal('');
  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly syncing = this.syncEngine.syncing;
  protected readonly pendingCount = this.items.pendingCount;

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
    return [...this.items.tasks()]
      .filter((task) => {
        if (filter === 'active' && task.payload.status === 'done') return false;
        if (filter === 'completed' && task.payload.status !== 'done') return false;
        if (filter === 'overdue' && !isOverdue(task.payload)) return false;
        if (query.length === 0) return true;
        return (
          task.payload.title.toLowerCase().includes(query) ||
          task.payload.notes.toLowerCase().includes(query) ||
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

  protected readonly pendingDeleteTask = computed<TaskItem | null>(() => {
    const id = this.confirmDeleteId();
    if (id === null) return null;
    return this.items.tasks().find((task) => task.id === id) ?? null;
  });

  protected doneOverdue(task: TaskPayload): boolean {
    return isOverdue(task);
  }

  constructor() {
    void this.auth.initialize().then(() => this.reload());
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
        dueDate: null,
        tags: [],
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

  protected startNewEditor(): void {
    this.editingId.set(null);
    this.draftTitle.set('');
    this.draftNotes.set('');
    this.draftStatus.set('todo');
    this.draftPriority.set('medium');
    this.draftDueDate.set('');
    this.draftTags.set('');
    this.localError.set(null);
    this.notice.set(null);
  }

  protected editTask(task: TaskItem): void {
    this.editingId.set(task.id);
    this.draftTitle.set(task.payload.title);
    this.draftNotes.set(task.payload.notes);
    this.draftStatus.set(task.payload.status);
    this.draftPriority.set(task.payload.priority);
    this.draftDueDate.set(task.payload.dueDate ?? '');
    this.draftTags.set(task.payload.tags.join(', '));
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelEdit(): void {
    this.startNewEditor();
  }

  protected async saveEditedTask(): Promise<void> {
    if (this.busy() || this.editingId() === null) return;
    if (!this.items.canRead()) {
      this.localError.set('Unlock your synced vault to save tasks.');
      return;
    }
    const title = this.draftTitle().trim();
    if (title.length === 0) {
      this.localError.set('Enter a task title.');
      return;
    }
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const dueDate = this.draftDueDate().trim();
      await this.items.updateTask(this.editingId() ?? '', {
        title,
        notes: this.draftNotes().trim(),
        status: this.draftStatus(),
        priority: this.draftPriority(),
        dueDate: dueDate.length === 0 ? null : dueDate,
        tags: parseTagsInput(this.draftTags()),
      });
      this.startNewEditor();
      this.notice.set('Task encrypted locally and queued for sync.');
    } catch {
      this.localError.set('Unable to encrypt and save the task.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async setStatus(task: TaskItem, status: TaskPayload['status']): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.updateTask(task.id, { ...task.payload, status });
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
