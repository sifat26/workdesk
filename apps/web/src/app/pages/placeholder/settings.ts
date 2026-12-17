import { Component } from '@angular/core';
import { EmptyStateComponent } from '../../shared/empty-state';

@Component({
  selector: 'app-settings-page',
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state
      icon="settings"
      title="Settings"
      description="Appearance, device enrollment and workspace preferences will live here once accounts and devices arrive."
      phase="Planned for Phase 4"
    />
  `,
})
export class SettingsPage {}
