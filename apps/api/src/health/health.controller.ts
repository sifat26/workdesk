import { Controller, Get, Res } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  livenessResponseSchema,
  readinessResponseSchema,
  type LivenessResponse,
  type ReadinessResponse,
} from '@workdesk/shared-schemas';
import { DatabaseService } from '../database/database.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get('live')
  @ApiOkResponse({
    schema: {
      ...livenessResponseSchema,
      properties: {
        status: {
          ...livenessResponseSchema.properties.status,
          enum: [...livenessResponseSchema.properties.status.enum],
        },
      },
      required: [...livenessResponseSchema.required],
    },
  })
  live(): LivenessResponse {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOkResponse({
    schema: {
      ...readinessResponseSchema,
      properties: {
        status: {
          ...readinessResponseSchema.properties.status,
          enum: [readinessResponseSchema.properties.status.enum[0]],
        },
      },
      required: [...readinessResponseSchema.required],
    },
  })
  @ApiServiceUnavailableResponse({
    schema: {
      ...readinessResponseSchema,
      properties: {
        status: {
          ...readinessResponseSchema.properties.status,
          enum: [readinessResponseSchema.properties.status.enum[1]],
        },
      },
      required: [...readinessResponseSchema.required],
    },
  })
  async ready(@Res({ passthrough: true }) response: Response): Promise<ReadinessResponse> {
    if (await this.database.ready()) return { status: 'ready' };
    response.status(503);
    return { status: 'not_ready' };
  }
}
