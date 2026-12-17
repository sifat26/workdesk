import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLinkPayload,
  buildNotePayload,
  buildPayloadForDraft,
  buildTaskPayload,
  createLinkDraft,
  createNoteDraft,
  createTaskDraft,
  InvalidUrlError,
} from '../src/core/payloads.js';

test('link drafts reject non-http(s) URLs and payloads normalize safe URLs', () => {
  assert.throws(
    () => createLinkDraft({ url: 'javascript:alert(1)', title: 'Bad' }),
    (error: unknown) => error instanceof InvalidUrlError,
  );
  assert.throws(() => createLinkDraft({ url: 'ftp://example.com' }), InvalidUrlError);

  const draft = createLinkDraft(
    {
      url: 'https://example.com/docs?x=1',
      title: '',
      description: '  Notes  ',
      tags: [' Docs ', '#docs', 'Reading'],
      favorite: true,
    },
    { id: 'link-1', now: '2026-12-17T05:00:00Z', dedupKey: 'link:https://example.com/docs?x=1' },
  );
  assert.equal(draft.kind, 'link');
  assert.equal(draft.id, 'link-1');
  assert.equal(draft.dedupKey, 'link:https://example.com/docs?x=1');
  if (draft.kind !== 'link') throw new Error('Expected link draft');
  assert.equal(draft.link.url, 'https://example.com/docs?x=1');
  assert.deepEqual(draft.link.tags, ['docs', 'reading']);

  const payload = buildLinkPayload(draft.link, '2026-12-17T05:01:00Z');
  assert.equal(payload.title, 'example.com');
  assert.equal(payload.url, 'https://example.com/docs?x=1');
  assert.equal(payload.description, 'Notes');
  assert.deepEqual(payload.tags, ['docs', 'reading']);
  assert.equal(payload.favorite, true);
  assert.equal(payload.updatedAt, '2026-12-17T05:01:00Z');
});

test('note payloads default the title and preserve markdown and tags', () => {
  const draft = createNoteDraft(
    { title: '  ', markdown: '# Snippet\n\n`code`', tags: [' Code ', 'code', 'Work'] },
    { id: 'note-1', now: '2026-12-17T05:00:00Z' },
  );
  assert.equal(draft.kind, 'note');
  if (draft.kind !== 'note') throw new Error('Expected note draft');
  const payload = buildNotePayload(draft.note, '2026-12-17T05:02:00Z');
  assert.equal(payload.title, 'Untitled note');
  assert.equal(payload.markdown, '# Snippet\n\n`code`');
  assert.deepEqual(payload.tags, ['code', 'work']);
  assert.equal(payload.pinned, false);
  assert.equal(payload.updatedAt, '2026-12-17T05:02:00Z');
});

test('task payloads default status todo and normalize priority and due dates', () => {
  const draft = createTaskDraft(
    {
      title: '  Follow up  ',
      notes: '  Send email  ',
      priority: 'high',
      dueDate: '2026-12-20',
      tags: ['Work'],
    },
    { id: 'task-1', now: '2026-12-17T05:00:00Z' },
  );
  assert.equal(draft.kind, 'task');
  if (draft.kind !== 'task') throw new Error('Expected task draft');
  const payload = buildTaskPayload(draft.task, '2026-12-17T05:03:00Z');
  assert.equal(payload.title, 'Follow up');
  assert.equal(payload.notes, 'Send email');
  assert.equal(payload.status, 'todo');
  assert.equal(payload.priority, 'high');
  assert.equal(payload.dueDate, '2026-12-20');
  assert.deepEqual(payload.tags, ['work']);

  const invalidDate = buildTaskPayload({
    title: 'No date',
    notes: '',
    priority: 'medium',
    dueDate: 'not-a-date',
    tags: [],
  });
  assert.equal(invalidDate.dueDate, null);

  assert.throws(() => createTaskDraft({ title: '   ' }), /Task title is required/);
});

test('buildPayloadForDraft returns the matching itemType and payload shape', () => {
  const note = createNoteDraft({ title: 'One', markdown: 'body', tags: [] }, { id: 'a' });
  const link = createLinkDraft({ title: 'Two', url: 'https://example.com' }, { id: 'b' });
  const task = createTaskDraft({ title: 'Three' }, { id: 'c' });
  const fixed = '2026-12-17T06:00:00Z';

  const noteResult = buildPayloadForDraft(note, fixed);
  assert.equal(noteResult.itemType, 'note');
  assert.equal('markdown' in noteResult.payload ? noteResult.payload.markdown : null, 'body');

  const linkResult = buildPayloadForDraft(link, fixed);
  assert.equal(linkResult.itemType, 'link');
  assert.equal('url' in linkResult.payload ? linkResult.payload.url : null, 'https://example.com/');

  const taskResult = buildPayloadForDraft(task, fixed);
  assert.equal(taskResult.itemType, 'task');
  assert.equal('status' in taskResult.payload ? taskResult.payload.status : null, 'todo');
});
