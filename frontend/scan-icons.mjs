import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

function findFiles(dir, ext) {
  let results = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules') {
      results = results.concat(findFiles(fullPath, ext));
    } else if (ext.some(e => entry.name.endsWith(e))) {
      results.push(fullPath);
    }
  }
  return results;
}

const files = findFiles('./src', ['.tsx']);
const svgPattern = /<svg[^>]*>([\s\S]*?)<\/svg>/g;

const svgMap = new Map();

for (const file of files) {
  const content = readFileSync(file, 'utf8');
  let match;
  while ((match = svgPattern.exec(content)) !== null) {
    const fullSvg = match[0];

    const paths = [];
    const tempRegex = /d="([^"]+)"/g;
    let pm;
    while ((pm = tempRegex.exec(fullSvg)) !== null) {
      paths.push(pm[1]);
    }

    const circles = [];
    const circleRegex = /<circle[^/]*\/>/g;
    let cm;
    while ((cm = circleRegex.exec(fullSvg)) !== null) {
      circles.push(cm[0]);
    }

    const key = paths.join('|||') + (circles.length ? '###CIRCLES:' + circles.length : '');
    if (!key) continue;

    if (!svgMap.has(key)) {
      svgMap.set(key, { files: new Set(), svg: fullSvg, paths, circles });
    }
    svgMap.get(key).files.add(file);
  }
}

let idx = 0;
for (const [key, val] of svgMap) {
  idx++;
  const shortPaths = val.paths.map(p => p.substring(0, 70) + (p.length > 70 ? '...' : ''));
  const fileList = Array.from(val.files).map(f => f.replace('./src/', '')).join(', ');
  console.log(`[${idx}] x${val.files.size} | ${fileList}`);
  console.log(`    ${shortPaths.join(' | ')}`);
  if (val.circles.length) console.log(`    circles: ${val.circles.length}`);
}
console.log(`\n--- Total unique SVGs: ${svgMap.size} ---`);
