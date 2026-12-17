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
    path: 'knowledge',
    loadComponent: () =>
      import('./pages/placeholder/knowledge').then((module) => module.KnowledgePage),
    title: 'Knowledge Hub · WorkDesk',
  },
  {
    path: 'links',
    loadComponent: () => import('./pages/placeholder/links').then((module) => module.LinksPage),
    title: 'Links · WorkDesk',
  },
  {
    path: 'tasks',
    loadComponent: () => import('./pages/placeholder/tasks').then((module) => module.TasksPage),
    title: 'Tasks · WorkDesk',
  },
  {
    path: 'toolbox',
    loadComponent: () => import('./pages/placeholder/toolbox').then((module) => module.ToolboxPage),
    title: 'Dev Toolbox · WorkDesk',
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
