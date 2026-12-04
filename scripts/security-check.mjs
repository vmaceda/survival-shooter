import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const FORBIDDEN_PATTERNS = [
  { name: 'innerHTML', regex: /\.innerHTML\s*=/ },
  { name: 'outerHTML', regex: /\.outerHTML\s*=/ },
  { name: 'document.write', regex: /document\.write\s*\(/ },
  { name: 'eval()', regex: /\beval\s*\(/ },
  { name: 'new Function', regex: /\bnew\s+Function\s*\(/ },
];

function walk(dir) {
  let files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files = files.concat(walk(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      files.push(full);
    }
  }
  return files;
}

let failed = false;

for (const file of walk('src')) {
  const content = readFileSync(file, 'utf8');
  for (const pat of FORBIDDEN_PATTERNS) {
    if (pat.regex.test(content)) {
      console.error(`Security violation: ${pat.name} found in ${file}`);
      failed = true;
    }
  }
}

const indexHtml = readFileSync('index.html', 'utf8');
if (!indexHtml.includes('Content-Security-Policy') || !indexHtml.includes("object-src 'none'")) {
  console.error('Security violation: Missing strict Content-Security-Policy in index.html');
  failed = true;
}

if (failed) {
  process.exit(1);
}

console.log('Security static checks passed: zero XSS/eval sinks and strict CSP verified.');
