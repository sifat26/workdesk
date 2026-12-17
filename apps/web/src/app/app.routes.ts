import type { Routes } from '@angular/router';
import { NotFoundPage } from './pages/not-found/not-found';
import { OverviewPage } from './pages/overview/overview';
import { KnowledgePage } from './pages/placeholder/knowledge';
import { LinksPage } from './pages/placeholder/links';
import { SettingsPage } from './pages/placeholder/settings';
import { TasksPage } from './pages/placeholder/tasks';
import { ToolboxPage } from './pages/placeholder/toolbox';
import { VaultPage } from './pages/vault/vault';

export const routes: Routes = [
  { path: '', component: OverviewPage, title: 'Overview · WorkDesk' },
  { path: 'vault', component: VaultPage, title: 'Vault · WorkDesk' },
  { path: 'knowledge', component: KnowledgePage, title: 'Knowledge Hub · WorkDesk' },
  { path: 'links', component: LinksPage, title: 'Links · WorkDesk' },
  { path: 'tasks', component: TasksPage, title: 'Tasks · WorkDesk' },
  { path: 'toolbox', component: ToolboxPage, title: 'Dev Toolbox · WorkDesk' },
  { path: 'settings', component: SettingsPage, title: 'Settings · WorkDesk' },
  { path: '**', component: NotFoundPage, title: 'Not Found · WorkDesk' },
];
