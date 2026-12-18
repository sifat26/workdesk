export type NavIconName =
  | 'overview'
  | 'vault'
  | 'autofill'
  | 'clipboard'
  | 'knowledge'
  | 'studio'
  | 'links'
  | 'tasks'
  | 'toolbox'
  | 'capture'
  | 'assistant'
  | 'activity'
  | 'mail'
  | 'settings';

export interface NavItem {
  readonly label: string;
  readonly path: string;
  readonly description: string;
  readonly icon: NavIconName;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'Overview',
    path: '/',
    description: 'Workspace dashboard and module status',
    icon: 'overview',
  },
  {
    label: 'Vault',
    path: '/vault',
    description: 'Local encrypted vault sandbox and unlock gate',
    icon: 'vault',
  },
  {
    label: 'Autofill',
    path: '/autofill',
    description: 'Encrypted smart autofill profiles and fake test data',
    icon: 'autofill',
  },
  {
    label: 'Clipboard',
    path: '/clipboard',
    description: 'Explicit-capture in-memory clipboard manager',
    icon: 'clipboard',
  },
  {
    label: 'Knowledge Hub',
    path: '/knowledge',
    description: 'Notes and searchable knowledge base',
    icon: 'knowledge',
  },
  {
    label: 'File Studio',
    path: '/studio',
    description: 'Encrypted files, code editor, live preview, versions and bulk import',
    icon: 'studio',
  },
  {
    label: 'Links',
    path: '/links',
    description: 'Saved links and research references',
    icon: 'links',
  },
  {
    label: 'Tasks',
    path: '/tasks',
    description: 'Tasks, reminders and follow-ups',
    icon: 'tasks',
  },
  {
    label: 'Dev Toolbox',
    path: '/toolbox',
    description: 'Offline developer utilities',
    icon: 'toolbox',
  },
  {
    label: 'Capture Studio',
    path: '/capture',
    description: 'Local screenshot annotation, redaction and recording',
    icon: 'capture',
  },
  {
    label: 'AI Assistant',
    path: '/assistant',
    description: 'Optional BYOK AI prompts with explicit input consent',
    icon: 'assistant',
  },
  {
    label: 'Activity Insights',
    path: '/activity',
    description: 'Private daily, weekly and monthly domain activity insights',
    icon: 'activity',
  },
  {
    label: 'Mail Studio',
    path: '/mail',
    description:
      'Responsive HTML email composer with inline CSS, templates and encrypted SMTP profiles',
    icon: 'mail',
  },
  {
    label: 'Settings',
    path: '/settings',
    description: 'Appearance, devices and workspace preferences',
    icon: 'settings',
  },
];
