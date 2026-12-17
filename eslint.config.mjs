import { defineConfig } from 'eslint/config';
import sharedConfig from '@workdesk/config/eslint';

export default defineConfig(
  {
    name: 'workdesk/generated-ignores',
    ignores: ['packages/api-client/src/schema.d.ts'],
  },
  sharedConfig,
  {
    name: 'workdesk/angular-components',
    files: ['apps/web/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
);
