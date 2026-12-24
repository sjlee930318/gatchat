// src/ 를 검사하고 dist/ 로 묶는다. 버전은 내용에서 계산하므로 직접 올릴 필요가 없다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');
const dist = join(root, 'dist');
const errors = [];

// 질문 JSON 구조를 예전 앱이 읽을 수 없게 바꿀 때만 app.js의 SCHEMA와 함께 올린다.
const SCHEMA = 1;

// 앱이 새 질문을 받아 올 웹사이트 주소. SITE_URL이 없으면 git 원격 주소로 GitHub Pages 주소를 만든다.
function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/*$/, '/');
  let remote;
  try {
    remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
  const m = remote.trim().match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/);
  if (!m) return '';
  const host = `${m[1].toLowerCase()}.github.io`;
  return m[2].toLowerCase() === host ? `https://${host}/` : `https://${host}/${m[2]}/`;
}

const categories = readdirSync(join(src, 'data')).filter((f) => f.endsWith('.json')).map((file) => {
  let c;
  try {
    c = JSON.parse(readFileSync(join(src, 'data', file), 'utf8'));
  } catch (e) {
    errors.push(`${file}: JSON 문법 오류 (${e.message})`);
    return null;
  }
  for (const key of ['id', 'name', 'desc']) {
    if (typeof c[key] !== 'string' || !c[key]) errors.push(`${file}: "${key}" 값이 필요합니다`);
  }
  for (const key of ['color', 'wall']) {
    if (!/^#[0-9a-f]{6}$/i.test(c[key] ?? '')) errors.push(`${file}: "${key}"는 #RRGGBB 형식이어야 합니다`);
  }
  if (typeof c.adult !== 'boolean') errors.push(`${file}: "adult"는 true 또는 false여야 합니다`);
  if (!Array.isArray(c.items) || !c.items.length) {
    errors.push(`${file}: "items"가 비어 있습니다`);
    return c;
  }
  const seen = new Set();
  c.items.forEach((it, i) => {
    if (typeof it?.text !== 'string' || !it.text || typeof it?.tag !== 'string' || !it.tag) {
      errors.push(`${file}: ${i + 1}번째 항목에 "text"와 "tag"가 필요합니다`);
    } else if (seen.has(it.text)) {
      errors.push(`${file}: 중복 항목 "${it.text}"`);
    } else seen.add(it.text);
  });
  return c;
}).filter(Boolean).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

const ids = categories.map((c) => c.id);
ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => errors.push(`id "${id}"가 여러 파일에 있습니다`));
if (!categories.length) errors.push('src/data 에 질문 파일이 없습니다');
if (errors.length) {
  console.error('빌드 실패\n- ' + errors.join('\n- '));
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
const assets = readdirSync(src).filter((f) => f !== 'data' && !f.startsWith('.'));
for (const f of assets) cpSync(join(src, f), join(dist, f));
writeFileSync(join(dist, 'data.json'), JSON.stringify(categories));

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const files = {};
for (const f of [...assets.filter((f) => f !== 'sw.js'), 'data.json'].sort()) {
  files[f] = sha(readFileSync(join(dist, f)));
}
const version = sha(JSON.stringify(files)).slice(0, 12);
const site = siteUrl();
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date()).replaceAll('-', '.');
const counts = Object.fromEntries(categories.map((c) => [c.id, c.items.length]));
writeFileSync(join(dist, 'version.json'), JSON.stringify({ version, date, site, schema: SCHEMA, counts, files }, null, 2));

const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`빌드 완료: ${date} (${version}), 가챠 ${categories.length}종, 질문 ${total}개`);
console.log(site ? `앱이 확인할 주소: ${site}` : '앱이 확인할 주소 없음: 앱에서는 질문 업데이트가 꺼집니다 (README 참고)');
