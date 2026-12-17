import { Component } from '@angular/core';
import { EmptyStateComponent } from '../../shared/empty-state';

@Component({
  selector: 'app-tasks-page',
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state
      icon="tasks"
      title="Tasks"
      description="Tasks, reminders and follow-ups will live here. Nothing is connected to a backend yet."
      phase="Planned for Phase 5"
    />
  `,
})
export class TasksPage {}
