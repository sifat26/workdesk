import { inject, Injectable } from '@angular/core';
import type { DeviceResponse } from '@workdesk/api-client';
import { API_CLIENT } from './api-client';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class DevicesService {
  private readonly api = inject(API_CLIENT);
  private readonly auth = inject(AuthService);

  list(): Promise<DeviceResponse[]> {
    return this.auth.withAuth((token) => this.api.listDevices(token));
  }

  enroll(name: string): Promise<DeviceResponse> {
    return this.auth.withAuth((token) => this.api.enrollDevice(token, { name }));
  }

  revoke(deviceId: string): Promise<boolean> {
    return this.auth.withAuth((token) => this.api.revokeDevice(token, deviceId));
  }
}
