import { InjectionToken } from '@angular/core';
import { WorkDeskApiClient } from '@workdesk/api-client';

export const API_CLIENT = new InjectionToken<WorkDeskApiClient>('API_CLIENT', {
  providedIn: 'root',
  factory: () => new WorkDeskApiClient(),
});
