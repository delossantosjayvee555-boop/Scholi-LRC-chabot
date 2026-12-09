#!/usr/bin/env node
// Usage: node scripts/set-embed-origins.mjs https://school.example.edu https://*.partner.org
// Rewrites the embeddable-pages frame-ancestors rule in vercel.json (Microsoft Teams hosts are always included).
// Run with no arguments to reset to Microsoft hosts only. Commit and redeploy afterwards.
import { readFileSync, writeFileSync } from 'node:fs';
import { frameAncestorsValue } from '../lib/security/embed-origins.mjs';

const file = new URL('../vercel.json', import.meta.url);
const cfg = JSON.parse(readFileSync(file, 'utf8'));
const rule = cfg.headers.find((h) => h.headers?.some((x) => x.key === 'Content-Security-Policy' && x.value.startsWith('frame-ancestors') && h.source.startsWith('/((?!')));
if (!rule) { console.error('Embeddable-pages rule not found in vercel.json'); process.exit(1); }
const value = frameAncestorsValue(process.argv.slice(2));
rule.headers.find((x) => x.key === 'Content-Security-Policy').value = value;
writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
console.log(value);
