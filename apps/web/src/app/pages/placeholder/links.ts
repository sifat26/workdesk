import { Component } from '@angular/core';
import { EmptyStateComponent } from '../../shared/empty-state';

@Component({
  selector: 'app-links-page',
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state
      icon="links"
      title="Links"
      description="Saved links and research references will be organized here. Nothing is connected to a backend yet."
      phase="Planned for Phase 5"
    />
  `,
})
export class LinksPage {}
