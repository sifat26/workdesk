import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import { ESLint } from 'eslint';
import * as prettier from 'prettier';
import ts from 'typescript';
import eslintConfig from '@workdesk/config/eslint';
import prettierConfig from '@workdesk/config/prettier';

/** @param {string} source */
async function checkTypeScript(source) {
  const directory = await mkdtemp(join(tmpdir(), 'workdesk-config-'));

  try {
    await writeFile(join(directory, 'fixture.mts'), source);
    const config = ts.parseJsonConfigFileContent(
      {
        extends: fileURLToPath(import.meta.resolve('@workdesk/config/typescript')),
        compilerOptions: { noEmit: true },
        files: ['fixture.mts'],
      },
      ts.sys,
      directory,
    );
    const program = ts.createProgram({ rootNames: config.fileNames, options: config.options });
    return [...config.errors, ...ts.getPreEmitDiagnostics(program)];
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('shared TypeScript config accepts a typed ESM consumer', async () => {
  const diagnostics = await checkTypeScript(
    'export function double(value: number): number { return value * 2; }',
  );
  assert.deepEqual(diagnostics, []);
});

test('shared TypeScript config rejects implicit any, unchecked indexing, and undefined optionals', async () => {
  const diagnostics = await checkTypeScript(`
    export function identity(value) { return value; }
    export const first: string = ([] as string[])[0];
    export const options: { label?: string } = { label: undefined };
  `);
  const codes = diagnostics.map((diagnostic) => diagnostic.code);
  assert.ok(codes.includes(7006), 'implicit any must be rejected');
  assert.ok(codes.includes(2322), 'unchecked indexed access must include undefined');
  assert.ok(codes.includes(2375), 'optional properties must not accept explicit undefined');
});

test('shared ESLint config accepts typed code and rejects explicit any', async () => {
  const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: eslintConfig });
  const filePath = join(fileURLToPath(new URL('..', import.meta.url)), 'fixture.ts');
  const [valid] = await eslint.lintText('export const answer = 42;\n', { filePath });
  assert.ok(valid);
  assert.deepEqual(valid.messages, []);

  const [invalid] = await eslint.lintText(
    'export function identity(value: any) { return value; }',
    {
      filePath,
    },
  );
  assert.ok(invalid);
  assert.ok(
    invalid.messages.some((message) => message.ruleId === '@typescript-eslint/no-explicit-any'),
  );
});

test('shared Prettier config produces stable, LF-terminated TypeScript', async () => {
  const options = { ...prettierConfig, parser: 'typescript' };
  const formatted = await prettier.format('export const answer={value:42}', options);
  assert.equal(formatted, 'export const answer = { value: 42 };\n');
  assert.equal(await prettier.format(formatted, options), formatted);
});
