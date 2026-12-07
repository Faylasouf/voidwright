import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

async function findJavaScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      const nested = await findJavaScriptFiles(entryPath);
      for (const file of nested) files.push(file);
    } else if (entry.isFile() && path.extname(entry.name) === '.js') {
      files.push(entryPath);
    }
  }
  return files;
}

test('engine/math source does not use Math.random', async () => {
  const mathRoot = path.resolve(process.cwd(), 'engine', 'math');
  const files = await findJavaScriptFiles(mathRoot);
  for (const file of files) {
    assert.doesNotMatch(await readFile(file, 'utf8'), /Math\.random/, `${file} must not use Math.random`);
  }
});