import { Component } from '@angular/core';
import { EmptyStateComponent } from '../../shared/empty-state';

@Component({
  selector: 'app-toolbox-page',
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state
      icon="toolbox"
      title="Dev Toolbox"
      description="Offline developer utilities such as formatters and encoders will live here. Nothing is connected to a backend yet."
      phase="Planned for Phase 5"
    />
  `,
})
export class ToolboxPage {}
