import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { compileWorld } from '../engine/world/compile.js';
import { validateWorld } from '../engine/world/validate.js';

const args = process.argv.slice(2);
if (args.length === 0) {
  process.stderr.write('Usage: node tools/compile-world.js <input.world.json> [-o <output.vwld>]\n');
  process.exit(1);
}

const inputPath = args[0];
const outFlagIdx = args.indexOf('-o');
const outputPath = outFlagIdx >= 0 && args[outFlagIdx + 1]
  ? args[outFlagIdx + 1]
  : inputPath.replace(/\.world\.json$/i, '.vwld');

let source;
try {
  source = JSON.parse(readFileSync(inputPath, 'utf8'));
} catch (error) {
  process.stderr.write(`Failed to read/parse ${inputPath}: ${error.message}\n`);
  process.exit(1);
}

const validation = validateWorld(source);
if (!validation.ok) {
  process.stderr.write(`Validation failed for ${inputPath}:\n`);
  for (const err of validation.errors) process.stderr.write(`  - ${err}\n`);
  process.exit(1);
}

const compiled = compileWorld(source);
mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
writeFileSync(outputPath, compiled);

process.stdout.write(`Compiled ${inputPath} -> ${outputPath} (${compiled.byteLength} bytes)\n`);
process.stdout.write(`Counts: entities=${validation.stats.entities}, meshes=${validation.stats.meshes}, stars=${validation.stats.stars}, lights=${validation.stats.lights}, behaviours=${validation.stats.behaviours}\n`);
if (validation.warnings.length > 0) {
  process.stdout.write('Warnings:\n');
  for (const w of validation.warnings) process.stdout.write(`  - ${w}\n`);
}
