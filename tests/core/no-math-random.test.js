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
      const nestedFiles = await findJavaScriptFiles(entryPath);
      for (const nestedFile of nestedFiles) files.push(nestedFile);
    } else if (entry.isFile() && path.extname(entry.name) === '.js') {
      files.push(entryPath);
    }
  }

  return files;
}

test('engine source does not use Math.random', async () => {
  const engineRoot = path.resolve(process.cwd(), 'engine');
  const sourceFiles = await findJavaScriptFiles(engineRoot);

  for (const sourceFile of sourceFiles) {
    const source = await readFile(sourceFile, 'utf8');
    assert.doesNotMatch(source, /Math\.random/, `${sourceFile} must not use Math.random`);
  }
});