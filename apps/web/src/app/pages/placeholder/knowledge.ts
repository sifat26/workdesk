import { Component } from '@angular/core';
import { EmptyStateComponent } from '../../shared/empty-state';

@Component({
  selector: 'app-knowledge-page',
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state
      icon="knowledge"
      title="Knowledge Hub"
      description="Notes, snippets and searchable knowledge will land here. Nothing is connected to a backend yet."
      phase="Planned for Phase 5"
    />
  `,
})
export class KnowledgePage {}
