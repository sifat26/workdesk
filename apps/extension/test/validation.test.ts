import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isSafeHttpUrl,
  normalizeTags,
  parseTagsInput,
  validateHttpUrl,
} from '../src/core/validation.js';

test('validateHttpUrl accepts only http and https URLs', () => {
  assert.equal(
    validateHttpUrl('https://example.com/path?x=1')?.toString(),
    'https://example.com/path?x=1',
  );
  assert.equal(validateHttpUrl('  http://localhost:3001  ')?.hostname, 'localhost');
  assert.equal(validateHttpUrl('javascript:alert(1)'), null);
  assert.equal(validateHttpUrl('data:text/html,hi'), null);
  assert.equal(validateHttpUrl('file:///etc/passwd'), null);
  assert.equal(validateHttpUrl('ftp://example.com'), null);
  assert.equal(validateHttpUrl('not a url'), null);
  assert.equal(validateHttpUrl('   '), null);
  assert.equal(isSafeHttpUrl('https://example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
});

test('tag inputs are normalized and deduplicated', () => {
  assert.deepEqual(normalizeTags([' #Work ', 'work', 'Ideas', '']), ['work', 'ideas']);
  assert.deepEqual(parseTagsInput('a, #B\nc, a'), ['a', 'b', 'c']);
});
