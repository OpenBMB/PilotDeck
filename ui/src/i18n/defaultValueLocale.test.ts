import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const UI_SRC = join(process.cwd(), 'src');
const CJK = /[\u3400-\u9fff]/;
const DEFAULT_VALUE = /defaultValue\s*:\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
const T_FALLBACK = /\bt\(\s*(['"])(?:(?!\1).)*\1\s*,\s*(['"])((?:\\.|(?!\2).)*)\2/g;

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.(test|spec)\.(ts|tsx)$/.test(entry)) {
      files.push(path);
    }
  }
  return files;
}

function cjkDefaults(file: string): string[] {
  const hits: string[] = [];
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    for (const match of line.matchAll(DEFAULT_VALUE)) {
      if (CJK.test(match[2]!)) hits.push(`${file}:${index + 1}: ${line.trim()}`);
    }
    for (const match of line.matchAll(T_FALLBACK)) {
      if (CJK.test(match[3]!)) hits.push(`${file}:${index + 1}: ${line.trim()}`);
    }
  });
  return hits;
}

describe('i18n fallback literals', () => {
  it('does not use Chinese literals as defaultValue fallbacks', () => {
    const offenders = sourceFiles(UI_SRC)
      .filter((file) => !relative(UI_SRC, file).split(sep).join('/').startsWith('i18n/locales/'))
      .flatMap(cjkDefaults);
    expect(offenders).toEqual([]);
  });
});

