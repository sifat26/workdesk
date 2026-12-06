export interface LivenessResponse {
  status: 'ok';
}

export interface ReadinessResponse {
  status: 'ready' | 'not_ready';
}

export const readinessResponseSchema = {
  type: 'object',
  properties: { status: { type: 'string', enum: ['ready', 'not_ready'] } },
  required: ['status'],
  additionalProperties: false,
} as const;

export const livenessResponseSchema = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['ok'] },
  },
  required: ['status'],
  additionalProperties: false,
} as const;
