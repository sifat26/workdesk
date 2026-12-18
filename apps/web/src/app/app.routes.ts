import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/overview/overview').then((module) => module.OverviewPage),
    title: 'Overview · WorkDesk',
  },
  {
    path: 'auth',
    loadComponent: () => import('./pages/auth/auth').then((module) => module.AuthPage),
    title: 'Account access · WorkDesk',
  },
  {
    path: 'vault',
    loadComponent: () => import('./pages/vault/vault').then((module) => module.VaultPage),
    title: 'Vault · WorkDesk',
  },
  {
    path: 'autofill',
    loadComponent: () => import('./pages/autofill/autofill').then((module) => module.AutofillPage),
    title: 'Autofill · WorkDesk',
  },
  {
    path: 'clipboard',
    loadComponent: () =>
      import('./pages/clipboard/clipboard').then((module) => module.ClipboardPage),
    title: 'Clipboard · WorkDesk',
  },
  {
    path: 'knowledge',
    loadComponent: () =>
      import('./pages/knowledge/knowledge').then((module) => module.KnowledgePage),
    title: 'Knowledge Hub · WorkDesk',
  },
  {
    path: 'studio',
    loadComponent: () => import('./pages/studio/studio').then((module) => module.StudioPage),
    title: 'File Studio · WorkDesk',
  },
  {
    path: 'share',
    loadComponent: () => import('./pages/share/share').then((module) => module.SharePage),
    title: 'Shared Document · WorkDesk',
  },
  {
    path: 's/:slug',
    loadComponent: () =>
      import('./pages/managed-share/managed-share').then((module) => module.ManagedSharePage),
    title: 'Shared Document · WorkDesk',
  },
  {
    path: 'mail',
    loadComponent: () => import('./pages/mail/mail').then((module) => module.MailPage),
    title: 'Mail Studio · WorkDesk',
  },
  {
    path: 'links',
    loadComponent: () => import('./pages/links/links').then((module) => module.LinksPage),
    title: 'Links · WorkDesk',
  },
  {
    path: 'tasks',
    loadComponent: () => import('./pages/tasks/tasks').then((module) => module.TasksPage),
    title: 'Tasks · WorkDesk',
  },
  {
    path: 'toolbox',
    loadComponent: () => import('./pages/toolbox/toolbox').then((module) => module.ToolboxPage),
    title: 'Dev Toolbox · WorkDesk',
  },
  {
    path: 'capture',
    loadComponent: () => import('./pages/capture/capture').then((module) => module.CapturePage),
    title: 'Capture Studio · WorkDesk',
  },
  {
    path: 'assistant',
    loadComponent: () =>
      import('./pages/assistant/assistant').then((module) => module.AssistantPage),
    title: 'AI Assistant · WorkDesk',
  },
  {
    path: 'activity',
    loadComponent: () => import('./pages/activity/activity').then((module) => module.ActivityPage),
    title: 'Activity Insights · WorkDesk',
  },
  {
    path: 'settings',
    loadComponent: () => import('./pages/settings/settings').then((module) => module.SettingsPage),
    title: 'Settings · WorkDesk',
  },
  {
    path: '**',
    loadComponent: () =>
      import('./pages/not-found/not-found').then((module) => module.NotFoundPage),
    title: 'Not Found · WorkDesk',
  },
];
