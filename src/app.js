const $ = (id) => document.getElementById(id);
const KEY = `gachat:${new URL('./', location.href).pathname}:`;
// Capacitor가 iOS·Android 앱 안에서만 넣어 주는 객체
const native = window.Capacitor?.isNativePlatform?.() ? window.Capacitor : null;
const SCHEMA = 1; // 이 코드가 읽을 수 있는 질문 구조
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, calm.matches ? 0 : ms));

// 저장소가 막힌 브라우저에서도 뽑기는 되도록 메모리에 함께 둔다.
const memory = {};
const store = {
  get(k, fallback) {
    if (k in memory) return memory[k];
    try { return JSON.parse(localStorage.getItem(KEY + k)) ?? fallback; } catch { return fallback; }
  },
  set(k, v) {
    memory[k] = v;
    try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* 이번 접속 동안만 유지 */ }
  },
};

let categories = [];
let current;
let tag = null;
let busy = false;

/* ---------- 뽑기 ---------- */

const drawn = () => new Set(store.get('drawn:' + current.id, []));
const pool = () => current.items.filter((it) => !tag || it.tag === tag);
const remaining = () => { const d = drawn(); return pool().filter((it) => !d.has(it.text)); };

function isDark(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.2;
}

function button(label, pressed, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.setAttribute('aria-pressed', pressed);
  b.onclick = onClick;
  return b;
}

function select(cat) {
  if (busy || cat === current) return;
  if (cat.adult && !store.get('adult', false)) {
    $('adultYes').onclick = () => { store.set('adult', true); $('adult').close(); select(cat); };
    $('adult').showModal();
    return;
  }
  current = cat;
  tag = null;
  store.set('last', cat.id);
  render();
}

function render() {
  const root = document.documentElement.style;
  root.setProperty('--m', current.color);
  root.setProperty('--wall', current.wall);
  root.setProperty('--ink', isDark(current.wall) ? '#FFFFFF' : '#241A16');
  root.setProperty('--on-m', isDark(current.color) ? '#FFFFFF' : '#241A16');
  document.querySelector('meta[name=theme-color]').content = current.wall;
  native?.Plugins?.SystemBars?.setStyle({ style: isDark(current.wall) ? 'DARK' : 'LIGHT' }).catch(() => {});

  $('tabs').replaceChildren(...categories.map((c) => button(c.name, c === current, () => select(c))));
  $('plate').textContent = current.name;
  $('desc').textContent = current.desc;
  const tags = [...new Set(current.items.map((it) => it.tag))];
  $('tags').replaceChildren(...[null, ...tags].map((t) => button(t ?? '전체', t === tag, () => {
    if (busy) return;
    tag = t;
    render();
    $('tags').querySelector('[aria-pressed=true]').focus();
  })));
  $('drop').hidden = true;
  renderCount();
}

function renderCount() {
  const left = remaining().length;
  $('left').textContent = left ? `캡슐 ${pool().length}개 중 ${left}개 남았어요` : '캡슐을 모두 뽑았어요';
  $('empty').hidden = left > 0;
  $('refill').hidden = left === pool().length;
  $('knobText').textContent = left ? '돌려서 뽑기' : '다시 채우기';
  renderPile(left);
}

// 창에 보이는 캡슐 수는 실제로 남은 수를 따라간다(최대 24개).
const shades = ['#E5382B', '#FFD43A', '#2456E6', '#1E8A6B', '#F47B20', '#FFA3BD'];
function renderPile(left) {
  const n = Math.min(left, 24);
  const pile = $('pile');
  while (pile.children.length > n) pile.lastChild.remove();
  while (pile.children.length < n) {
    const c = document.createElement('div');
    c.className = 'capsule';
    c.style.setProperty('--c', shades[(pile.children.length * 5 + (pile.children.length >> 2)) % shades.length]);
    pile.append(c);
  }
  shuffle();
}

function shuffle() {
  const box = document.querySelector('.window');
  const size = 48;
  const width = box.clientWidth;
  const perRow = Math.floor((width - 8) / size);
  let row = 0, col = 0;
  for (const c of $('pile').children) {
    const count = perRow - (row % 2);
    const step = (width - 8 - size) / (perRow - 1);
    const x = 4 + (row % 2 ? step / 2 : 0) + col * step + (Math.random() * 4 - 2);
    const y = box.clientHeight - size - 3 - row * 41 - Math.random() * 3;
    c.style.setProperty('--x', x + 'px');
    c.style.setProperty('--y', y + 'px');
    c.style.setProperty('--r', Math.random() * 360 + 'deg');
    if (++col >= count) { col = 0; row++; }
  }
}

function refill() {
  if (busy) return;
  const inPool = new Set(pool().map((it) => it.text));
  store.set('drawn:' + current.id, [...drawn()].filter((t) => !inPool.has(t)));
  $('drop').hidden = true;
  renderCount();
}

async function draw() {
  if (busy) return;
  const left = remaining();
  if (!left.length) return refill();
  busy = true;
  $('knob').setAttribute('aria-disabled', 'true');
  const item = left[Math.floor(Math.random() * left.length)];
  const dial = document.querySelector('.dial');
  const drop = $('drop');

  drop.hidden = true;
  dial.classList.add('turn');
  shuffle();
  await wait(320);
  shuffle();
  await wait(380);
  dial.classList.remove('turn');

  store.set('drawn:' + current.id, [...drawn(), item.text]);
  renderCount();
  const color = shades[Math.floor(Math.random() * shades.length)];
  drop.style.setProperty('--c', color);
  $('result').style.setProperty('--c', color);
  drop.hidden = false;
  drop.classList.remove('fall');
  void drop.offsetWidth; // 애니메이션 다시 시작
  drop.classList.add('fall');
  await wait(680);

  showSlip(item);
  $('knob').removeAttribute('aria-disabled');
  busy = false;
}

function showSlip(item) {
  $('slipTag').textContent = item.tag;
  const text = $('slipText');
  const sides = item.text.split(' vs ');
  text.classList.toggle('vs', sides.length === 2);
  if (sides.length === 2) {
    const [a, vs, b] = ['span', 'b', 'span'].map((t) => document.createElement(t));
    a.textContent = sides[0];
    vs.textContent = 'vs';
    b.textContent = sides[1];
    text.replaceChildren(a, vs, b);
  } else text.textContent = item.text;
  $('slipNote').textContent = item.note ?? '';
  $('slipNote').hidden = !item.note;
  $('again').textContent = remaining().length ? '하나 더 뽑기' : '다시 채우기';
  const dialog = $('result');
  dialog.showModal();
  dialog.style.setProperty('--half', dialog.querySelector('.slip').offsetHeight / 2 + 'px');
}

/* ---------- 버전 확인 ---------- */

let installed; // 지금 화면을 이루는 버전
let bundled; // 앱 설치 파일에 들어 있던 버전
let latest;
let pendingAsk = false;
let updating = false;
const sum = (v) => Object.values(v.counts).reduce((a, b) => a + b, 0);

// 웹은 자기 주소에서, 앱은 배포된 웹사이트에서 최신 버전을 확인한다.
async function fetchLatest() {
  const base = native ? installed.site : '';
  const res = await fetch(`${base}version.json?latest=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('version.json ' + res.status);
  return res.json();
}

async function checkVersion(manual = false) {
  if (updating) return;
  if (native && !installed.site) {
    if (manual) $('checkResult').textContent = '이 앱에는 업데이트 주소가 없어요.';
    return;
  }
  try {
    latest = await fetchLatest();
  } catch {
    if (manual) $('checkResult').textContent = '확인하지 못했어요. 인터넷 연결을 확인해주세요.';
    return;
  }
  installed ??= latest;
  // 앱은 질문만 새로 받는다. 화면이나 기능은 스토어 업데이트로 바뀐다.
  if (native && latest.schema > SCHEMA) {
    if (manual) $('checkResult').textContent = '새 질문을 받으려면 스토어에서 앱을 업데이트해주세요.';
    return;
  }
  const isNew = native
    ? latest.files['data.json'] !== installed.files['data.json']
    : latest.version !== installed.version;
  if (isNew) askUpdate();
  else if (manual) $('checkResult').textContent = '최신 버전이에요.';
}

function askUpdate() {
  // 질문을 읽는 중이면 닫은 뒤에 묻는다.
  if (busy || document.querySelector('dialog[open]')) { pendingAsk = true; return; }
  pendingAsk = false;
  const diff = sum(latest) - sum(installed);
  const what = diff > 0 ? `질문이 ${diff}개 늘었어요. ` : '내용이 바뀌었어요. ';
  const dates = latest.date === installed.date ? '' : `지금은 ${installed.date} 버전이고, ${latest.date} 버전을 받을 수 있어요. `;
  $('updateInfo').textContent = `${what}${dates}뽑은 기록은 그대로 남아요.`;
  $('updateError').hidden = true;
  $('update').showModal();
}

async function downloadQuestions() {
  const hash = latest.files['data.json'];
  const res = await fetch(`${installed.site}data.json?v=${hash}`, { cache: 'no-store', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error('data.json ' + res.status);
  const body = await res.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', body);
  const got = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (got !== hash) throw new Error('data.json 해시 불일치');
  // 저장에 실패하면 새로고침해도 예전 질문이므로 오류로 알린다.
  localStorage.setItem(KEY + 'questions', JSON.stringify({
    bundled: bundled.version,
    info: { ...latest, site: installed.site },
    categories: JSON.parse(new TextDecoder().decode(body)),
  }));
}

async function applyUpdate() {
  updating = true;
  $('updateYes').disabled = $('updateNo').disabled = true;
  $('updateYes').textContent = '업데이트 중';
  $('updateError').hidden = true;
  try {
    if (native) await downloadQuestions();
    const reg = native ? null : await navigator.serviceWorker?.getRegistration();
    if (reg?.active) {
      const reply = await new Promise((resolve, reject) => {
        const ch = new MessageChannel();
        const timer = setTimeout(() => reject(new Error('시간 초과')), 30000);
        ch.port1.onmessage = (e) => { clearTimeout(timer); resolve(e.data); };
        reg.active.postMessage('update', [ch.port2]);
      });
      if (!reply.ok) throw new Error(reply.error);
    }
    location.reload();
  } catch (e) {
    console.error(e);
    updating = false;
    $('updateError').hidden = false;
    $('updateYes').disabled = $('updateNo').disabled = false;
    $('updateYes').textContent = '다시 시도';
  }
}

/* ---------- 시작 ---------- */

$('apk').hidden = Boolean(native) || !/Android/.test(navigator.userAgent);
$('knob').onclick = draw;
$('refill').onclick = refill;
$('close').onclick = () => $('result').close();
$('again').onclick = () => { $('result').close(); draw(); };
$('adultNo').onclick = () => $('adult').close();
$('updateYes').onclick = applyUpdate;
$('updateNo').onclick = () => $('update').close();
$('update').addEventListener('cancel', (e) => { if (updating) e.preventDefault(); });
$('check').onclick = () => { $('checkResult').textContent = ''; checkVersion(true); };
for (const id of ['result', 'adult']) {
  $(id).addEventListener('close', () => setTimeout(() => { if (pendingAsk && !busy) askUpdate(); }));
}
addEventListener('resize', () => current && shuffle());

let lastCheck = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60000) {
    lastCheck = Date.now();
    checkVersion();
  }
});

async function start() {
  const get = async (f) => {
    const r = await fetch(f);
    if (!r.ok) throw new Error(`${f} ${r.status}`);
    return r.json();
  };
  try {
    [categories, installed] = await Promise.all([get('data.json'), get('version.json')]);
  } catch (e) {
    console.error(e);
    $('plate').textContent = '질문을 불러오지 못했어요';
    $('desc').textContent = '인터넷 연결을 확인하고 새로고침해주세요.';
    $('knob').hidden = $('refill').hidden = true;
    return;
  }
  bundled = installed;
  if (native) {
    // 받아 둔 질문은 같은 설치본에서만 쓴다. 앱 자체가 업데이트되면 새로 들어온 질문부터 다시 시작한다.
    const saved = store.get('questions', null);
    if (saved?.bundled === bundled.version) ({ info: installed, categories } = saved);
  }
  const last = categories.find((c) => c.id === store.get('last'));
  current = last && (!last.adult || store.get('adult', false)) ? last : categories.find((c) => !c.adult) ?? categories[0];
  render();
  $('version').textContent = `${installed.date} 버전 (${installed.version.slice(0, 4)}), 질문 ${sum(installed)}개`;
  await checkVersion();
  if (!native) navigator.serviceWorker?.register('sw.js').catch((e) => console.error(e));
}
start();
