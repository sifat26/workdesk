import { defineConfig } from 'eslint/config';
import sharedConfig from '@workdesk/config/eslint';

export default defineConfig(sharedConfig, {
  name: 'workdesk/nest-modules',
  files: ['apps/api/src/**/*.module.ts'],
  rules: {
    '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
  },
});
