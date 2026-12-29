const STORAGE_KEYS = {
  queue: 'platino_queue_v1',
  favs: 'platino_favs_v1',
  sung: 'platino_sung_v1',
  overrides: 'platino_diff_overrides_v1',
  theme: 'platino_theme_v1',
};

const DIFF_META = {
  1: { label: 'Beginner', full: 'Beginner Friendly', tip: 'Relaxed pace & comfortable range — great warm-up or crowd singalong!' },
  2: { label: 'Moderate', full: 'Moderate', tip: 'Steady pop/OPM range with a few memorable chorus notes. Easy to enjoy.' },
  3: { label: 'Challenging', full: 'Challenging', tip: 'Wider range, big dynamics, or quicker phrasing — pace your breath.' },
  4: { label: 'Birit / Pro', full: 'Birit / Pro', tip: 'High belts, soaring chorus, or fast runs. Warm up your voice first!' },
};

const POP_LABELS = {
  1: 'Deep Cut',
  2: 'Known',
  3: 'Popular',
  4: 'Crowd Favorite',
  5: 'Classic Staple',
};

const OCC_META = {
  christmas: { label: 'Christmas', emoji: '🎄', desc: 'Pasko & holiday favorites' },
  birthday: { label: 'Birthday', emoji: '🎂', desc: 'Cheers & celebration vibes' },
  hugot: { label: 'Hugot', emoji: '💔', desc: 'Heartbreak & feels' },
  love: { label: 'Love', emoji: '💖', desc: 'Romance, harana & wedding' },
  party: { label: 'Party', emoji: '🕺', desc: 'Dance & high-energy bops' },
  barkada: { label: 'Barkada', emoji: '🍻', desc: 'Inuman & tropa singalongs' },
  chill: { label: 'Chill', emoji: '☕', desc: 'Acoustic & laid-back' },
  throwback: { label: 'Throwback', emoji: '📼', desc: 'Oldies & 90s–2000s hits' },
  regional: { label: 'Regional', emoji: '🌺', desc: 'Visayan, Ilocano, Waray & more' },
  inspirational: { label: 'Inspire', emoji: '✨', desc: 'Uplifting & worship picks' },
};

const PAGE_SIZE = 60;

const state = {
  meta: null,
  songs: [], // enriched runtime objects
  byCode: new Map(),
  filtered: [],
  renderedCount: 0,
  activeTab: 'search',
  qtab: 'queue',
  query: '',
  scope: 'all',
  diff: 0,
  occasion: '',
  minPop: 0,
  section: '',
  volume: '',
  curatedOnly: false,
  sort: 'popular',
  queue: loadJson(STORAGE_KEYS.queue, []),
  favs: loadJson(STORAGE_KEYS.favs, []),
  sung: loadJson(STORAGE_KEYS.sung, []),
  overrides: loadJson(STORAGE_KEYS.overrides, {}),
  openSongCode: null,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function loadJson(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

function norm(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDiff(song) {
  return state.overrides[song.code] || song.diff;
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 1800);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  navigator.vibrate?.(12);
  toast(label || `Copied ${text}`);
}

// --- Theme ---
function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme) || 'dark';
  applyTheme(saved);
  $('#theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem(STORAGE_KEYS.theme, next);
  });
}

function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $('#theme-icon-sun').hidden = t === 'light';
  $('#theme-icon-moon').hidden = t !== 'light';
  $('#theme-color-meta').setAttribute('content', t === 'light' ? '#F6F4EE' : '#0E0F14');
}

// --- Load Data ---
async function initData() {
  const res = await fetch('./data/songs.json');
  const payload = await res.json();
  state.meta = payload.meta;
  const { volumes, sections, occasions } = state.meta;

  state.songs = payload.songs.map((arr) => {
    const [code, title, artist, volIdx, secIdx, page, diff, pop, occIdxs, curated] = arr;
    const volume = volumes[volIdx];
    const section = sections[secIdx];
    const occList = occIdxs.map((i) => occasions[i]);
    const volNumMatch = volume.match(/(\d+)/);
    const volNum = volNumMatch ? parseInt(volNumMatch[1], 10) : 0;
    const obj = {
      code,
      title,
      artist,
      volume,
      volNum,
      section,
      page,
      diff,
      pop,
      occs: occList,
      curated: !!curated,
      _t: norm(title),
      _a: norm(artist),
      _tl: title.toLowerCase(),
      _al: artist.toLowerCase(),
    };
    state.byCode.set(code, obj);
    return obj;
  });

  // Clean any stale codes in queue/favs/sung
  state.queue = state.queue.filter((c) => state.byCode.has(c));
  state.favs = state.favs.filter((c) => state.byCode.has(c));
  state.sung = state.sung.filter((c) => state.byCode.has(c));

  $('#header-subtitle').textContent = `KS-5 / KS-10 · ${state.songs.length.toLocaleString()} songs`;
  populateStaticUI();
  updateQueueBadges();
  applyFilters(true);
}

function populateStaticUI() {
  // Occasion chip rail
  const rail = $('#occasion-rail');
  const allBtn = `<button class="chip active" data-occ="">All Occasions</button>`;
  const occBtns = state.meta.occasions
    .map((slug) => {
      const m = OCC_META[slug] || { label: slug, emoji: '🎵' };
      return `<button class="chip" data-occ="${slug}">${m.emoji} ${m.label}</button>`;
    })
    .join('');
  rail.innerHTML = allBtn + occBtns;

  // Section & Volume filter selects
  const secSel = $('#filter-section');
  secSel.innerHTML = `<option value="">All sections (${state.songs.length.toLocaleString()})</option>` +
    state.meta.sections.map((sec) => {
      const cnt = state.songs.filter((s) => s.section === sec).length;
      return `<option value="${esc(sec)}">${esc(sec)} (${cnt.toLocaleString()})</option>`;
    }).join('');

  const volSel = $('#filter-volume');
  volSel.innerHTML = `<option value="">All volumes (Vol. 2–36)</option>` +
    [...state.meta.volumes].reverse().map((v) => {
      const cnt = state.songs.filter((s) => s.volume === v).length;
      return `<option value="${esc(v)}">${esc(v)} (${cnt.toLocaleString()})</option>`;
    }).join('');

  // Discover Tab
  const discOcc = $('#discover-occasions');
  discOcc.innerHTML = state.meta.occasions.map((slug) => {
    const m = OCC_META[slug];
    const cnt = state.songs.filter((s) => s.occs.includes(slug)).length;
    return `<button class="disc-card" data-jump-occ="${slug}">
      <span class="disc-emoji">${m.emoji}</span>
      <strong>${m.label}</strong>
      <span>${m.desc} · ${cnt.toLocaleString()}</span>
    </button>`;
  }).join('');

  const discLevels = $('#discover-levels');
  discLevels.innerHTML = [
    { d: 1, emoji: '🟢', cls: 'accent-d1', title: 'Beginner Friendly', sub: 'Easy singalongs & warm-ups' },
    { d: 2, emoji: '🔵', cls: '', title: 'Moderate', sub: 'Crowd-friendly everyday range' },
    { d: 3, emoji: '🟡', cls: '', title: 'Challenging', sub: 'Big choruses & energy' },
    { d: 4, emoji: '🔥', cls: 'accent-d4', title: 'Birit / Pro', sub: 'Showstoppers & high belts' },
  ].map((l) => {
    const cnt = state.songs.filter((s) => getDiff(s) === l.d).length;
    return `<button class="disc-card ${l.cls}" data-jump-diff="${l.d}">
      <span class="disc-emoji">${l.emoji}</span>
      <strong>${l.title}</strong>
      <span>${l.sub} · ${cnt.toLocaleString()}</span>
    </button>`;
  }).join('');

  const discHi = $('#discover-highlights');
  const stapleCnt = state.songs.filter((s) => s.pop === 5).length;
  const v36Cnt = state.songs.filter((s) => s.volume === 'Vol. 36').length;
  const curatedCnt = state.songs.filter((s) => s.curated).length;
  const visCnt = state.songs.filter((s) => s.section === 'Visayan Songs').length;
  discHi.innerHTML = `
    <button class="disc-card accent-gold" data-jump-preset="staples">
      <span class="disc-emoji">👑</span>
      <strong>Videoke Staples</strong>
      <span>${stapleCnt} classic 5/5 anthems</span>
    </button>
    <button class="disc-card accent-gold" data-jump-preset="vol36">
      <span class="disc-emoji">🆕</span>
      <strong>Vol. 36 Latest</strong>
      <span>${v36Cnt} brand-new additions</span>
    </button>
    <button class="disc-card" data-jump-preset="curated">
      <span class="disc-emoji">⭐</span>
      <strong>Curated Picks</strong>
      <span>${curatedCnt} hand-tagged songs</span>
    </button>
    <button class="disc-card" data-jump-preset="visayan">
      <span class="disc-emoji">🌴</span>
      <strong>Visayan Classics</strong>
      <span>${visCnt} Cebuano / Bisaya songs</span>
    </button>
  `;

  // Guide stats
  $('#guide-curated-count').textContent = state.meta.curatedSongs.toLocaleString();
  const easyCnt = state.songs.filter((s) => s.diff === 1).length;
  $('#guide-stats').innerHTML = `
    <div class="stat-box"><strong>${state.songs.length.toLocaleString()}</strong><span>Unique Songs</span></div>
    <div class="stat-box"><strong>${state.meta.volumes.length}</strong><span>Volume PDFs</span></div>
    <div class="stat-box"><strong>${easyCnt.toLocaleString()}</strong><span>Beginner Picks</span></div>
    <div class="stat-box"><strong>${state.meta.sections.length}</strong><span>Sections</span></div>
  `;
}

// --- Filtering & Sorting ---
function applyFilters(resetScroll = false) {
  const qRaw = state.query.trim();
  const qNorm = norm(qRaw);
  const qTokens = qNorm ? qNorm.split(' ') : [];
  const qDigits = qRaw.replace(/\D/g, '');

  const out = [];
  for (let i = 0; i < state.songs.length; i++) {
    const s = state.songs[i];
    if (state.diff && getDiff(s) !== state.diff) continue;
    if (state.occasion && !s.occs.includes(state.occasion)) continue;
    if (state.minPop && s.pop < state.minPop) continue;
    if (state.section && s.section !== state.section) continue;
    if (state.volume && s.volume !== state.volume) continue;
    if (state.curatedOnly && !s.curated) continue;

    if (qNorm || qDigits) {
      let matched = false;
      if (state.scope === 'code') {
        matched = !!qDigits && s.code.includes(qDigits);
      } else if (state.scope === 'title') {
        matched = qTokens.every((t) => s._t.includes(t));
      } else if (state.scope === 'artist') {
        matched = qTokens.every((t) => s._a.includes(t));
      } else {
        // Smart "All" search: code prefix/contains OR all query words appear in title+artist
        if (qDigits && qDigits.length >= 3 && s.code.includes(qDigits)) {
          matched = true;
        } else if (qTokens.length) {
          const combined = s._t + ' ' + s._a + ' ' + s.code;
          matched = qTokens.every((t) => combined.includes(t));
        }
      }
      if (!matched) continue;
    }
    out.push(s);
  }

  // Sort
  const sMode = state.sort;
  if (sMode === 'popular') {
    out.sort((a, b) => {
      // Exact code hit first when searching digits
      if (qDigits && qDigits.length >= 3) {
        const ae = a.code === qDigits ? 1 : 0;
        const be = b.code === qDigits ? 1 : 0;
        if (ae !== be) return be - ae;
      }
      if (qNorm) {
        const ap = a._t.startsWith(qNorm) ? 2 : a._t.includes(qNorm) ? 1 : 0;
        const bp = b._t.startsWith(qNorm) ? 2 : b._t.includes(qNorm) ? 1 : 0;
        if (ap !== bp) return bp - ap;
      }
      if (b.pop !== a.pop) return b.pop - a.pop;
      if (b.curated !== a.curated) return (b.curated ? 1 : 0) - (a.curated ? 1 : 0);
      if (b.volNum !== a.volNum) return b.volNum - a.volNum;
      return a._tl < b._tl ? -1 : a._tl > b._tl ? 1 : 0;
    });
  } else if (sMode === 'easiest') {
    out.sort((a, b) => getDiff(a) - getDiff(b) || b.pop - a.pop || (a._tl < b._tl ? -1 : 1));
  } else if (sMode === 'hardest') {
    out.sort((a, b) => getDiff(b) - getDiff(a) || b.pop - a.pop || (a._tl < b._tl ? -1 : 1));
  } else if (sMode === 'title') {
    out.sort((a, b) => a._tl < b._tl ? -1 : a._tl > b._tl ? 1 : 0);
  } else if (sMode === 'artist') {
    out.sort((a, b) => (a._al || 'zzz').localeCompare(b._al || 'zzz') || a._tl.localeCompare(b._tl));
  } else if (sMode === 'newest') {
    out.sort((a, b) => b.volNum - a.volNum || b.pop - a.pop || a._tl.localeCompare(b._tl));
  } else if (sMode === 'code') {
    out.sort((a, b) => parseInt(a.code, 10) - parseInt(b.code, 10));
  }

  state.filtered = out;
  state.renderedCount = 0;
  syncFilterUI();
  renderList(true);
  if (resetScroll) window.scrollTo({ top: 0, behavior: 'auto' });
}

function syncFilterUI() {
  // Scope pills
  $$('.scope-pill').forEach((b) => b.classList.toggle('active', b.dataset.scope === state.scope));
  // Difficulty chips
  $$('#difficulty-rail .chip').forEach((b) => b.classList.toggle('active', Number(b.dataset.diff) === state.diff));
  // Occasion chips
  $$('#occasion-rail .chip').forEach((b) => b.classList.toggle('active', b.dataset.occ === state.occasion));
  // Sort select
  $('#sort-select').value = state.sort;
  // Clear search btn
  $('#search-clear').hidden = !state.query;

  // Extra filters badge
  const extraCount = (state.minPop ? 1 : 0) + (state.section ? 1 : 0) + (state.volume ? 1 : 0) + (state.curatedOnly ? 1 : 0);
  const badge = $('#filter-count-badge');
  badge.hidden = extraCount === 0;
  badge.textContent = String(extraCount);

  // Active extra summary chips
  const sum = $('#active-filters-summary');
  const chips = [];
  if (state.minPop) chips.push(`Pop ${state.minPop}+`);
  if (state.section) chips.push(state.section);
  if (state.volume) chips.push(state.volume);
  if (state.curatedOnly) chips.push('Curated only');
  sum.hidden = chips.length === 0;
  sum.innerHTML = chips.map((c) => `<span class="summary-chip">${esc(c)}</span>`).join('');

  // Reset button
  const hasAny = Boolean(state.query || state.diff || state.occasion || extraCount || state.scope !== 'all');
  $('#reset-filters-btn').hidden = !hasAny;

  // Results count
  $('#results-count').textContent = `${state.filtered.length.toLocaleString()} song${state.filtered.length === 1 ? '' : 's'}`;
}

function resetAllFilters() {
  state.query = '';
  state.scope = 'all';
  state.diff = 0;
  state.occasion = '';
  state.minPop = 0;
  state.section = '';
  state.volume = '';
  state.curatedOnly = false;
  state.sort = 'popular';
  $('#search-input').value = '';
  syncExtraFilterModal();
  applyFilters(true);
}

// --- Rendering Song Cards ---
function songCardHTML(s, opts = {}) {
  const d = getDiff(s);
  const dMeta = DIFF_META[d];
  const isQueued = state.queue.includes(s.code);
  const isFaved = state.favs.includes(s.code);
  const isSung = opts.showSung && state.sung.includes(s.code);
  const occFirst = s.occs[0] ? OCC_META[s.occs[0]] : null;
  const artistText = s.artist || 'Unknown artist (blank in PDF)';

  return `<article class="song-card ${isSung ? 'is-sung' : ''}" role="listitem" data-code="${s.code}">
    <button class="code-pill" data-action="copy" title="Tap to copy code ${s.code}" aria-label="Copy song code ${s.code}">
      <span>${s.code}</span>
      <small>Copy</small>
    </button>
    <div class="song-body" data-action="detail">
      <div class="song-title">${esc(s.title)}</div>
      <div class="song-artist">${esc(artistText)}</div>
      <div class="song-tags">
        <span class="diff-badge d${d}">${dMeta.label}</span>
        <span class="pop-mini" title="Videoke popularity: ${POP_LABELS[s.pop]}">★ ${s.pop}/5</span>
        ${s.curated ? '<span class="cur-dot" title="Curated videoke pick"></span>' : ''}
        <span class="meta-pill">${occFirst ? `${occFirst.emoji} ${occFirst.label}` : esc(s.section)} · ${esc(s.volume)}</span>
      </div>
    </div>
    <div class="card-actions">
      ${opts.showSung ? `
        <button class="mini-action sung-toggle ${isSung ? 'done' : ''}" data-action="sung" title="${isSung ? 'Mark not sung' : 'Mark as sung'}" aria-label="Toggle sung">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </button>
      ` : `
        <button class="mini-action ${isQueued ? 'queued' : ''}" data-action="queue" title="${isQueued ? 'Remove from queue' : 'Add to queue'}" aria-label="${isQueued ? 'Remove from queue' : 'Add to queue'}">
          ${isQueued
            ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`
            : `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`}
        </button>
      `}
      <button class="mini-action ${isFaved ? 'faved' : ''}" data-action="fav" title="${isFaved ? 'Remove favorite' : 'Favorite'}" aria-label="${isFaved ? 'Remove favorite' : 'Favorite'}">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="${isFaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
        </svg>
      </button>
    </div>
  </article>`;
}

function renderList(replace = false) {
  const list = $('#song-list');
  const empty = $('#empty-state');
  const loadWrap = $('#load-more-wrap');

  if (state.filtered.length === 0) {
    list.innerHTML = '';
    empty.hidden = false;
    loadWrap.hidden = true;
    return;
  }

  empty.hidden = true;
  if (replace) {
    list.innerHTML = '';
    state.renderedCount = 0;
  }

  const nextSlice = state.filtered.slice(state.renderedCount, state.renderedCount + PAGE_SIZE);
  list.insertAdjacentHTML('beforeend', nextSlice.map((s) => songCardHTML(s)).join(''));
  state.renderedCount += nextSlice.length;

  const rem = state.filtered.length - state.renderedCount;
  loadWrap.hidden = rem <= 0;
  if (rem > 0) {
    $('#load-more-btn').textContent = `Show more (${rem.toLocaleString()} left)`;
  }
}

function renderQueueTab() {
  const isQueue = state.qtab === 'queue';
  const codes = isQueue ? state.queue : state.favs;
  const songs = codes.map((c) => state.byCode.get(c)).filter(Boolean);

  $('#qtab-queue-count').textContent = state.queue.length;
  $('#qtab-favs-count').textContent = state.favs.length;
  $$('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.qtab === state.qtab));

  const list = $('#queue-list');
  const empty = $('#queue-empty');
  $('#copy-queue-btn').hidden = songs.length === 0;
  $('#clear-queue-btn').hidden = songs.length === 0;

  if (songs.length === 0) {
    list.innerHTML = '';
    empty.hidden = false;
    $('#queue-empty-title').textContent = isQueue ? 'Your queue is empty' : 'No favorites yet';
    $('#queue-empty-desc').innerHTML = isQueue
      ? 'Tap the <strong>+</strong> button on any song to line up your next turn.'
      : 'Tap the <strong>heart</strong> on songs you love singing again and again.';
    return;
  }

  empty.hidden = true;
  list.innerHTML = songs.map((s) => songCardHTML(s, { showSung: isQueue })).join('');
}

function updateQueueBadges() {
  const unsungCount = state.queue.filter((c) => !state.sung.includes(c)).length;
  const badge = $('#nav-queue-badge');
  badge.hidden = unsungCount === 0;
  badge.textContent = String(unsungCount);
  $('#qtab-queue-count').textContent = state.queue.length;
  $('#qtab-favs-count').textContent = state.favs.length;
}

// --- Queue / Fav / Override Mutations ---
function toggleQueue(code) {
  const idx = state.queue.indexOf(code);
  if (idx >= 0) {
    state.queue.splice(idx, 1);
    state.sung = state.sung.filter((c) => c !== code);
    toast('Removed from queue');
  } else {
    state.queue.push(code);
    navigator.vibrate?.(10);
    toast(`Queued ${code}`);
  }
  saveJson(STORAGE_KEYS.queue, state.queue);
  saveJson(STORAGE_KEYS.sung, state.sung);
  updateQueueBadges();
  refreshSongCards(code);
  if (state.activeTab === 'queue') renderQueueTab();
  if (state.openSongCode === code) openSongDetail(code, true);
}

function toggleFav(code) {
  const idx = state.favs.indexOf(code);
  if (idx >= 0) {
    state.favs.splice(idx, 1);
    toast('Removed from favorites');
  } else {
    state.favs.push(code);
    navigator.vibrate?.(10);
    toast('Saved to favorites');
  }
  saveJson(STORAGE_KEYS.favs, state.favs);
  updateQueueBadges();
  refreshSongCards(code);
  if (state.activeTab === 'queue') renderQueueTab();
  if (state.openSongCode === code) openSongDetail(code, true);
}

function toggleSung(code) {
  const idx = state.sung.indexOf(code);
  if (idx >= 0) {
    state.sung.splice(idx, 1);
  } else {
    state.sung.push(code);
    toast('Marked as sung 🎤');
  }
  saveJson(STORAGE_KEYS.sung, state.sung);
  updateQueueBadges();
  if (state.activeTab === 'queue') renderQueueTab();
}

function refreshSongCards(code) {
  const s = state.byCode.get(code);
  if (!s) return;
  $$(`#song-list .song-card[data-code="${code}"]`).forEach((el) => {
    el.outerHTML = songCardHTML(s);
  });
}

// --- Song Detail Bottom Sheet ---
function openSongDetail(code, skipAnim = false) {
  const s = state.byCode.get(code);
  if (!s) return;
  state.openSongCode = code;
  const d = getDiff(s);
  const dMeta = DIFF_META[d];
  const isOverridden = !!state.overrides[s.code];
  const isQueued = state.queue.includes(s.code);
  const isFaved = state.favs.includes(s.code);

  const diffBars = [1, 2, 3, 4].map((i) => `<span class="bar ${i <= d ? `on-d${d}` : ''}"></span>`).join('');
  const popBars = [1, 2, 3, 4, 5].map((i) => `<span class="bar ${i <= s.pop ? 'on-gold' : ''}"></span>`).join('');

  $('#song-sheet-body').innerHTML = `
    <button class="detail-code-box" id="detail-copy-code" aria-label="Copy code ${s.code}">
      <span>Platinum Song Code · Tap to Copy</span>
      <strong>${s.code}</strong>
    </button>
    <h2 class="detail-title" id="sheet-title">${esc(s.title)}</h2>
    <p class="detail-artist">${esc(s.artist || 'Unknown artist (blank in PDF)')}</p>

    <div class="detail-meta-row">
      <span class="detail-meta-chip">${esc(s.volume)} · p.${s.page}</span>
      <span class="detail-meta-chip">${esc(s.section)}</span>
      <span class="tag-pill ${s.curated ? 'curated' : 'estimate'}">${s.curated ? '★ Curated Pick' : 'Guide Estimate'}</span>
    </div>

    <div class="meter-grid">
      <div class="meter-card">
        <div class="meter-label">
          <span>Vocal Level</span>
          ${isOverridden ? '<span style="color:var(--gold)">Yours</span>' : ''}
        </div>
        <div class="meter-val" style="color:var(--d${d})">${dMeta.label}</div>
        <div class="bars">${diffBars}</div>
      </div>
      <div class="meter-card">
        <div class="meter-label"><span>Videoke Pop.</span><span>${s.pop}/5</span></div>
        <div class="meter-val" style="color:var(--gold)">${POP_LABELS[s.pop]}</div>
        <div class="bars">${popBars}</div>
      </div>
    </div>

    <div class="tip-box"><strong>Singing tip:</strong> ${dMeta.tip}</div>

    <div class="detail-section-label">Occasions (tap to browse similar)</div>
    <div class="chip-rail" style="margin-top:0">
      ${s.occs.map((o) => {
        const m = OCC_META[o];
        return `<button class="chip" data-detail-occ="${o}">${m.emoji} ${m.label}</button>`;
      }).join('')}
    </div>

    <div class="detail-section-label">Adjust difficulty for your group</div>
    <div class="override-row">
      ${[1, 2, 3, 4].map((lvl) => `
        <button class="ov-btn d${lvl} ${d === lvl ? 'active' : ''}" data-override="${lvl}">${DIFF_META[lvl].label}</button>
      `).join('')}
    </div>

    <div class="detail-actions">
      <button class="primary-btn" id="detail-queue-btn">${isQueued ? '✓ In Queue' : '+ Queue'}</button>
      <button class="secondary-btn" id="detail-fav-btn">${isFaved ? '♥ Saved' : '♡ Save'}</button>
      ${s.artist ? `<button class="secondary-btn" id="detail-more-artist" title="More by artist">More</button>` : ''}
    </div>
  `;

  $('#detail-copy-code').onclick = () => copyText(s.code, `Copied ${s.code} — punch it in!`);
  $('#detail-queue-btn').onclick = () => toggleQueue(s.code);
  $('#detail-fav-btn').onclick = () => toggleFav(s.code);
  const moreBtn = $('#detail-more-artist');
  if (moreBtn) {
    moreBtn.onclick = () => {
      closeSheets();
      switchTab('search');
      state.scope = 'artist';
      state.query = s.artist.split(/\s+(?:ft\.?|feat\.?|&|,)/i)[0].trim();
      $('#search-input').value = state.query;
      applyFilters(true);
    };
  }
  $$('#song-sheet-body [data-detail-occ]').forEach((btn) => {
    btn.onclick = () => {
      closeSheets();
      switchTab('search');
      state.occasion = btn.dataset.detailOcc;
      state.query = '';
      $('#search-input').value = '';
      applyFilters(true);
    };
  });
  $$('#song-sheet-body [data-override]').forEach((btn) => {
    btn.onclick = () => {
      const lvl = Number(btn.dataset.override);
      if (lvl === s.diff) {
        delete state.overrides[s.code];
        toast('Reset to default level');
      } else {
        state.overrides[s.code] = lvl;
        toast(`Set to ${DIFF_META[lvl].label}`);
      }
      saveJson(STORAGE_KEYS.overrides, state.overrides);
      refreshSongCards(s.code);
      openSongDetail(s.code, true);
    };
  });

  if (!skipAnim) {
    $('#sheet-backdrop').hidden = false;
    $('#song-sheet').hidden = false;
    $('#filters-sheet').hidden = true;
  }
}

function openFiltersSheet() {
  syncExtraFilterModal();
  $('#sheet-backdrop').hidden = false;
  $('#filters-sheet').hidden = false;
  $('#song-sheet').hidden = true;
}

function syncExtraFilterModal() {
  $$('#filter-pop-group .seg-opt').forEach((b) => b.classList.toggle('active', Number(b.dataset.pop) === state.minPop));
  $('#filter-section').value = state.section;
  $('#filter-volume').value = state.volume;
  $('#filter-curated-only').checked = state.curatedOnly;
}

function closeSheets() {
  $('#sheet-backdrop').hidden = true;
  $('#song-sheet').hidden = true;
  $('#filters-sheet').hidden = true;
  state.openSongCode = null;
}

// --- Tabs ---
function switchTab(tab) {
  state.activeTab = tab;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  if (tab === 'queue') renderQueueTab();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

// --- Random Picker ---
function pickRandomSong(easyOnly = false) {
  let pool;
  if (easyOnly) {
    pool = state.songs.filter((s) => getDiff(s) === 1 && s.pop >= 4);
  } else {
    pool = state.filtered.length ? state.filtered.filter((s) => s.pop >= 3) : [];
    if (!pool.length) pool = state.songs.filter((s) => s.pop >= 4);
  }
  const pick = pool[Math.floor(Math.random() * pool.length)];
  if (pick) openSongDetail(pick.code);
}

// --- Event Wiring ---
function bindEvents() {
  // Search input (debounced lightly for buttery typing on mobile)
  let t;
  $('#search-input').addEventListener('input', (e) => {
    clearTimeout(t);
    const val = e.target.value;
    $('#search-clear').hidden = !val;
    t = setTimeout(() => {
      state.query = val;
      applyFilters(true);
    }, 90);
  });

  $('#search-clear').addEventListener('click', () => {
    $('#search-input').value = '';
    state.query = '';
    $('#search-input').focus();
    applyFilters(true);
  });

  // Scope pills
  $$('.scope-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.scope = btn.dataset.scope;
      applyFilters(true);
    });
  });

  // Difficulty chips
  $('#difficulty-rail').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.diff = Number(chip.dataset.diff);
    applyFilters(true);
  });

  // Occasion chips
  $('#occasion-rail').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.occasion = chip.dataset.occ;
    applyFilters(true);
  });

  // Sort
  $('#sort-select').addEventListener('change', (e) => {
    state.sort = e.target.value;
    applyFilters(true);
  });

  // Reset buttons
  $('#reset-filters-btn').addEventListener('click', resetAllFilters);
  $('#empty-reset-btn').addEventListener('click', resetAllFilters);

  // More filters sheet
  $('#more-filters-btn').addEventListener('click', openFiltersSheet);
  $('#filters-sheet-close').addEventListener('click', closeSheets);
  $('#song-sheet-close').addEventListener('click', closeSheets);
  $('#sheet-backdrop').addEventListener('click', closeSheets);

  $('#filter-pop-group').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-opt');
    if (!b) return;
    $$('#filter-pop-group .seg-opt').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
  });

  $('#filters-apply-btn').addEventListener('click', () => {
    const activePop = $('#filter-pop-group .seg-opt.active');
    state.minPop = activePop ? Number(activePop.dataset.pop) : 0;
    state.section = $('#filter-section').value;
    state.volume = $('#filter-volume').value;
    state.curatedOnly = $('#filter-curated-only').checked;
    closeSheets();
    applyFilters(true);
  });

  $('#filters-clear-btn').addEventListener('click', () => {
    state.minPop = 0;
    state.section = '';
    state.volume = '';
    state.curatedOnly = false;
    syncExtraFilterModal();
    closeSheets();
    applyFilters(true);
  });

  // Song list delegation (both Search & Queue views)
  const handleCardClick = (e) => {
    const card = e.target.closest('.song-card');
    if (!card) return;
    const code = card.dataset.code;
    const actionEl = e.target.closest('[data-action]');
    const action = actionEl ? actionEl.dataset.action : 'detail';
    if (action === 'copy') copyText(code, `Copied code ${code}`);
    else if (action === 'queue') toggleQueue(code);
    else if (action === 'fav') toggleFav(code);
    else if (action === 'sung') toggleSung(code);
    else openSongDetail(code);
  };
  $('#song-list').addEventListener('click', handleCardClick);
  $('#queue-list').addEventListener('click', handleCardClick);

  // Load more + infinite scroll
  $('#load-more-btn').addEventListener('click', () => renderList(false));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && state.activeTab === 'search' && state.renderedCount < state.filtered.length) {
        renderList(false);
      }
    }, { rootMargin: '240px' });
    io.observe($('#scroll-sentinel'));
  }

  // Bottom nav
  $$('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Header & Discover random picks
  $('#random-btn').addEventListener('click', () => pickRandomSong(false));
  $('#spin-easy-btn').addEventListener('click', () => pickRandomSong(true));
  $('#spin-any-btn').addEventListener('click', () => pickRandomSong(false));

  // Discover cards
  $('#view-discover').addEventListener('click', (e) => {
    const occCard = e.target.closest('[data-jump-occ]');
    const diffCard = e.target.closest('[data-jump-diff]');
    const presetCard = e.target.closest('[data-jump-preset]');
    if (!occCard && !diffCard && !presetCard) return;

    resetAllFilters();
    if (occCard) {
      state.occasion = occCard.dataset.jumpOcc;
    } else if (diffCard) {
      state.diff = Number(diffCard.dataset.jumpDiff);
    } else if (presetCard) {
      const p = presetCard.dataset.jumpPreset;
      if (p === 'staples') state.minPop = 5;
      else if (p === 'vol36') { state.volume = 'Vol. 36'; state.sort = 'title'; }
      else if (p === 'curated') state.curatedOnly = true;
      else if (p === 'visayan') state.section = 'Visayan Songs';
    }
    switchTab('search');
    applyFilters(true);
  });

  // Queue tab controls
  $$('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.qtab = btn.dataset.qtab;
      renderQueueTab();
    });
  });
  $('#queue-go-search-btn').addEventListener('click', () => switchTab('search'));

  $('#copy-queue-btn').addEventListener('click', () => {
    const codes = state.qtab === 'queue' ? state.queue : state.favs;
    const lines = codes
      .map((c, i) => {
        const s = state.byCode.get(c);
        return s ? `${i + 1}. ${s.code} — ${s.title}${s.artist ? ` (${s.artist})` : ''}` : null;
      })
      .filter(Boolean);
    copyText(lines.join('\n'), `Copied ${lines.length} songs!`);
  });

  $('#clear-queue-btn').addEventListener('click', () => {
    if (state.qtab === 'queue') {
      state.queue = [];
      state.sung = [];
      saveJson(STORAGE_KEYS.queue, []);
      saveJson(STORAGE_KEYS.sung, []);
      toast('Queue cleared');
    } else {
      state.favs = [];
      saveJson(STORAGE_KEYS.favs, []);
      toast('Favorites cleared');
    }
    updateQueueBadges();
    renderQueueTab();
  });

  // Guide resets
  $('#clear-overrides-btn').addEventListener('click', () => {
    state.overrides = {};
    saveJson(STORAGE_KEYS.overrides, {});
    applyFilters(false);
    toast('Custom difficulty ratings reset');
  });
  $('#clear-all-storage-btn').addEventListener('click', () => {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    state.queue = [];
    state.favs = [];
    state.sung = [];
    state.overrides = {};
    updateQueueBadges();
    applyFilters(false);
    toast('All saved data cleared');
  });

  // Escape closes sheets
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSheets();
  });
}

// --- Boot ---
initTheme();
bindEvents();
initData().catch((err) => {
  console.error(err);
  $('#results-count').textContent = 'Failed to load catalog';
  $('#song-list').innerHTML = `<div class="empty-state"><div class="empty-emoji">⚠️</div><h3>Couldn't load songbook data</h3><p>Serve this folder over HTTP (e.g. <code>python3 -m http.server</code>).</p></div>`;
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
