import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideBot,
  LucideCheck,
  LucideCopy,
  LucideEye,
  LucideEyeOff,
  LucideFileText,
  LucideInfo,
  LucideKeyRound,
  LucideLoaderCircle,
  LucideLock,
  LucideRefreshCw,
  LucideSave,
  LucideSend,
  LucideShieldCheck,
  LucideSparkles,
  LucideX,
} from '@lucide/angular';
import {
  AiAssistantError,
  AiAssistantService,
  buildAssistantPrompt,
  defaultAiBaseUrl,
  validateAiBaseUrl,
  type AiProvider,
  type AssistantAction,
} from '../../core/ai-assistant.service';
import { AuthService } from '../../core/auth.service';
import { VaultItemsService, type VaultItem } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';

interface ActionOption {
  readonly id: AssistantAction;
  readonly label: string;
}

const ACTION_OPTIONS: readonly ActionOption[] = [
  { id: 'summarize', label: 'Summarize' },
  { id: 'explain-code', label: 'Explain code' },
  { id: 'translate', label: 'Translate (EN ↔ BN)' },
  { id: 'fix-grammar', label: 'Fix grammar' },
  { id: 'action-items', label: 'Action items' },
  { id: 'custom', label: 'Custom prompt' },
];

function fieldValue(event: Event): string {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return target.value;
  }
  return '';
}

@Component({
  selector: 'app-assistant-page',
  imports: [
    RouterLink,
    LucideBot,
    LucideCheck,
    LucideCopy,
    LucideEye,
    LucideEyeOff,
    LucideFileText,
    LucideInfo,
    LucideKeyRound,
    LucideLoaderCircle,
    LucideLock,
    LucideRefreshCw,
    LucideSave,
    LucideSend,
    LucideShieldCheck,
    LucideSparkles,
    LucideX,
  ],
  templateUrl: './assistant.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantPage {
  private readonly auth = inject(AuthService);
  private readonly ai = inject(AiAssistantService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly items = inject(VaultItemsService);

  protected readonly actions = ACTION_OPTIONS;
  protected readonly providers: readonly { readonly id: AiProvider; readonly label: string }[] = [
    { id: 'gemini', label: 'Gemini' },
    { id: 'openai-compatible', label: 'OpenAI-compatible (OpenAI/Ollama/LM Studio)' },
  ];

  protected readonly provider = this.ai.provider;
  protected readonly apiKey = this.ai.apiKey;
  protected readonly baseUrl = this.ai.baseUrl;
  protected readonly model = this.ai.model;
  protected readonly configured = this.ai.configured;
  protected readonly clipboardCountdown = this.vaultSession.clipboardCountdown;
  protected readonly clipboardLabel = this.vaultSession.clipboardLabel;

  protected readonly notes = this.items.notes;
  protected readonly notesLoading = this.items.loading;
  protected readonly vaultUnlocked = this.vaultSession.unlocked;
  protected readonly notesCanRead = this.items.canRead;

  protected readonly showKey = signal(false);
  protected readonly selectedAction = signal<AssistantAction>('summarize');
  protected readonly customInstruction = signal('');
  protected readonly textInput = signal('');
  protected readonly sourceLabel = signal('Pasted / typed text');
  protected readonly pendingNote = signal<VaultItem<'note'> | null>(null);
  protected readonly confirmSend = signal(false);
  protected readonly response = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly providerLabel = computed(() => {
    const provider = this.provider();
    if (provider === 'gemini') return 'Gemini';
    if (provider === 'openai-compatible') return 'OpenAI-compatible provider';
    return 'AI provider';
  });

  protected readonly baseUrlPlaceholder = computed(() => {
    const provider = this.provider();
    return provider === 'gemini'
      ? defaultAiBaseUrl('gemini')
      : `${defaultAiBaseUrl('openai-compatible')} or http://127.0.0.1:11434/v1`;
  });

  protected readonly selectedActionLabel = computed(
    () => ACTION_OPTIONS.find((action) => action.id === this.selectedAction())?.label ?? 'Prompt',
  );

  protected readonly canRun = computed(
    () =>
      this.configured() &&
      this.textInput().trim().length > 0 &&
      !this.busy() &&
      !this.confirmSend(),
  );

  protected readonly charCount = computed(() => this.textInput().length);

  constructor() {
    void this.auth.initialize().then(() => {
      if (this.items.canRead()) void this.items.refresh();
    });
  }

  protected onProviderChange(event: Event): void {
    const value = fieldValue(event);
    if (value === 'gemini' || value === 'openai-compatible') {
      this.ai.setProvider(value);
    } else {
      this.ai.setProvider(null);
    }
    this.confirmSend.set(false);
    this.error.set(null);
  }

  protected onApiKeyInput(event: Event): void {
    this.ai.setApiKey(fieldValue(event));
    this.confirmSend.set(false);
  }

  protected onBaseUrlInput(event: Event): void {
    this.ai.setBaseUrl(fieldValue(event));
    this.confirmSend.set(false);
  }

  protected onModelInput(event: Event): void {
    this.ai.setModel(fieldValue(event));
    this.confirmSend.set(false);
  }

  protected toggleShowKey(): void {
    this.showKey.update((value) => !value);
  }

  protected clearApiKey(): void {
    this.ai.clearApiKey();
    this.confirmSend.set(false);
    this.notice.set('API key cleared from memory.');
  }

  protected onActionSelect(action: AssistantAction): void {
    this.selectedAction.set(action);
    this.confirmSend.set(false);
    this.error.set(null);
  }

  protected onCustomInstructionInput(event: Event): void {
    this.customInstruction.set(fieldValue(event));
    this.confirmSend.set(false);
  }

  protected onTextInput(event: Event): void {
    this.textInput.set(fieldValue(event));
    this.sourceLabel.set('Pasted / typed text');
    this.confirmSend.set(false);
  }

  protected onNoteSelected(event: Event): void {
    const id = fieldValue(event);
    const note = this.notes().find((candidate) => candidate.id === id) ?? null;
    this.pendingNote.set(note);
    this.confirmSend.set(false);
    this.error.set(null);
    this.notice.set(null);
  }

  protected confirmNoteText(): void {
    const note = this.pendingNote();
    if (note === null) return;
    this.textInput.set(note.payload.markdown);
    this.sourceLabel.set(`Knowledge note: ${note.payload.title || 'Untitled note'}`);
    this.pendingNote.set(null);
    this.confirmSend.set(false);
    this.error.set(null);
    this.notice.set(
      `Loaded note “${note.payload.title || 'Untitled note'}” (${note.payload.markdown.length} characters). It is only sent after you confirm.`,
    );
  }

  protected cancelNoteSelection(): void {
    this.pendingNote.set(null);
    this.error.set(null);
  }

  protected async reloadNotes(): Promise<void> {
    if (!this.items.canRead()) {
      this.error.set('Unlock your synced vault to pick a Knowledge Hub note.');
      return;
    }
    this.error.set(null);
    await this.items.refresh();
  }

  protected requestSend(): void {
    if (this.busy()) return;
    this.error.set(null);
    this.notice.set(null);
    const provider = this.provider();
    if (provider === null) {
      this.error.set('Select an AI provider first.');
      return;
    }
    if ((this.apiKey()?.length ?? 0) === 0) {
      this.error.set('Enter your own AI API key first.');
      return;
    }
    if (this.model().trim().length === 0) {
      this.error.set('Enter a model name first.');
      return;
    }
    try {
      validateAiBaseUrl(this.baseUrl(), provider);
    } catch (error) {
      this.error.set(
        error instanceof AiAssistantError ? error.message : 'Enter a valid AI base URL.',
      );
      return;
    }
    if (this.textInput().trim().length === 0) {
      this.error.set('Paste text or load a Knowledge Hub note first.');
      return;
    }
    if (this.selectedAction() === 'custom' && this.customInstruction().trim().length === 0) {
      this.error.set('Enter a custom prompt instruction first.');
      return;
    }
    this.confirmSend.set(true);
  }

  protected cancelSend(): void {
    this.confirmSend.set(false);
  }

  protected async confirmAndSend(): Promise<void> {
    if (this.busy()) return;
    this.confirmSend.set(false);
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.response.set('');
    try {
      const prompt = buildAssistantPrompt(
        this.selectedAction(),
        this.textInput(),
        this.customInstruction(),
      );
      const result = await this.ai.sendPrompt(prompt);
      this.response.set(result);
      this.notice.set('Response received. Nothing was saved or sent to WorkDesk automatically.');
    } catch (error) {
      this.error.set(error instanceof AiAssistantError ? error.message : 'The AI request failed.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async copyResponse(): Promise<void> {
    const text = this.response();
    if (text.length === 0) return;
    const copied = await this.vaultSession.copySecret(text, 'AI response');
    if (!copied) this.error.set('Clipboard access is unavailable in this browser context.');
  }

  protected async saveAsNote(): Promise<void> {
    if (this.busy()) return;
    const markdown = this.response();
    if (markdown.trim().length === 0) return;
    if (!this.vaultSession.unlocked() || !this.items.canRead()) {
      this.error.set('Unlock your synced vault to save an encrypted Knowledge Hub note.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.items.createNote({
        title: `AI: ${this.selectedActionLabel()}`,
        markdown,
        tags: ['ai'],
        pinned: false,
      });
      this.notice.set('Saved response as an encrypted Knowledge Hub note.');
    } catch {
      this.error.set('Unable to save the response as an encrypted note.');
    } finally {
      this.busy.set(false);
    }
  }
}
