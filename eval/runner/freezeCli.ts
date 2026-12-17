/// <reference types="node" />
/** BM-062: writes the frozen manifest. Run once per new set version: npm run eval:freeze */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { buildManifest, MANIFEST_PATH } from './freeze';

const manifest = buildManifest(process.argv[2] ?? new Date().toISOString().slice(0, 10));
mkdirSync(dirname(MANIFEST_PATH), { recursive: true });
writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
console.log(`Frozen v${manifest.setVersion}: ${manifest.scenarios.length} scenarios, ${manifest.plan.slots} slots, set ${manifest.setSha256.slice(0, 12)}…`);
