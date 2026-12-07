import { readFileSync } from 'node:fs';
import path from 'node:path';

import { importGltf } from '../engine/world/gltf-import.js';

const inputPath = process.argv[2];
if (!inputPath) {
  process.stderr.write('Usage: node tools/import-model.js <model.glb | model.gltf>\n');
  process.exit(1);
}

const raw = readFileSync(inputPath);
const baseName = path.basename(inputPath, path.extname(inputPath)).replace(/[^a-zA-Z0-9_-]/g, '_');
const report = importGltf(raw, { idPrefix: baseName });

if (!report.ok) {
  process.stderr.write(`Import failed for ${inputPath}:\n`);
  for (const err of report.errors) process.stderr.write(`  - ${err}\n`);
  process.exit(1);
}

process.stdout.write(`Imported ${inputPath}: meshes=${report.stats.meshes}, vertices=${report.stats.vertices}, triangles=${report.stats.triangles}, entities=${report.entities.length}\n`);
if (report.warnings.length > 0) {
  process.stdout.write('Warnings:\n');
  for (const w of report.warnings) process.stdout.write(`  - ${w}\n`);
}
