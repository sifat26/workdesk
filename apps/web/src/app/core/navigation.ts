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

export type NavGroup = 'Workspace' | 'Security & Extension' | 'Productivity & AI';

export type IconTone =
  | 'ico-brand'
  | 'ico-blue'
  | 'ico-violet'
  | 'ico-rose'
  | 'ico-teal'
  | 'ico-indigo'
  | 'ico-cyan'
  | 'ico-amber'
  | 'ico-orange'
  | 'ico-slate'
  | 'ico-pink'
  | 'ico-lime'
  | 'ico-emerald';

export interface NavItem {
  readonly label: string;
  readonly path: string;
  readonly description: string;
  readonly icon: NavIconName;
  readonly iconClass: IconTone;
  readonly group: NavGroup;
}

export const NAV_GROUP_ORDER: readonly NavGroup[] = [
  'Workspace',
  'Security & Extension',
  'Productivity & AI',
];

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'Overview',
    path: '/',
    description: 'Workspace dashboard and module status',
    icon: 'overview',
    iconClass: 'ico-brand',
    group: 'Workspace',
  },
  {
    label: 'File Studio',
    path: '/studio',
    description: 'Encrypted files, code editor, live preview, versions and bulk import',
    icon: 'studio',
    iconClass: 'ico-blue',
    group: 'Workspace',
  },
  {
    label: 'Knowledge Hub',
    path: '/knowledge',
    description: 'Notes and searchable knowledge base',
    icon: 'knowledge',
    iconClass: 'ico-violet',
    group: 'Workspace',
  },
  {
    label: 'Mail Studio',
    path: '/mail',
    description:
      'Responsive HTML email composer with inline CSS, templates and encrypted SMTP profiles',
    icon: 'mail',
    iconClass: 'ico-rose',
    group: 'Workspace',
  },
  {
    label: 'Secure Vault',
    path: '/vault',
    description: 'Local encrypted vault sandbox and unlock gate',
    icon: 'vault',
    iconClass: 'ico-teal',
    group: 'Security & Extension',
  },
  {
    label: 'Smart Autofill',
    path: '/autofill',
    description: 'Encrypted smart autofill profiles and fake test data',
    icon: 'autofill',
    iconClass: 'ico-indigo',
    group: 'Security & Extension',
  },
  {
    label: 'Clipboard',
    path: '/clipboard',
    description: 'Explicit-capture in-memory clipboard manager',
    icon: 'clipboard',
    iconClass: 'ico-cyan',
    group: 'Security & Extension',
  },
  {
    label: 'Tasks & Calendar',
    path: '/tasks',
    description: 'Tasks, reminders and follow-ups',
    icon: 'tasks',
    iconClass: 'ico-amber',
    group: 'Productivity & AI',
  },
  {
    label: 'Links & Read Later',
    path: '/links',
    description: 'Saved links and research references',
    icon: 'links',
    iconClass: 'ico-orange',
    group: 'Productivity & AI',
  },
  {
    label: 'Dev Toolbox',
    path: '/toolbox',
    description: 'Offline developer utilities',
    icon: 'toolbox',
    iconClass: 'ico-slate',
    group: 'Productivity & AI',
  },
  {
    label: 'Capture Studio',
    path: '/capture',
    description: 'Local screenshot annotation, redaction and recording',
    icon: 'capture',
    iconClass: 'ico-pink',
    group: 'Productivity & AI',
  },
  {
    label: 'BYOK AI Assistant',
    path: '/assistant',
    description: 'Optional BYOK AI prompts with explicit input consent',
    icon: 'assistant',
    iconClass: 'ico-violet',
    group: 'Productivity & AI',
  },
  {
    label: 'Activity Insights',
    path: '/activity',
    description: 'Private daily, weekly and monthly domain activity insights',
    icon: 'activity',
    iconClass: 'ico-lime',
    group: 'Productivity & AI',
  },
  {
    label: 'Settings',
    path: '/settings',
    description: 'Appearance, devices and workspace preferences',
    icon: 'settings',
    iconClass: 'ico-slate',
    group: 'Productivity & AI',
  },
];
