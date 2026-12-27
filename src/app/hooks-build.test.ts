import { execSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

function jsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? jsFiles(join(dir, e.name))
      : e.name.endsWith('.js')
        ? [join(dir, e.name)]
        : [],
  );
}

test('the production build contains no test hooks', () => {
  const out = mkdtempSync(join(tmpdir(), 'prod-build-'));
  try {
    execSync(`npx vite build --mode production --outDir ${out} --emptyOutDir`, {
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'production' },
    });
    expect(existsSync(out)).toBe(true);
    const files = jsFiles(out);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const code = readFileSync(f, 'utf8');
      expect(code.includes('__game'), '__game in ' + f).toBe(false);
      expect(code.includes('setTimeScale'), 'setTimeScale in ' + f).toBe(false);
      expect(code.includes('teleport'), 'teleport in ' + f).toBe(false);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 60_000);
