/* ============================================================================
 * continuity-porter · floating.js
 * 悬浮球 + 悬浮窗交互层（美化升级版）
 *
 * 职责：只做 DOM / 交互 / 状态同步。所有业务逻辑（立传、托生、档案渲染）
 * 一律通过 window.ContinuityPorter 调用，本文件不实现任何业务算法。
 *
 * 新增美化特性：
 *   1. 四套独立精美主题自由切换（黑曜科技 / 幻紫魅影 / 暖阳琥珀 / 极光冰晶），持久化记忆；
 *   2. 分页分段导航（立传 / 档案库 / 托生 / 预览与日志 / 平铺总览），拒绝冗长混乱；
 *   3. 极客高定 UI：毛玻璃磨砂（Backdrop Blur）、微光流霓、现代开关与拟物微动效；
 *   4. 触发执行时自动平滑切至监控与日志面板，任务进度一目了然。
 * ========================================================================== */

/* ── 常量 ─────────────────────────────────────────────── */

const MODULE = 'cp-floating';

const LS_BALL_POS = 'cpf-ball-pos';
const LS_PANEL_STATE = 'cpf-panel-state'; // { open, minimized }
const LS_SELECTED = 'cpf-selected-profile';
const LS_THEME = 'cpf-theme';
const LS_TAB = 'cpf-active-tab';

const BALL_SIZE = 54;
const BALL_INIT = { right: 28, bottom: 96 };
const DRAG_THRESHOLD = 4;
const LOG_MAX_LINES = 300;
const CP_READY_TIMEOUT_MS = 15000;
const CP_READY_POLL_MS = 60;

/** 可选美化主题清单 */
export const THEMES = [
    { id: 'obsidian', name: '黑曜科技', icon: '🌌', desc: '深邃高科技质感，电光青蓝与翠绿微光' },
    { id: 'violet', name: '幻紫魅影', icon: '🔮', desc: '赛博霓虹夜色，粉紫流光梦幻氛围' },
    { id: 'amber', name: '暖阳琥珀', icon: '🕯️', desc: '旧电台古董档案，温暖沉静的书斋质感' },
    { id: 'frost', name: '极光冰晶', icon: '❄️', desc: '北欧磨砂毛玻璃，轻盈通透冰蓝极简' },
];

/** 选项卡清单 */
const TABS = [
    { id: 'source', label: '立传', icon: '📖', title: '从老角色会话提取结构化档案' },
    { id: 'lib', label: '档案库', icon: '🗄️', title: '管理与校对已生成的角色连续性档案' },
    { id: 'write', label: '托生', icon: '🎭', title: '将档案条目注入新卡世界书' },
    { id: 'out', label: '输出与日志', icon: '📊', title: '实时查看生成进度、内容预览与调试日志' },
    { id: 'all', label: '平铺', icon: '📑', title: '在一个长视图中完整平铺所有分区' },
];

/** 写模式 → 显示哪个世界书字段 */
const MODE_FIELD = {
    newBook: 'book-name',
    existingBook: 'target-book',
    chatBook: 'none',
};

/** 悬浮控件 ↔ 原生控件 的映射（双向同步的唯一真相） */
const FIELD_MAP = [
    { cpf: 'cpf-move-char', native: 'port_move_char', kind: 'value' },
    { cpf: 'cpf-target-char', native: 'port_target_char', kind: 'value' },
    { cpf: 'cpf-floor-start', native: 'port_floor_start', kind: 'value' },
    { cpf: 'cpf-floor-end', native: 'port_floor_end', kind: 'value' },
    { cpf: 'cpf-chunk', native: 'port_chunk', kind: 'value' },
    { cpf: 'cpf-logical-recall', native: 'port_logical_recall', kind: 'checked' },
    { cpf: 'cpf-recall-limit', native: 'port_recall_limit', kind: 'value' },
    { cpf: 'cpf-extract-chat', native: 'port_extract_chat', kind: 'checked' },
    { cpf: 'cpf-extract-world', native: 'port_extract_world', kind: 'checked' },
    { cpf: 'cpf-custom-worldbook', native: 'port_custom_worldbook', kind: 'value' },
    { cpf: 'cpf-extract-db', native: 'port_extract_db', kind: 'checked' },
    { cpf: 'cpf-adapt-world', native: 'port_adapt_world', kind: 'checked' },
    { cpf: 'cpf-custom-identity', native: 'port_custom_identity', kind: 'value' },
    { cpf: 'cpf-api-channel', native: 'port_api_channel', kind: 'value' },
    { cpf: 'cpf-follow-preset', native: 'port_follow_preset', kind: 'checked' },
    { cpf: 'cpf-custom-api-url', native: 'port_custom_api_url', kind: 'value' },
    { cpf: 'cpf-custom-api-key', native: 'port_custom_api_key', kind: 'value' },
    { cpf: 'cpf-custom-api-model', native: 'port_custom_api_model', kind: 'value' },
    { cpf: 'cpf-write-mode', native: 'port_write_mode', kind: 'value' },
    { cpf: 'cpf-book-name', native: 'port_book_name', kind: 'value' },
    { cpf: 'cpf-target-book', native: 'port_target_book', kind: 'value' },
    { cpf: 'cpf-as-constant', native: 'port_as_constant', kind: 'checked' },
    { cpf: 'cpf-split', native: 'port_split', kind: 'checked' },
    { cpf: 'cpf-profile-pick', native: 'port_profile_select', kind: 'value' },
];

/* ── 模块级状态 ────────────────────────────────────────── */

let mounted = false;
let initPromise = null;
let waitTimer = null;

let currentTheme = 'obsidian';
let currentTab = 'source';

/** 当前选中的档案名（悬浮层的选择权威源） */
let selectedProfile = '';
/** 运行中的动作：'build' | 'write' | '' —— 用于防重入 */
let busy = '';
/** 正在把值写回原生控件时置位，避免 change 事件回环 */
let applyingNative = false;
/** 原始（被包装前）的函数引用，避免重复包装导致的套娃 */
let originals = null;
/** 悬浮层是否已经完成过一次初始同步 */
let hydrated = false;

const els = {};

/* ── 基础设施：DOM 帮助函数 ────────────────────────────── */

function h(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs ?? {})) {
        if (v === undefined || v === null) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'html') node.innerHTML = String(v);
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.startsWith('on') && typeof v === 'function') {
            node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (k === 'value') node.value = v;
        else if (k === 'checked') node.checked = !!v;
        else if (v === false) continue;
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
    }
    for (const c of [].concat(children ?? [])) {
        if (c === null || c === undefined || c === false) continue;
        node.append(typeof c === 'string' || typeof c === 'number'
            ? document.createTextNode(String(c))
            : c);
    }
    return node;
}

const $ = (id) => document.getElementById(id);

/**
 * 拿到业务对象；未就绪时返回 null（永不抛）。
 * 依次尝试：当前作用域 → 宿主顶层窗口 → 父窗口。
 * 酒馆助手/油猴模式下实例可能挂在另一层 window 上，单看 globalThis 会误判为“不可用”，
 * 表现就是按钮点了完全没反应。
 */
function api() {
    const candidates = [];
    try { candidates.push(globalThis.ContinuityPorter); } catch { /* ignore */ }
    try { candidates.push(window?.ContinuityPorter); } catch { /* ignore */ }
    try { candidates.push(globalThis?.parent?.ContinuityPorter); } catch { /* 跨域 */ }
    try { candidates.push(resolveHost().win?.ContinuityPorter); } catch { /* ignore */ }

    for (const c of candidates) {
        if (c && typeof c === 'object') return c;
    }
    return null;
}

/** 调业务方法的安全包装 */
function call(name, ...args) {
    const cp = api();
    if (!cp) {
        warnOnce('api-missing', `ContinuityPorter 不可用，跳过 ${name}()`);
        return undefined;
    }
    const fn = cp[name];
    if (typeof fn !== 'function') {
        warnOnce(`fn-${name}`, `ContinuityPorter.${name} 不存在，已跳过`);
        return undefined;
    }
    try {
        return fn.apply(cp, args);
    } catch (e) {
        console.warn(`[${MODULE}] ${name}() 抛错`, e);
        safeLog(`✗ ${name}() 出错：${e?.message ?? e}`, 'err');
        return undefined;
    }
}

const warned = new Set();
function warnOnce(key, msg) {
    if (warned.has(key)) return;
    warned.add(key);
    console.warn(`[${MODULE}] ${msg}`);
    safeLog(msg, 'warn');
}

/* ── localStorage 小工具 ──────────────────────────────── */

function lsGet(key, fallback = null) {
    try {
        const raw = globalThis.localStorage?.getItem(key);
        return raw === null || raw === undefined ? fallback : JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function lsSet(key, value) {
    try {
        globalThis.localStorage?.setItem(key, JSON.stringify(value));
    } catch {
        /* 忽略 */
    }
}

/* ── 格式化 ───────────────────────────────────────────── */

function fmtTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const h = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        return `${y}/${m}/${day} ${h}:${min}`;
    } catch {
        return d.toISOString();
    }
}

function entryCount(pack) {
    const bodies = pack?.bodies ?? {};
    return Object.values(bodies).filter(Boolean).length;
}

function currentPack() {
    const cp = api();
    if (!cp) return null;
    const lib = cp.settings?.profLibrary ?? {};
    if (!selectedProfile) return null;
    return lib[selectedProfile] ?? null;
}

function sections() {
    const cp = api();
    const list = cp?.PROFILE_SECTIONS;
    if (Array.isArray(list) && list.length) {
        const order = Array.isArray(cp?.PROFILE_ORDER) ? cp.PROFILE_ORDER : null;
        if (order?.length) {
            const byId = new Map(list.map((s) => [s.id, s]));
            const ordered = order.map((id) => byId.get(id)).filter(Boolean);
            for (const s of list) if (!ordered.includes(s)) ordered.push(s);
            return ordered;
        }
        return list;
    }
    warnOnce('sections', 'ContinuityPorter.PROFILE_SECTIONS 不存在，使用内置兜底分区表');
    return [
        { id: 'identity', label: '身份锚点', hint: '姓名、称呼、年龄/表象、身份、所属' },
        { id: 'appearance', label: '外貌体征', hint: '固定特征：发色瞳色、伤疤、穿着风格、体味' },
        { id: 'voice', label: '语言指纹', hint: '口癖、句式长度、用词偏好、称呼方式、禁忌词' },
        { id: 'personality', label: '性格与行为模式', hint: '核心驱动力、面对压力/亲密/威胁时的反应' },
        { id: 'relations', label: '关系网', hint: '对 {{user}} 及其他人的称谓、态度、未了结的承诺' },
        { id: 'state', label: '截止状态', hint: '故事停在哪里：所在地、当前处境、身上物品、当前意图' },
        { id: 'events', label: '关键事件年表', hint: '按时间顺序的可回忆事件，带因果，切勿流水账' },
        { id: 'assets', label: '专属设定', hint: '老卡私有的世界规则、组织、道具、地名设定' },
        { id: 'openings', label: '可复用钩子', hint: '还没兑现的关系伏笔，供新卡开篇借力' },
    ];
}

/* ==========================================================================
   1. 进度 / 日志 包装层
   ========================================================================== */

function safeLog(text, cls = '') {
    appendLogLine(text, cls);
}

function logCls(cls) {
    if (cls === 'warn') return 'cpf-log-warn';
    if (cls === 'err') return 'cpf-log-err';
    if (cls === 'ok') return 'cpf-log-ok';
    if (cls === 'info') return 'cpf-log-info';
    return '';
}

function appendLogLine(text, cls = '') {
    const box = els.log;
    if (!box) return;

    const timeStr = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    const line = h('div', { class: `cpf-log-line ${logCls(cls)}` }, [
        h('span', { class: 'cpf-log-time', text: timeStr }),
        h('span', { class: 'cpf-log-msg', text: String(text ?? '') }),
    ]);

    box.append(line);
    while (box.childElementCount > LOG_MAX_LINES) {
        box.firstElementChild?.remove();
    }
    box.scrollTop = box.scrollHeight;
}

function installLogHooks() {
    const cp = api();
    if (!cp) return;
    if (!originals) originals = {};

    if (typeof cp.logLine === 'function' && !cp.logLine.__cpfWrapped) {
        originals.logLine = cp.logLine;
        const wrapped = function (text, cls) {
            try {
                originals.logLine.call(cp, text, cls);
            } catch (e) {
                console.warn(`[${MODULE}] logLine 原函数抛错`, e);
            }
            appendLogLine(text, cls ?? '');
        };
        wrapped.__cpfWrapped = true;
        cp.logLine = wrapped;
    } else if (typeof cp.logLine !== 'function') {
        cp.logLine = (text, cls) => appendLogLine(text, cls ?? '');
        cp.logLine.__cpfWrapped = true;
    }

    if (typeof cp.clearLog === 'function' && !cp.clearLog.__cpfWrapped) {
        originals.clearLog = cp.clearLog;
        const wrapped = function (...args) {
            try {
                originals.clearLog.apply(cp, args);
            } catch (e) {
                console.warn(`[${MODULE}] clearLog 原函数抛错`, e);
            }
            clearLogBox();
        };
        wrapped.__cpfWrapped = true;
        cp.clearLog = wrapped;
    } else if (typeof cp.clearLog !== 'function') {
        cp.clearLog = () => clearLogBox();
        cp.clearLog.__cpfWrapped = true;
    }

    if (typeof cp.setProgress === 'function' && !cp.setProgress.__cpfWrapped) {
        originals.setProgress = cp.setProgress;
        const wrapped = function (percent, text = null) {
            try {
                originals.setProgress.call(cp, percent, text);
            } catch (e) {
                console.warn(`[${MODULE}] setProgress 原函数抛错`, e);
            }
            paintProgress(percent, text);
        };
        wrapped.__cpfWrapped = true;
        cp.setProgress = wrapped;
    } else if (typeof cp.setProgress !== 'function') {
        cp.setProgress = (percent, text = null) => paintProgress(percent, text);
        cp.setProgress.__cpfWrapped = true;
    }
}

function clearLogBox() {
    if (!els.log) return;
    els.log.textContent = '';
}

function paintProgress(percent, text = null) {
    const fill = els.progressFill;
    const wrap = els.progress;
    const label = els.progressText;
    if (!fill || !wrap) return;

    if (percent === null || percent === undefined) {
        wrap.classList.remove('cpf-progress-active', 'cpf-running');
        fill.style.width = '0%';
        fill.className = 'cpf-progress-fill';
    } else {
        const p = Math.max(0, Math.min(100, Number(percent) || 0));
        wrap.classList.add('cpf-progress-active');
        if (p > 0 && p < 100) wrap.classList.add('cpf-running');
        else wrap.classList.remove('cpf-running');

        fill.style.width = `${p}%`;
        fill.className = `cpf-progress-fill${p >= 100 ? ' cpf-progress-done' : ''}`;
    }
    if (label) label.textContent = text ?? '';
}

/* ==========================================================================
   2. 主题与选项卡切换
   ========================================================================== */

function applyTheme(themeId) {
    const target = THEMES.some(t => t.id === themeId) ? themeId : 'obsidian';
    currentTheme = target;
    lsSet(LS_THEME, target);

    // 面板已经从 #cpf-scope 搬进 <dialog>，所以主题必须逐个节点打上 data-theme，
    // 否则切换主题只改了 scope，屏幕上完全看不出变化（表现为“主题卡住”）。
    for (const node of [els.scope, els.panel, els.dialog, els.overlay, els.ball]) {
        if (node?.setAttribute) node.setAttribute('data-theme', target);
    }
    const root = globalThis.document?.getElementById?.('cpf-scope');
    if (root) root.setAttribute('data-theme', target);

    const curObj = THEMES.find(t => t.id === target) || THEMES[0];
    if (els.themeBtnIcon) els.themeBtnIcon.textContent = curObj.icon;
    if (els.themeBtnText) els.themeBtnText.textContent = curObj.name;

    if (els.themeMenu) {
        for (const item of els.themeMenu.querySelectorAll('.cpf-theme-opt')) {
            item.classList.toggle('cpf-active', item.getAttribute('data-theme') === target);
        }
    }
    console.info('[CPF] 主题切换为', target);
}

function toggleThemeMenu(show) {
    if (!els.themeMenu) return;
    const isShow = typeof show === 'boolean' ? show : !els.themeMenu.classList.contains('cpf-show');
    els.themeMenu.classList.toggle('cpf-show', isShow);
    els.themeBtn?.setAttribute('aria-expanded', isShow ? 'true' : 'false');
}

function setTab(tabId) {
    const valid = TABS.some(t => t.id === tabId) ? tabId : 'source';
    currentTab = valid;
    lsSet(LS_TAB, valid);

    if (els.body) {
        els.body.className = `cpf-body cpf-tab-${valid}`;
    }

    if (els.nav) {
        for (const btn of els.nav.querySelectorAll('.cpf-nav-btn')) {
            btn.classList.toggle('cpf-active', btn.dataset.tab === valid);
        }
    }
}

/* ==========================================================================
   3. 双向同步：悬浮控件 ↔ 原生 port_* 控件
   ========================================================================== */

/**
 * 把原生 <select> 的选项镜像到悬浮层对应的 <select>。
 * 之前悬浮层下拉一直是空的（只同步了 value，从没同步 option），
 * 表现就是「点开源角色卡什么都没有」。
 */
function mirrorSelectOptions(nativeId, cpfId) {
    const nat = $(nativeId);
    const cpf = $(cpfId);
    if (!nat || !cpf) return;

    const natOpts = Array.from(nat.options || []);
    const sig = natOpts.map(o => `${o.value}\u0001${o.textContent}`).join('\u0002');
    if (cpf.__cpfOptionSig === sig) return;

    const prev = cpf.value;
    cpf.__cpfOptionSig = sig;
    cpf.textContent = '';
    if (!natOpts.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '（暂无角色，请点 ⟳ 刷新）';
        cpf.append(opt);
        cpf.value = '';
        return;
    }
    for (const o of natOpts) {
        const opt = document.createElement('option');
        opt.value = o.value;
        opt.textContent = o.textContent;
        if (o.selected) opt.selected = true;
        cpf.append(opt);
    }
    cpf.value = prev || nat.value || '';
}

/** 刷新「当前旧角色卡（读取源）」与楼层范围提示条 */
function updateOldCardBanner() {
    const cp = api();
    const banner = els.oldCardBanner || $('cpf-old-card-banner');
    const floorHint = els.floorHint || $('cpf-floor-hint');
    const targetHint = els.writeTargetHint || $('cpf-write-target-hint');

    let info = null;
    try {
        info = typeof cp?.getCurrentChatInfo === 'function' ? cp.getCurrentChatInfo() : null;
    } catch { /* ignore */ }

    if (banner) {
        if (info?.ch) {
            const wb = info.worldbook ? ` · 书《${info.worldbook}》` : '';
            banner.textContent = `📖 当前旧卡（读取源）：${info.charName} · 共 ${info.totalFloors} 楼 (0~${info.maxFloor})${wb}`;
            banner.className = 'cpf-old-banner cpf-old-banner-ok';
        } else {
            banner.textContent = '⚠ 当前未打开旧角色卡（请先在酒馆界面打开要读取的旧角色卡）';
            banner.className = 'cpf-old-banner cpf-old-banner-warn';
        }
    }

    if (floorHint) {
        floorHint.textContent = info?.totalFloors
            ? `当前对话共 ${info.totalFloors} 楼（0=开场白，最新为第 ${info.maxFloor} 楼；结束楼层填 0 表示到最新）`
            : '输入楼层区间（0=含开场白，结束楼层留空或填 0 表示直到最新一楼）';
    }

    if (targetHint) {
        const sel = els.targetChar || $('cpf-target-char');
        const label = sel?.selectedOptions?.[0]?.textContent || '';
        const chosen = sel?.value && label && !label.startsWith('—') && !label.startsWith('（');
        targetHint.textContent = chosen
            ? `🎯 将写入并绑定到目标新卡：${label}`
            : 'ℹ 未在 ① 中选择目标新卡时，默认写入当前打开的角色卡';
    }
}

/** 主动用核心 listCharacters() 填充「目标新角色卡」下拉（不再受原生 DOM 或异步加载时机卡死） */
async function populateTargetCharSelect({ forceApi = false } = {}) {
    const cp = api();
    const sel = els.targetChar || $('cpf-target-char');
    if (!cp || !sel) return 0;

    let chars = [];
    try {
        if (typeof cp.listCharacters === 'function') {
            chars = await cp.listCharacters({ forceApi });
        }
    } catch (e) {
        console.warn('[CPF] listCharacters 失败', e);
    }

    if (!Array.isArray(chars) || !chars.length) {
        try {
            const stCtx = resolveHost().win?.SillyTavern?.getContext?.() || globalThis.SillyTavern?.getContext?.();
            const raw = stCtx?.characters ?? globalThis.characters ?? [];
            chars = (Array.isArray(raw) ? raw : Object.values(raw ?? {})).filter(x => x && x.name);
        } catch { /* ignore */ }
    }

    const prev = sel.value || cp.settings?.targetCharIndex || '';
    let curId = null;
    try {
        curId = cp.getCurrentChatInfo?.()?.charId ?? null;
    } catch { /* ignore */ }

    const sig = chars.map((ch, i) => `${i}:${ch.name}`).join('|') + `@${curId}`;
    if (sel.__cpfOptionSig === sig && sel.options?.length > 1) {
        if (prev && Array.from(sel.options).some(o => o.value === prev)) sel.value = prev;
        return chars.length;
    }

    sel.__cpfOptionSig = sig;
    sel.textContent = '';

    if (!chars.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '（暂未读取到角色卡，请点 ⟳ 刷新）';
        sel.append(opt);
        sel.value = '';
        return 0;
    }

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '— 请选择要搬运过去的目标新角色卡 —';
    sel.append(placeholder);

    chars.forEach((ch, i) => {
        if (!ch?.name) return;
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = (String(i) === String(curId)) ? `${ch.name}（当前旧卡）` : ch.name;
        sel.append(opt);
    });

    if (prev && Array.from(sel.options).some(o => o.value === prev)) {
        sel.value = prev;
    }

    // 同步写回原生 #port_target_char，确保双边一致
    const nat = $('port_target_char');
    if (nat && nat !== sel) {
        nat.textContent = '';
        for (const o of Array.from(sel.options)) {
            const copy = document.createElement('option');
            copy.value = o.value;
            copy.textContent = o.textContent;
            nat.append(copy);
        }
        nat.value = sel.value;
    }

    updateOldCardBanner();
    return chars.length;
}

/** 悬浮层下拉若为空，直接用核心数据兜底填充 */
function fillSelectFallback() {
    const cp = api();
    if (!cp) return;

    const src = $('cpf-target-char');
    if (src && (!src.options?.length || src.options.length <= 1)) {
        populateTargetCharSelect({ forceApi: false });
    }

    const book = $('cpf-target-book');
    if (book && !book.options?.length && typeof cp.listWorlds === 'function') {
        cp.listWorlds().then((names) => {
            if (!Array.isArray(names) || !names.length || book.options?.length) return;
            book.textContent = '';
            for (const n of names) {
                const opt = document.createElement('option');
                opt.value = n;
                opt.textContent = n;
                book.append(opt);
            }
            book.__cpfOptionSig = 'fallback';
        }).catch(() => {});
    }
}

function syncFromNative() {
    if (!mounted) return;
    fillSelectFallback();
    mirrorSelectOptions('port_target_char', 'cpf-target-char');
    mirrorSelectOptions('port_target_book', 'cpf-target-book');
    mirrorSelectOptions('port_profile_select', 'cpf-profile-pick');

    const cp = api();
    const s = cp?.settings || {};

    for (const m of FIELD_MAP) {
        const nat = $(m.native);
        const mine = $(m.cpf);
        if (!mine) continue;
        if (nat) {
            if (m.kind === 'checked') mine.checked = !!nat.checked;
            else mine.value = nat.value;
        }
    }

    // 若原生 DOM 未挂载，直接用 cp.settings 兜底填值
    if (els.moveChar && !els.moveChar.value && s.moveCharName) els.moveChar.value = s.moveCharName;
    if (els.floorStart && els.floorStart.value === '') els.floorStart.value = String(s.floorStart ?? 0);
    if (els.floorEnd && els.floorEnd.value === '') els.floorEnd.value = String(s.floorEnd ?? 0);
    if (els.chunk && !els.chunk.value) els.chunk.value = String(s.chunkSize ?? 60);
    if (els.recallLimit && !els.recallLimit.value) els.recallLimit.value = String(s.recallLimit ?? 18);
    if (els.logicalRecall && !$('port_logical_recall')) els.logicalRecall.checked = s.logicalRecall !== false;
    if (els.followPreset && !$('port_follow_preset')) els.followPreset.checked = s.followPreset !== false;
    updateTwintailBadge();

    updateOldCardBanner();
    applyModeVisibility();
    applyApiChannelVisibility();
    applyWorldFieldVisibility();
    applyAdaptWorldVisibility();
    updateFloatingDbBadge();

    const activeRadio = document.querySelector('input[name="port_adapt_mode_radio"]:checked');
    if (activeRadio) {
        setAdaptMode(activeRadio.value);
    }

    const lib = cp?.settings?.profLibrary ?? {};

    let sel = selectedProfile;
    if (!sel || !lib[sel]) {
        sel = $('port_profile_select')?.value || Object.keys(lib)[0] || '';
    }
    setSelected(sel, { silentNative: true, silentRender: true });

    renderProfileList();
    renderPreview();
}

function syncToNative() {
    if (!mounted || applyingNative) return;
    const cp = api();
    if (!cp) {
        warnOnce('api-missing-to', 'ContinuityPorter 不可用，无法写回原生控件');
        return;
    }
    applyingNative = true;
    try {
        for (const m of FIELD_MAP) {
            const nat = $(m.native);
            const mine = $(m.cpf);
            if (!nat || !mine) continue;
            if (m.kind === 'checked') nat.checked = !!mine.checked;
            else if (nat.value !== mine.value) nat.value = mine.value;
        }
        // 直接写回 cp.settings，防止原生抽屉未渲染时悬浮层修改丢失
        const s = cp.settings;
        if (s) {
            if (els.moveChar) s.moveCharName = String(els.moveChar.value || '').trim();
            if (els.targetChar) s.targetCharIndex = String(els.targetChar.value || '').trim();
            if (els.floorStart) s.floorStart = Math.max(0, Number(els.floorStart.value) || 0);
            if (els.floorEnd) s.floorEnd = Math.max(0, Number(els.floorEnd.value) || 0);
            if (els.chunk) s.chunkSize = Number(els.chunk.value) || 60;
            if (els.logicalRecall) s.logicalRecall = !!els.logicalRecall.checked;
            if (els.recallLimit) s.recallLimit = Number(els.recallLimit.value) || 18;
            if (els.extractChat) s.extractChat = !!els.extractChat.checked;
            if (els.extractWorld) s.extractWorldbook = !!els.extractWorld.checked;
            if (els.customWorldbook) s.customWorldbook = String(els.customWorldbook.value || '').trim();
            if (els.extractDb) s.extractDatabase = !!els.extractDb.checked;
            if (els.adaptWorld) s.adaptToWorld = !!els.adaptWorld.checked;
            if (els.customIdentity) s.customIdentityPrompt = String(els.customIdentity.value || '').trim();
            if (els.apiChannel) s.apiChannel = String(els.apiChannel.value || 'tavern');
            if (els.followPreset) s.followPreset = !!els.followPreset.checked;
            if (els.customApiUrl) s.customApiUrl = String(els.customApiUrl.value || '').trim();
            if (els.customApiKey) s.customApiKey = String(els.customApiKey.value || '').trim();
            if (els.customApiModel) s.customApiModel = String(els.customApiModel.value || '').trim();
            if (els.writeMode) s.writeMode = String(els.writeMode.value || 'newBook');
            if (els.bookName) s.bookNameTemplate = String(els.bookName.value || 'Port · {charName}');
            if (els.asConstant) s.asConstant = !!els.asConstant.checked;
            if (els.split) s.splitContent = !!els.split.checked;
        }
    } finally {
        applyingNative = false;
    }
    updateOldCardBanner();
    if (typeof cp.readUI === 'function') call('readUI');
    if (typeof cp.saveSettings === 'function') call('saveSettings');
}

function applyModeVisibility() {
    const mode = els.writeMode?.value || 'newBook';
    const shown = MODE_FIELD[mode] ?? 'none';
    toggleField(els.bookNameField, shown === 'book-name');
    toggleField(els.targetBookField, shown === 'target-book');
}

function applyApiChannelVisibility() {
    const chan = els.apiChannel?.value || 'tavern';
    if (els.customApiBox) {
        els.customApiBox.style.display = chan === 'custom' ? '' : 'none';
    }
}

function applyWorldFieldVisibility() {
    const isChecked = !!els.extractWorld?.checked;
    if (els.customWorldField) {
        els.customWorldField.style.display = isChecked ? '' : 'none';
    }
}

let adaptMode = 'transmigrate';

function setAdaptMode(mode) {
    adaptMode = mode || 'transmigrate';
    const pillT = $('cpf-mode-transmigrate');
    const pillC = $('cpf-mode-custom');
    const pillR = $('cpf-mode-random');
    if (pillT) pillT.classList.toggle('cpf-active', adaptMode === 'transmigrate');
    if (pillC) pillC.classList.toggle('cpf-active', adaptMode === 'custom');
    if (pillR) pillR.classList.toggle('cpf-active', adaptMode === 'random');

    const customBox = $('cpf-custom-ident-box');
    const randomBox = $('cpf-random-ident-box');
    if (customBox) customBox.style.display = adaptMode === 'custom' ? '' : 'none';
    if (randomBox) randomBox.style.display = adaptMode === 'random' ? '' : 'none';

    // 同步到原生 radio
    const rad = document.querySelector(`input[name="port_adapt_mode_radio"][value="${adaptMode}"]`);
    if (rad && !rad.checked) {
        rad.checked = true;
        rad.dispatchEvent(new Event('change'));
    }
}

function onRollGachaClick() {
    const cp = api();
    const btn = $('cpf-gacha-btn');
    const resBox = $('cpf-gacha-result');
    const resText = $('cpf-gacha-text');

    if (btn) btn.classList.add('cpf-dice-anim');
    if (resBox) resBox.classList.add('cpf-gacha-spin');

    globalThis.setTimeout(() => {
        if (btn) btn.classList.remove('cpf-dice-anim');
        if (resBox) resBox.classList.remove('cpf-gacha-spin');

        let text = '';
        if (typeof cp?.rollRandomIdentity === 'function') {
            const res = cp.rollRandomIdentity();
            text = res.text;
        } else {
            text = '【异界流浪剑客】游荡在各大酒馆的赏金游侠，暗中搜寻{{user}}的前世信物。';
        }
        if (resText) resText.textContent = text;
        setAdaptMode('random');
        call('toast', '🎲 摇中新世界身份！', 'info');
        safeLog(`🎲 抽中新世界身份：${text}`, 'ok');
    }, 320);
}

function applyAdaptWorldVisibility() {
    const isChecked = !!els.adaptWorld?.checked;
    const sub = $('cpf-adapt-sub');
    if (sub) sub.style.display = isChecked ? '' : 'none';
}

function updateFloatingDbBadge() {
    const badge = els.dbBadge || $('cpf-db-badge');
    if (!badge) return;
    const cp = api();
    const st = typeof cp?.checkDatabaseStatus === 'function' ? cp.checkDatabaseStatus() : { available: false, statusText: '未激活' };
    if (st.available) {
        badge.textContent = `🟢 ${st.statusText}`;
        badge.className = 'cpf-badge-status cpf-badge-ok';
    } else {
        badge.textContent = `⚪ ${st.statusText}`;
        badge.className = 'cpf-badge-status cpf-badge-muted';
    }
}

function updateTwintailBadge() {
    const badge = els.twintailBadge || $('cpf-twintail-badge');
    if (!badge) return;
    const cp = api();
    const st = typeof cp?.checkTwintailStatus === 'function' ? cp.checkTwintailStatus() : { available: false, statusText: '未检测到双马尾' };
    if (st.available) {
        badge.textContent = `🎀 ${st.statusText}`;
        badge.className = 'cpf-badge-status cpf-badge-ok';
    } else {
        badge.textContent = `🎭 预设直连`;
        badge.className = 'cpf-badge-status cpf-badge-muted';
    }
}

function toggleField(node, show) {
    if (!node) return;
    node.classList.toggle('cpf-hidden', !show);
    node.style.display = show ? '' : 'none';
    const natId = node.getAttribute?.('data-native-field') || node.dataset?.nativeField;
    if (natId) {
        const nat = $(natId);
        if (nat) nat.style.display = show ? '' : 'none';
    }
}

/* ==========================================================================
   4. 档案库列表
   ========================================================================== */

function renderProfileList() {
    const box = els.profileList;
    const cp = api();
    if (!box) return;

    const lib = cp?.settings?.profLibrary ?? {};
    const names = Object.keys(lib);

    box.textContent = '';

    if (!names.length) {
        box.append(h('div', { class: 'cpf-empty' }, [
            h('div', { class: 'cpf-empty-icon', text: '◍' }),
            h('div', { class: 'cpf-empty-title', text: '暂无角色连续性档案' }),
            h('div', { class: 'cpf-empty-text', text: '请在 ①【立传】面板中选择源角色并提取' }),
        ]));
    } else {
        for (const name of names) {
            const pack = lib[name] ?? {};
            const isSel = name === selectedProfile;
            const count = entryCount(pack);

            const item = h('div', {
                class: `cpf-profile-row${isSel ? ' cpf-selected cpf-active' : ''}`,
                'data-profile': name,
                role: 'button',
                tabindex: '0',
                onclick: () => setSelected(name),
                onkeydown: (ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault();
                        setSelected(name);
                    }
                },
            }, [
                h('div', { class: 'cpf-profile-main' }, [
                    h('span', { class: 'cpf-profile-name', text: name }),
                    h('span', { class: 'cpf-chip cpf-chip-accent', text: `${count} 条目` }),
                ]),
                h('div', { class: 'cpf-profile-meta' }, [
                    h('span', { class: 'cpf-profile-time', text: fmtTime(pack.builtAt) }),
                ]),
                h('div', { class: 'cpf-profile-ops' }, [
                    h('button', {
                        class: 'cpf-btn-mini',
                        type: 'button',
                        title: '查看与编辑预览',
                        text: '👁',
                        onclick: (ev) => {
                            ev.stopPropagation();
                            setSelected(name);
                            setTab('out');
                        },
                    }),
                ]),
            ]);
            box.append(item);
        }
    }

    updateCounters(names.length);
}

function updateCounters(count) {
    const n = Number.isFinite(count) ? count : Object.keys(api()?.settings?.profLibrary ?? {}).length;
    if (els.badge) els.badge.textContent = `${n} 档`;
    if (els.ballBadge) {
        els.ballBadge.textContent = String(n);
        els.ballBadge.classList.toggle('cpf-show', n > 0);
    }
    if (els.profileCount) els.profileCount.textContent = `已收录 ${n} 份档案`;
    const has = n > 0;
    for (const b of [els.export, els.deleteProfile, els.previewToggle]) {
        if (b) b.disabled = !has;
    }
}

function setSelected(name, opts = {}) {
    selectedProfile = name || '';
    lsSet(LS_SELECTED, selectedProfile);

    if (els.profileList) {
        for (const item of els.profileList.querySelectorAll('.cpf-profile-row')) {
            const matches = item.dataset.profile === selectedProfile;
            item.classList.toggle('cpf-selected', matches);
            item.classList.toggle('cpf-active', matches);
        }
    }

    if (!opts.silentNative) {
        const nat = $('port_profile_select');
        if (nat && nat.value !== selectedProfile) {
            applyingNative = true;
            try {
                nat.value = selectedProfile;
            } finally {
                applyingNative = false;
            }
        }
        if (typeof api()?.renderPreview === 'function') call('renderPreview');
    }

    updateCounters();
    if (!opts.silentRender) renderPreview();
}

/* ==========================================================================
   5. 预览（优雅卡片式可编辑 textarea）
   ========================================================================== */

function renderPreview() {
    const box = els.preview;
    if (!box) return;
    box.textContent = '';

    const pack = currentPack();
    if (!pack) {
        box.append(h('div', { class: 'cpf-empty' }, [
            h('div', { class: 'cpf-empty-icon', text: '◌' }),
            h('div', { class: 'cpf-empty-title', text: '尚未选中任何档案' }),
            h('div', { class: 'cpf-empty-text', text: '在 ②【档案库】中点击卡片即可加载预览' }),
        ]));
        return;
    }

    const bodies = pack.bodies ?? {};
    const meta = pack.profile?.meta ?? {};

    box.append(h('div', { class: 'cpf-preview-head' }, [
        h('div', { class: 'cpf-preview-title' }, [
            h('strong', { class: 'cpf-preview-name', text: selectedProfile }),
            h('span', { class: 'cpf-chip cpf-chip-ok', text: '已装载' }),
        ]),
        h('div', {
            class: 'cpf-preview-sub',
            text: `生成时间：${fmtTime(pack.builtAt ?? meta.builtAt)} · 扫描消息：${meta.messageCount ?? '?'} 条 · 提取事实：${meta.factCount ?? '?'} 处`,
        }),
    ]));

    const secWrap = h('div', { class: 'cpf-preview-secs' });

    for (const s of sections()) {
        const body = String(bodies[s.id] ?? '');
        const keys = pack.keywords?.[s.id] ?? [];

        const countBadge = h('span', { class: 'cpf-section-count', text: `${body.length} 字` });

        const block = h('div', { class: 'cpf-preview-sec', 'data-sec-id': s.id }, [
            h('div', { class: 'cpf-section-head' }, [
                h('div', { class: 'cpf-section-left' }, [
                    h('span', { class: 'cpf-section-tag', text: s.id.toUpperCase() }),
                    h('span', { class: 'cpf-section-label', text: s.label }),
                ]),
                h('div', { class: 'cpf-section-right' }, [
                    h('span', {
                        class: 'cpf-section-keys',
                        title: '激活关键词',
                        text: keys.length ? keys.slice(0, 4).join(' / ') : '常驻注入',
                    }),
                    countBadge,
                ]),
            ]),
        ]);

        const ta = h('textarea', {
            class: 'cpf-preview-body',
            'data-cpf-section': s.id,
            rows: '3',
            spellcheck: 'false',
            placeholder: s.hint || '（此节暂无内容）',
        });
        ta.value = body;
        block.append(ta);

        ta.addEventListener('input', () => {
            countBadge.textContent = `${ta.value.length} 字`;
            block.classList.add('cpf-dirty');
        });

        secWrap.append(block);
    }

    box.append(secWrap);

    box.append(h('div', { class: 'cpf-actions cpf-preview-foot-actions' }, [
        h('button', {
            class: 'cpf-btn cpf-btn-primary',
            id: 'cpf-preview-save',
            type: 'button',
            text: '💾 保存编辑内容',
            onclick: savePreviewFromFloating,
        }),
        h('button', {
            class: 'cpf-btn cpf-btn-ghost',
            id: 'cpf-preview-reset',
            type: 'button',
            text: '↺ 还原',
            onclick: () => renderPreview(),
        }),
    ]));
}

function savePreviewFromFloating() {
    const cp = api();
    const pack = currentPack();
    const box = els.preview;
    if (!pack || !box) {
        call('toast', '没有选中档案', 'warning');
        return;
    }
    if (!pack.bodies) pack.bodies = {};
    const bodies = pack.bodies;
    let changed = 0;
    for (const ta of box.querySelectorAll('textarea[data-cpf-section]')) {
        const id = ta.getAttribute('data-cpf-section');
        if (!id) continue;
        bodies[id] = ta.value.trim();
        changed += 1;
        ta.closest('.cpf-preview-sec')?.classList.remove('cpf-dirty');
    }
    if (typeof cp.saveSettings === 'function') call('saveSettings');

    renderProfileList();
    call('toast', `已保存 ${changed} 节修改`, 'success');
    safeLog(`✓ 档案修改已落盘（${selectedProfile}，${changed} 节）`, 'ok');
}

/* ==========================================================================
   6. DOM 构建
   ========================================================================== */

function buildBall() {
    const ball = h('div', {
        id: 'cpf-ball',
        class: 'cpf-ball',
        role: 'button',
        tabindex: '0',
        title: 'Continuity Porter 延续归档悬浮台 (Ctrl/Cmd+Shift+P)',
        'aria-label': 'Continuity Porter',
    });

    // 用 DOM API 逐个构建（不用 innerHTML），避免部分 WebView 对 SVG 片段解析异常
    ball.append(h('div', { class: 'cpf-ball-rings' }));

    try {
        const svgNS = 'http://www.w3.org/2000/svg';
        const doc = document;
        const svg = doc.createElementNS(svgNS, 'svg');
        svg.setAttribute('class', 'cpf-ball-icon');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('aria-hidden', 'true');

        const mk = (tag, attrs) => {
            const el = doc.createElementNS(svgNS, tag);
            for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
            return el;
        };

        svg.append(mk('path', {
            d: 'M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83',
            stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', opacity: '0.4',
        }));
        svg.append(mk('circle', { cx: '12', cy: '12', r: '5', stroke: 'currentColor', 'stroke-width': '2' }));
        svg.append(mk('path', {
            d: 'M12 9.5a2.5 2.5 0 1 0 2.5 2.5',
            stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round',
        }));

        ball.append(svg);
    } catch (e) {
        console.warn('[CPF] 悬浮球 SVG 图标构建失败（已忽略）', e);
    }

    const badge = h('span', { id: 'cpf-ball-badge', class: 'cpf-ball-badge', text: '0' });
    ball.append(badge);

    ball.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            togglePanel();
        }
    });

    els.ballBadge = badge;
    return ball;
}

function buildPanel() {
    const themeBtnIcon = h('span', { class: 'cpf-theme-icon', text: '🎨' });
    const themeBtnText = h('span', { class: 'cpf-theme-label', text: '主题' });
    const themeBtn = h('button', {
        id: 'cpf-theme-btn',
        class: 'cpf-hbtn cpf-hbtn-theme',
        type: 'button',
        title: '切换视觉主题风格',
        'aria-label': '切换主题',
        onclick: (ev) => {
            ev.stopPropagation();
            toggleThemeMenu();
        },
    }, [themeBtnIcon, themeBtnText]);

    const themeMenu = h('div', { id: 'cpf-theme-menu', class: 'cpf-theme-menu' },
        THEMES.map(t => h('div', {
            class: `cpf-theme-opt${t.id === currentTheme ? ' cpf-active' : ''}`,
            'data-theme': t.id,
            onclick: (ev) => {
                ev.stopPropagation();
                applyTheme(t.id);
                toggleThemeMenu(false);
                safeLog(`已应用【${t.name}】主题`, 'info');
            },
        }, [
            h('span', { class: 'cpf-theme-opt-icon', text: t.icon }),
            h('div', { class: 'cpf-theme-opt-info' }, [
                h('div', { class: 'cpf-theme-opt-name', text: t.name }),
                h('div', { class: 'cpf-theme-opt-desc', text: t.desc }),
            ]),
        ]))
    );

    const header = h('div', { id: 'cpf-header', class: 'cpf-header' }, [
        h('div', { class: 'cpf-header-left' }, [
            h('span', { class: 'cpf-status-dot' }),
            h('span', { id: 'cpf-title', class: 'cpf-title', text: 'CONTINUITY PORTER' }),
            h('span', { id: 'cpf-badge', class: 'cpf-badge', text: '0 档' }),
        ]),
        h('div', { class: 'cpf-header-right' }, [
            themeBtn,
            h('button', {
                id: 'cpf-minimize',
                class: 'cpf-hbtn cpf-minimize',
                type: 'button',
                title: '收起为迷你胶囊',
                'aria-label': '最小化',
                onclick: (ev) => {
                    ev.stopPropagation();
                    setMinimized(true);
                },
            }, [h('span', { class: 'cpf-ico', text: '—' })]),
            h('button', {
                id: 'cpf-close',
                class: 'cpf-hbtn cpf-close',
                type: 'button',
                title: '关闭悬浮窗',
                'aria-label': '关闭',
                onclick: (ev) => {
                    ev.stopPropagation();
                    closePanel();
                },
            }, [h('span', { class: 'cpf-ico', text: '✕' })]),
        ]),
        themeMenu,
    ]);

    header.addEventListener('click', (ev) => {
        if (ev.target.closest('button') || ev.target.closest('.cpf-theme-menu')) return;
        if (els.panel?.classList.contains('cpf-minimized')) setMinimized(false);
    });

    const nav = h('div', { id: 'cpf-nav', class: 'cpf-nav' },
        TABS.map(t => h('button', {
            class: `cpf-nav-btn${t.id === currentTab ? ' cpf-active' : ''}`,
            type: 'button',
            'data-tab': t.id,
            title: t.title,
            onclick: () => setTab(t.id),
        }, [
            h('span', { class: 'cpf-nav-icon', text: t.icon }),
            h('span', { class: 'cpf-nav-label', text: t.label }),
        ]))
    );

    // ① 提炼与一键转移
    const dbBadge = h('span', { id: 'cpf-db-badge', class: 'cpf-badge-status', text: '检测中…' });

    const customWorldField = h('div', {
        id: 'cpf-custom-world-field',
        class: 'cpf-field',
        style: 'margin-left: 26px; margin-top: 4px; display: none;',
    }, [
        h('label', { class: 'cpf-label', for: 'cpf-custom-worldbook', text: '指定世界书（留空默认提取角色绑定书）' }),
        h('input', {
            id: 'cpf-custom-worldbook',
            class: 'cpf-input',
            type: 'text',
            placeholder: '留空自动提取角色绑定世界书',
        }),
    ]);

    const customApiBox = h('div', {
        id: 'cpf-custom-api-box',
        class: 'cpf-custom-api-box',
        style: 'display: none;',
    }, [
        h('div', { class: 'cpf-field' }, [
            h('label', { class: 'cpf-label', for: 'cpf-custom-api-url', text: '自定义 API URL' }),
            h('input', { id: 'cpf-custom-api-url', class: 'cpf-input', type: 'text', placeholder: 'https://api.openai.com/v1' }),
        ]),
        h('div', { class: 'cpf-field-grid' }, [
            h('div', { class: 'cpf-field' }, [
                h('label', { class: 'cpf-label', for: 'cpf-custom-api-key', text: 'API Key' }),
                h('input', { id: 'cpf-custom-api-key', class: 'cpf-input', type: 'password', placeholder: 'sk-...' }),
            ]),
            h('div', { class: 'cpf-field' }, [
                h('label', { class: 'cpf-label', for: 'cpf-custom-api-model', text: '模型 Model' }),
                h('input', { id: 'cpf-custom-api-model', class: 'cpf-input', type: 'text', placeholder: 'gpt-4o-mini / deepseek-chat' }),
            ]),
        ]),
    ]);

    const secSource = h('div', { class: 'cpf-section cpf-section-source' }, [
        h('div', { class: 'cpf-section-title', 'data-step': '1', text: '旧卡人物提取与一键搬运' }),

        // 当前旧角色卡自动读取状态条
        h('div', { id: 'cpf-old-card-banner', class: 'cpf-old-banner', text: '📖 正在检测当前打开的旧角色卡…' }),

        // 要搬运的具体人物名（支持单角色卡留空默认，或多角色/大世界卡指定某个 NPC/人物）
        h('div', { class: 'cpf-field' }, [
            h('label', { class: 'cpf-label', for: 'cpf-move-char', text: '要搬运的角色（人物名）' }),
            h('input', {
                id: 'cpf-move-char',
                class: 'cpf-input',
                type: 'text',
                placeholder: '留空默认搬运当前旧卡角色；大世界/多角色卡填人物名（如：林婉）',
            }),
        ]),

        // 目标新角色卡（要搬运过去的新卡，同时供「契合新世界观」参考）
        h('div', { class: 'cpf-field' }, [
            h('label', { class: 'cpf-label', for: 'cpf-target-char', text: '目标新角色卡（要转移过去的新卡）' }),
            h('div', { class: 'cpf-input-group' }, [
                h('select', { id: 'cpf-target-char', class: 'cpf-select' }),
                h('button', {
                    id: 'cpf-refresh-chars',
                    class: 'cpf-btn cpf-btn-ghost cpf-btn-square',
                    type: 'button',
                    title: '刷新旧卡楼层、角色卡与世界书列表',
                    text: '⟳',
                    onclick: onRefreshChars,
                }),
            ]),
        ]),

        // 模块自选卡片组
        h('div', { class: 'cpf-modules' }, [
            // 模块 1: 正文对话按楼层提取
            h('div', { class: 'cpf-module-card' }, [
                h('div', { class: 'cpf-module-head' }, [
                    h('label', { class: 'cpf-switch' }, [
                        h('input', { id: 'cpf-extract-chat', class: 'cpf-checkbox', type: 'checkbox', checked: true }),
                        h('span', { class: 'cpf-slider' }),
                        h('span', { class: 'cpf-switch-label cpf-bold', text: '💬 正文对话提取（按楼层）' }),
                    ]),
                ]),
                h('div', { class: 'cpf-field-grid' }, [
                    h('div', { class: 'cpf-field' }, [
                        h('label', { class: 'cpf-label', for: 'cpf-floor-start', text: '起始楼层 (0=开场)' }),
                        h('input', { id: 'cpf-floor-start', class: 'cpf-input cpf-input-num', type: 'number', min: '0', max: '99999', step: '1', placeholder: '0' }),
                    ]),
                    h('div', { class: 'cpf-field' }, [
                        h('label', { class: 'cpf-label', for: 'cpf-floor-end', text: '结束楼层 (0=最新)' }),
                        h('input', { id: 'cpf-floor-end', class: 'cpf-input cpf-input-num', type: 'number', min: '0', max: '99999', step: '1', placeholder: '0' }),
                    ]),
                ]),
                h('div', { id: 'cpf-floor-hint', class: 'cpf-mini-hint', text: '0 表示包含开场白；结束楼层留空或填 0 表示直到最新一楼' }),
                h('div', { class: 'cpf-field-grid', style: 'margin-top: 2px;' }, [
                    h('div', { class: 'cpf-field' }, [
                        h('label', { class: 'cpf-label', for: 'cpf-chunk', text: '分块楼层数' }),
                        h('input', { id: 'cpf-chunk', class: 'cpf-input cpf-input-num', type: 'number', min: '10', max: '200', step: '10' }),
                    ]),
                    h('div', { class: 'cpf-field' }, [
                        h('label', { class: 'cpf-label', for: 'cpf-recall-limit', text: '逻辑召回上限' }),
                        h('input', { id: 'cpf-recall-limit', class: 'cpf-input cpf-input-num', type: 'number', min: '6', max: '60', step: '2' }),
                    ]),
                ]),
            ]),

            // 模块 2: 旧卡世界书提取
            h('div', { class: 'cpf-module-card' }, [
                h('div', { class: 'cpf-module-head' }, [
                    h('label', { class: 'cpf-switch' }, [
                        h('input', { id: 'cpf-extract-world', class: 'cpf-checkbox', type: 'checkbox', checked: true }),
                        h('span', { class: 'cpf-slider' }),
                        h('span', { class: 'cpf-switch-label cpf-bold', text: '📚 旧卡世界书提取' }),
                    ]),
                ]),
                customWorldField,
            ]),

            // 模块 3: 数据库提取（奶数据库）+ LLM 逻辑召回
            h('div', { class: 'cpf-module-card' }, [
                h('div', { class: 'cpf-module-head' }, [
                    h('label', { class: 'cpf-switch' }, [
                        h('input', { id: 'cpf-extract-db', class: 'cpf-checkbox', type: 'checkbox', checked: true }),
                        h('span', { class: 'cpf-slider' }),
                        h('span', { class: 'cpf-switch-label cpf-bold', text: '🗄️ 数据库提取 (奶数据库)' }),
                    ]),
                    dbBadge,
                ]),
                h('div', { class: 'cpf-module-head', style: 'margin-top: 4px; padding-top: 6px; border-top: 1px dashed var(--cpf-line-soft);' }, [
                    h('label', { class: 'cpf-switch' }, [
                        h('input', { id: 'cpf-logical-recall', class: 'cpf-checkbox', type: 'checkbox', checked: true }),
                        h('span', { class: 'cpf-slider' }),
                        h('span', { class: 'cpf-switch-label cpf-bold', text: '🧠 LLM 逻辑召回 (仿奶数据库)' }),
                    ]),
                    h('span', { class: 'cpf-chip cpf-chip-accent', text: 'WB/DB/AM推理' }),
                ]),
                h('div', { class: 'cpf-mini-hint', text: '按搬运人物名，对世界书(WB)、数据库(DB)、总结大纲(AM)做链式推理召回，剔除无关设定' }),
            ]),

            // 模块 4: 新世界观身份契合调整（自动读取选定的「目标新角色卡」世界观）
            h('div', { class: 'cpf-module-card cpf-adapt-card' }, [
                h('div', { class: 'cpf-module-head' }, [
                    h('label', { class: 'cpf-switch' }, [
                        h('input', { id: 'cpf-adapt-world', class: 'cpf-checkbox', type: 'checkbox', checked: true }),
                        h('span', { class: 'cpf-slider' }),
                        h('span', { class: 'cpf-switch-label cpf-bold', text: '🌍 契合目标新卡世界观调整身份' }),
                    ]),
                    h('span', { class: 'cpf-chip cpf-chip-ok', text: '性格100%锁定' }),
                ]),
                h('div', { id: 'cpf-adapt-sub', class: 'cpf-adapt-sub' }, [
                    h('div', { class: 'cpf-mode-pills' }, [
                        h('button', {
                            id: 'cpf-mode-transmigrate',
                            class: 'cpf-mode-pill cpf-active',
                            type: 'button',
                            text: '🌌 穿越保留记忆 (默认)',
                            onclick: () => setAdaptMode('transmigrate'),
                        }),
                        h('button', {
                            id: 'cpf-mode-custom',
                            class: 'cpf-mode-pill',
                            type: 'button',
                            text: '✏️ 自定义身份',
                            onclick: () => setAdaptMode('custom'),
                        }),
                        h('button', {
                            id: 'cpf-mode-random',
                            class: 'cpf-mode-pill',
                            type: 'button',
                            text: '🎲 随机抽奖',
                            onclick: () => setAdaptMode('random'),
                        }),
                    ]),
                    h('div', { id: 'cpf-custom-ident-box', style: 'display: none; margin-top: 6px;' }, [
                        h('input', {
                            id: 'cpf-custom-identity',
                            class: 'cpf-input',
                            type: 'text',
                            placeholder: '输入在新世界的降落设定（如：表面为流浪剑客，暗中寻找前世的{{user}}）',
                        }),
                    ]),
                    h('div', { id: 'cpf-random-ident-box', class: 'cpf-gacha-box', style: 'display: none; margin-top: 6px;' }, [
                        h('div', { class: 'cpf-gacha-top' }, [
                            h('button', {
                                id: 'cpf-gacha-btn',
                                class: 'cpf-btn cpf-btn-ghost cpf-dice-btn',
                                type: 'button',
                                text: '🎲 抽取新世界身份',
                                onclick: onRollGachaClick,
                            }),
                            h('span', { class: 'cpf-gacha-tip', text: '随机抽取适配新世界的趣味身份' }),
                        ]),
                        h('div', { id: 'cpf-gacha-result', class: 'cpf-gacha-card' }, [
                            h('span', { id: 'cpf-gacha-text', text: '尚未抽奖，点击上方骰子即可开奖！' }),
                        ]),
                    ]),
                ]),
            ]),
        ]),

        // API 提炼接口通道 + 默认跟随预设（适配双马尾插件）
        h('div', { class: 'cpf-module-card', style: 'margin-top: 10px;' }, [
            h('div', { class: 'cpf-field', style: 'margin-bottom: 4px;' }, [
                h('label', { class: 'cpf-label', for: 'cpf-api-channel', text: 'API 提炼接口通道' }),
                h('select', { id: 'cpf-api-channel', class: 'cpf-select' }, [
                    h('option', { value: 'tavern', text: '⚡ 酒馆内置渠道 (默认跟随预设 / 适配双马尾)' }),
                    h('option', { value: 'shujuku', text: '🩸 奶数据库渠道 (AutoCardUpdaterAPI)' }),
                    h('option', { value: 'custom', text: '🌐 自定义独立 API 接口' }),
                ]),
            ]),
            h('div', { class: 'cpf-module-head', style: 'margin-top: 2px;' }, [
                h('label', { class: 'cpf-switch' }, [
                    h('input', { id: 'cpf-follow-preset', class: 'cpf-checkbox', type: 'checkbox', checked: true }),
                    h('span', { class: 'cpf-slider' }),
                    h('span', { class: 'cpf-switch-label cpf-bold', text: '🎭 默认跟随当前预设（继承破限）' }),
                ]),
                h('span', { id: 'cpf-twintail-badge', class: 'cpf-badge-status cpf-badge-muted', text: '🎭 预设直连' }),
            ]),
            h('div', { class: 'cpf-mini-hint', text: '自动走当前酒馆预设与流式抗截断；双马尾插件中已归入 continuity-porter 命名空间' }),
            customApiBox,
        ]),

        // 操作动作：一键转移 + 分步提取
        h('div', { class: 'cpf-actions', style: 'margin-top: 14px;' }, [
            h('button', {
                id: 'cpf-oneclick',
                class: 'cpf-btn cpf-btn-primary cpf-btn-hero cpf-btn-block',
                type: 'button',
                text: '🚀 一键转移到新角色 (全自动)',
                onclick: onOneClickClick,
            }),
            h('button', {
                id: 'cpf-build',
                class: 'cpf-btn cpf-btn-ghost cpf-btn-block',
                type: 'button',
                text: '📖 仅提取立传 (分步预览)',
                onclick: onBuildClick,
            }),
        ]),
    ]);

    // ② 档案库
    const secLib = h('div', { class: 'cpf-section cpf-section-lib' }, [
        h('div', { class: 'cpf-section-title', 'data-step': '2', text: '档案库 · 已持久化连续性包' }),
        h('div', { id: 'cpf-profile-list', class: 'cpf-profile-list' }),
        h('select', {
            id: 'cpf-profile-pick',
            class: 'cpf-bridge',
            'aria-hidden': 'true',
            tabindex: '-1',
        }),
        h('div', { class: 'cpf-actions' }, [
            h('button', {
                id: 'cpf-preview-toggle',
                class: 'cpf-btn cpf-btn-ghost',
                type: 'button',
                text: '👁 预览校验',
                onclick: () => {
                    if (typeof api()?.onPreview === 'function') call('onPreview');
                    renderPreview();
                    setTab('out');
                },
            }),
            h('button', {
                id: 'cpf-export',
                class: 'cpf-btn cpf-btn-ghost',
                type: 'button',
                text: '⤓ 导出档案',
                onclick: () => call('onExport'),
            }),
            h('button', {
                id: 'cpf-delete',
                class: 'cpf-btn cpf-btn-danger',
                type: 'button',
                text: '🗑 删除',
                onclick: onDeleteClick,
            }),
        ]),
    ]);

    // ③ 托生
    const bookNameField = h('div', {
        class: 'cpf-field',
        'data-cpf-field': 'book-name',
    }, [
        h('label', { class: 'cpf-label', for: 'cpf-book-name', text: '新书名称' }),
        h('input', {
            id: 'cpf-book-name',
            class: 'cpf-input',
            type: 'text',
            placeholder: 'Port · {charName}',
        }),
    ]);
    bookNameField.setAttribute('data-native-field', 'port_book_name_field');

    const targetBookField = h('div', {
        class: 'cpf-field',
        'data-cpf-field': 'target-book',
    }, [
        h('label', { class: 'cpf-label', for: 'cpf-target-book', text: '目标世界书' }),
        h('select', { id: 'cpf-target-book', class: 'cpf-select' }),
    ]);
    targetBookField.setAttribute('data-native-field', 'port_existing_book_field');

    const secWrite = h('div', { class: 'cpf-section cpf-section-write' }, [
        h('div', { class: 'cpf-section-title', 'data-step': '3', text: '托生 · 注入目标新角色卡世界书' }),
        h('div', { id: 'cpf-write-target-hint', class: 'cpf-old-banner cpf-old-banner-ok', text: '🎯 目标新卡与 ① 中选择的目标新角色卡同步' }),
        h('div', { class: 'cpf-field' }, [
            h('label', { class: 'cpf-label', for: 'cpf-write-mode', text: '写入方式' }),
            h('select', { id: 'cpf-write-mode', class: 'cpf-select' }, [
                h('option', { value: 'newBook', text: '新建世界书（强烈推荐）' }),
                h('option', { value: 'existingBook', text: '追加写入已有世界书' }),
                h('option', { value: 'chatBook', text: '绑定到当前会话世界书' }),
            ]),
        ]),
        bookNameField,
        targetBookField,
        h('div', { class: 'cpf-field-grid' }, [
            h('label', { class: 'cpf-switch' }, [
                h('input', { id: 'cpf-as-constant', class: 'cpf-checkbox', type: 'checkbox' }),
                h('span', { class: 'cpf-slider' }),
                h('span', { class: 'cpf-switch-label', text: '全部设为常驻条目' }),
            ]),
            h('label', { class: 'cpf-switch' }, [
                h('input', { id: 'cpf-split', class: 'cpf-checkbox', type: 'checkbox' }),
                h('span', { class: 'cpf-slider' }),
                h('span', { class: 'cpf-switch-label', text: '长文本智能分片' }),
            ]),
        ]),
        h('div', { class: 'cpf-actions' }, [
            h('button', {
                id: 'cpf-write',
                class: 'cpf-btn cpf-btn-primary cpf-btn-block cpf-btn-glow',
                type: 'button',
                text: '🎭 托生到新角色卡',
                onclick: onWriteClick,
            }),
        ]),
    ]);

    // ④ 输出
    const progressFill = h('div', { class: 'cpf-progress-fill' });
    const progress = h('div', { id: 'cpf-progress', class: 'cpf-progress' }, [progressFill]);

    const secOut = h('div', { class: 'cpf-section cpf-section-out' }, [
        h('div', { class: 'cpf-section-title', 'data-step': '4', text: '监控 · 生成预览与执行日志' }),
        progress,
        h('div', { id: 'cpf-progress-text', class: 'cpf-progress-text' }),
        h('div', { class: 'cpf-out-tabs' }, [
            h('span', { class: 'cpf-out-tab-title', text: '档案内容细览 (实时可编辑)' }),
        ]),
        h('div', { id: 'cpf-preview', class: 'cpf-preview' }),
        h('div', { class: 'cpf-out-tabs' }, [
            h('span', { class: 'cpf-out-tab-title', text: '运行日志' }),
            h('button', {
                class: 'cpf-btn-mini',
                type: 'button',
                text: '清空日志',
                onclick: clearLogBox,
            }),
        ]),
        h('div', { id: 'cpf-log', class: 'cpf-log' }),
    ]);

    const body = h('div', { id: 'cpf-body', class: `cpf-body cpf-tab-${currentTab}` }, [
        secSource,
        secLib,
        secWrite,
        secOut,
    ]);

    const footer = h('div', { id: 'cpf-footer', class: 'cpf-footer' }, [
        h('div', { class: 'cpf-footer-status' }, [
            h('span', { class: 'cpf-status-light' }),
            h('span', { id: 'cpf-status', class: 'cpf-status', text: '就绪' }),
        ]),
        h('div', { class: 'cpf-footer-meta' }, [
            h('span', { id: 'cpf-profile-count', class: 'cpf-profile-count', text: '已收录 0 份档案' }),
            h('span', { class: 'cpf-hotkey-hint', title: '快捷键唤起/隐藏', text: '⌥P' }),
        ]),
    ]);

    const panel = h('div', {
        id: 'cpf-panel',
        class: 'cpf-panel',
        role: 'dialog',
        'aria-label': 'Continuity Porter 悬浮控制台',
    }, [header, nav, body, footer]);

    els.panel = panel;
    els.header = header;
    els.nav = nav;
    els.body = body;
    els.badge = panel.querySelector('#cpf-badge');
    els.minimize = panel.querySelector('#cpf-minimize');
    els.close = panel.querySelector('#cpf-close');
    els.themeBtn = themeBtn;
    els.themeBtnIcon = themeBtnIcon;
    els.themeBtnText = themeBtnText;
    els.themeMenu = themeMenu;

    els.oldCardBanner = panel.querySelector('#cpf-old-card-banner');
    els.floorHint = panel.querySelector('#cpf-floor-hint');
    els.writeTargetHint = panel.querySelector('#cpf-write-target-hint');
    els.moveChar = panel.querySelector('#cpf-move-char');
    els.targetChar = panel.querySelector('#cpf-target-char');
    els.refreshChars = panel.querySelector('#cpf-refresh-chars');
    els.floorStart = panel.querySelector('#cpf-floor-start');
    els.floorEnd = panel.querySelector('#cpf-floor-end');
    els.chunk = panel.querySelector('#cpf-chunk');
    els.logicalRecall = panel.querySelector('#cpf-logical-recall');
    els.recallLimit = panel.querySelector('#cpf-recall-limit');
    els.build = panel.querySelector('#cpf-build');
    els.oneClick = panel.querySelector('#cpf-oneclick');

    els.extractChat = panel.querySelector('#cpf-extract-chat');
    els.extractWorld = panel.querySelector('#cpf-extract-world');
    els.customWorldField = customWorldField;
    els.customWorldbook = panel.querySelector('#cpf-custom-worldbook');
    els.extractDb = panel.querySelector('#cpf-extract-db');
    els.dbBadge = dbBadge;
    els.adaptWorld = panel.querySelector('#cpf-adapt-world');
    els.customIdentity = panel.querySelector('#cpf-custom-identity');
    els.apiChannel = panel.querySelector('#cpf-api-channel');
    els.followPreset = panel.querySelector('#cpf-follow-preset');
    els.twintailBadge = panel.querySelector('#cpf-twintail-badge');
    els.customApiBox = customApiBox;
    els.customApiUrl = panel.querySelector('#cpf-custom-api-url');
    els.customApiKey = panel.querySelector('#cpf-custom-api-key');
    els.customApiModel = panel.querySelector('#cpf-custom-api-model');

    els.profileList = panel.querySelector('#cpf-profile-list');
    els.profilePick = panel.querySelector('#cpf-profile-pick');
    els.previewToggle = panel.querySelector('#cpf-preview-toggle');
    els.export = panel.querySelector('#cpf-export');
    els.deleteProfile = panel.querySelector('#cpf-delete');

    els.writeMode = panel.querySelector('#cpf-write-mode');
    els.bookName = panel.querySelector('#cpf-book-name');
    els.targetBook = panel.querySelector('#cpf-target-book');
    els.bookNameField = bookNameField;
    els.targetBookField = targetBookField;
    els.asConstant = panel.querySelector('#cpf-as-constant');
    els.split = panel.querySelector('#cpf-split');
    els.write = panel.querySelector('#cpf-write');

    els.preview = panel.querySelector('#cpf-preview');
    els.progress = progress;
    els.progressFill = progressFill;
    els.progressText = panel.querySelector('#cpf-progress-text');
    els.log = panel.querySelector('#cpf-log');

    els.status = panel.querySelector('#cpf-status');
    els.profileCount = panel.querySelector('#cpf-profile-count');

    document.addEventListener('click', (ev) => {
        if (!themeMenu.contains(ev.target) && !themeBtn.contains(ev.target)) {
            toggleThemeMenu(false);
        }
    });

    return panel;
}

/* ==========================================================================
   7. 事件接线
   ========================================================================== */

function wirePanelEvents() {
    // 文本与数字输入控件
    for (const node of [
        els.moveChar, els.targetChar, els.floorStart, els.floorEnd, els.chunk, els.recallLimit,
        els.bookName, els.targetBook, els.customWorldbook,
        els.customApiUrl, els.customApiKey, els.customApiModel, els.customIdentity,
    ]) {
        if (!node) continue;
        node.addEventListener('change', () => syncToNative());
        node.addEventListener('input', () => syncToNative());
    }

    // 勾选与开关控件
    for (const node of [els.logicalRecall, els.followPreset, els.asConstant, els.split, els.extractChat, els.extractWorld, els.extractDb, els.adaptWorld]) {
        if (!node) continue;
        node.addEventListener('change', () => syncToNative());
    }

    // 写模式联动显隐
    els.writeMode?.addEventListener('change', () => {
        applyModeVisibility();
        syncToNative();
    });

    // 契合新世界观显隐联动
    els.adaptWorld?.addEventListener('change', () => {
        applyAdaptWorldVisibility();
        syncToNative();
    });

    // API 接口通道联动显隐
    els.apiChannel?.addEventListener('change', () => {
        applyApiChannelVisibility();
        syncToNative();
    });

    // 世界书自选联动显隐
    els.extractWorld?.addEventListener('change', () => {
        applyWorldFieldVisibility();
        syncToNative();
    });

    els.profilePick?.addEventListener('change', () => {
        setSelected(els.profilePick.value);
    });

    for (const m of FIELD_MAP) {
        const nat = $(m.native);
        if (!nat || nat.__cpfWired) continue;
        nat.__cpfWired = true;
        nat.addEventListener('change', () => {
            if (applyingNative) return;
            if (m.native === 'port_profile_select') {
                setSelected(nat.value);
                return;
            }
            syncFromNative();
        });
    }

    for (const id of ['port_build', 'port_oneclick_btn', 'port_write', 'port_delete_profile', 'port_export_btn']) {
        const nat = $(id);
        if (!nat || nat.__cpfWiredReload) continue;
        nat.__cpfWiredReload = true;
        nat.addEventListener('click', () => {
            globalThis.setTimeout(() => syncFromNative(), 400);
            globalThis.setTimeout(() => syncFromNative(), 1600);
        });
    }
}

/* ── 动作：立传 / 一键转移 / 托生 / 删除 / 刷新 ───────────── */

function setBusy(which, btn, idleText, busyText) {
    busy = which;
    if (btn) {
        btn.disabled = true;
        btn.textContent = busyText;
        btn.dataset.cpfIdleText = idleText;
    }
    if (els.ball) els.ball.classList.add('cpf-busy');
    if (els.status) {
        els.status.textContent = '运行中…';
        els.status.className = 'cpf-status cpf-status-busy';
    }
}

function clearBusy(btn) {
    busy = '';
    if (btn) {
        btn.disabled = false;
        btn.textContent = btn.dataset.cpfIdleText || btn.textContent;
    }
    if (els.ball) els.ball.classList.remove('cpf-busy');
    if (els.status) {
        els.status.textContent = '就绪';
        els.status.className = 'cpf-status cpf-status-ok';
    }
}

async function onOneClickClick() {
    if (busy) {
        call('toast', '已有任务在运行', 'warning');
        return;
    }
    const cp = api();
    if (typeof cp?.onOneClickTransfer !== 'function') {
        warnOnce('no-onOneClick', 'ContinuityPorter.onOneClickTransfer 不存在，无法一键转移');
        call('toast', '一键转移不可用', 'warning');
        return;
    }

    setTab('out');

    syncToNative();
    setBusy('oneclick', els.oneClick, '🚀 一键转移到新角色 (全自动)', '⚡ 正在全自动提取并转移…');
    try {
        await cp.onOneClickTransfer();
    } catch (e) {
        safeLog(`✗ 一键转移异常：${e?.message ?? e}`, 'err');
    } finally {
        clearBusy(els.oneClick);
        syncFromNative();
    }
}

async function onBuildClick() {
    console.info('[CPF] 点击：开始立传');
    if (els.status) els.status.textContent = '正在启动立传…';

    if (busy) {
        call('toast', '已有任务在运行', 'warning');
        return;
    }
    const cp = api();
    if (typeof cp?.onBuild !== 'function') {
        const msg = 'ContinuityPorter.onBuild 不存在：核心模块未就绪（请刷新页面后重试）';
        console.warn(`[CPF] ${msg}`, { api: !!cp, keys: cp ? Object.keys(cp).slice(0, 12) : null });
        safeLog(`✗ ${msg}`, 'err');
        setTab('out');
        call('toast', '立传不可用，详见日志', 'warning');
        if (els.status) els.status.textContent = '核心未就绪';
        return;
    }

    setTab('out');

    syncToNative();
    setBusy('build', els.build, '📖 开始提取立传', '⚡ 正在提取解析…');
    try {
        await cp.onBuild();
    } catch (e) {
        safeLog(`✗ 立传异常：${e?.message ?? e}`, 'err');
    } finally {
        clearBusy(els.build);
        syncFromNative();
    }
}

async function onWriteClick() {
    if (busy) {
        call('toast', '已有任务在运行', 'warning');
        return;
    }
    const cp = api();
    if (typeof cp?.onWrite !== 'function') {
        warnOnce('no-onWrite', 'ContinuityPorter.onWrite 不存在，无法托生');
        call('toast', '托生不可用', 'warning');
        return;
    }

    setTab('out');

    syncToNative();
    setBusy('write', els.write, '🎭 托生到新角色卡', '⚡ 正在写入世界书…');
    try {
        await cp.onWrite();
    } catch (e) {
        safeLog(`✗ 托生异常：${e?.message ?? e}`, 'err');
    } finally {
        clearBusy(els.write);
        syncFromNative();
    }
}

function onDeleteClick() {
    if (!selectedProfile) {
        call('toast', '请先在列表中选中一份档案', 'warning');
        return;
    }
    const nat = $('port_profile_select');
    if (nat) {
        applyingNative = true;
        try {
            nat.value = selectedProfile;
        } finally {
            applyingNative = false;
        }
    }
    call('onDeleteProfile');
    globalThis.setTimeout(() => {
        const lib = api()?.settings?.profLibrary ?? {};
        if (!lib[selectedProfile]) setSelected(Object.keys(lib)[0] ?? '');
        else syncFromNative();
        renderProfileList();
        renderPreview();
    }, 400);
}

async function onRefreshChars() {
    const btn = els.refreshChars;
    if (btn) btn.disabled = true;
    console.info('[CPF] 点击：刷新目标新卡与当前旧卡信息, api=', !!api());
    try {
        if (!api()) {
            safeLog('✗ 核心模块未就绪：刷新不可用（请刷新页面）', 'err');
            setTab('out');
            return;
        }
        const r1 = call('refreshCharacterList', { forceApi: true });
        if (r1 && typeof r1.then === 'function') await r1;
        const n = await populateTargetCharSelect({ forceApi: true });
        const r2 = call('refreshWorldList');
        if (r2 && typeof r2.then === 'function') await r2;
        syncFromNative();
        updateOldCardBanner();
        updateFloatingDbBadge();

        safeLog(`⟳ 已刷新：检测到 ${n} 张可选目标新角色卡`, n ? 'info' : 'warn');
        if (!n) {
            safeLog('⚠ 角色卡列表为空：请确认酒馆角色列表已加载完成', 'warn');
        }
    } catch (e) {
        safeLog(`✗ 刷新失败：${e?.message ?? e}`, 'err');
    } finally {
        if (btn) btn.disabled = false;
    }
}

/* ==========================================================================
   8. 悬浮球：拖拽 + 开合
   ========================================================================== */

function resolveHost() {
    let win = globalThis;
    let doc = globalThis.document;
    try {
        let curr = globalThis;
        while (curr.parent && curr.parent !== curr && curr.parent.document && curr.parent.document.body) {
            doc = curr.parent.document;
            win = curr.parent;
            curr = curr.parent;
        }
    } catch {
        /* cross-origin fallback */
    }
    return { win, doc };
}

let dragState = null;

function clampPos(left, top) {
    const { win, doc } = resolveHost();
    const vw = win?.innerWidth || doc?.documentElement?.clientWidth || 390;
    const vh = win?.innerHeight || doc?.documentElement?.clientHeight || 844;
    const maxL = Math.max(0, vw - BALL_SIZE);
    const maxT = Math.max(0, vh - BALL_SIZE);
    return {
        left: Math.min(Math.max(0, left), maxL),
        top: Math.min(Math.max(0, top), maxT),
    };
}

function placeBall(left, top, { persist = true } = {}) {
    const ball = els.ball;
    if (!ball) return;
    const p = clampPos(left, top);
    ball.style.left = `${p.left}px`;
    ball.style.top = `${p.top}px`;
    ball.style.right = 'auto';
    ball.style.bottom = 'auto';
    // 面板已改为「遮罩 + 居中」，不再跟随球的位置
    if (persist) lsSet(LS_BALL_POS, p);
}

function restoreBallPos() {
    const ball = els.ball;
    if (!ball) return;
    const { win, doc } = resolveHost();
    const vw = win?.innerWidth || doc?.documentElement?.clientWidth || 390;
    const vh = win?.innerHeight || doc?.documentElement?.clientHeight || 844;
    const isMobile = vw > 0 && vw <= 600;
    const saved = lsGet(LS_BALL_POS, null);

    if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        const isOffScreen = saved.left > vw - BALL_SIZE || saved.top > vh - BALL_SIZE || saved.left < 0 || saved.top < 0;
        if (!isOffScreen && (!isMobile || saved.top < vh - 130)) {
            placeBall(saved.left, saved.top, { persist: false });
            return;
        }
    }

    if (isMobile) {
        ball.style.right = '16px';
        ball.style.bottom = '120px';
        ball.style.left = 'auto';
        ball.style.top = 'auto';

    } else {
        ball.style.right = `${BALL_INIT.right}px`;
        ball.style.bottom = `${BALL_INIT.bottom}px`;
        ball.style.left = 'auto';
        ball.style.top = 'auto';

    }
}

function positionPanelFromBall(p) {
    const panel = els.panel;
    if (!panel) return;
    const { win, doc } = resolveHost();
    const vw = win?.innerWidth || doc?.documentElement?.clientWidth || 390;
    const vh = win?.innerHeight || doc?.documentElement?.clientHeight || 844;
    const isMobile = vw <= 600;
    const pw = panel.offsetWidth || (isMobile ? vw - 20 : 400);
    const ph = panel.offsetHeight || 540;
    const gap = 12;

    if (isMobile) {
        // 移动端：整屏抽屉。尺寸交给 forcePanelStyle 用 100vw/100vh 控制，
        // 这里只锁左上角，避免读到错误的 innerWidth/innerHeight 把面板压成 0。
        panel.style.left = '0px';
        panel.style.top = '0px';
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
        return;
    }

    let left = p.left - pw - gap;
    if (left < gap) left = p.left + BALL_SIZE + gap;
    if (left + pw > vw - gap) left = Math.max(gap, vw - pw - gap);

    let top = p.top + BALL_SIZE - ph;
    if (top < gap) top = gap;
    if (top + ph > vh - gap) top = Math.max(gap, vh - ph - gap);

    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
}

let lastToggleTime = 0;
/** 最近一次触摸触发开合的时间戳：用于吃掉紧随其后的合成 click，避免「开了又立刻关」 */
let lastTouchToggleAt = 0;

function safeTogglePanel() {
    const now = Date.now();
    if (now - lastToggleTime < 300) return;
    lastToggleTime = now;
    togglePanel();
}

function wireBallDrag() {
    const ball = els.ball;
    if (!ball || ball.__cpfDragWired) return;
    ball.__cpfDragWired = true;

    const DRAG_MOVE_THRESHOLD = 14;
    let startX = 0;
    let startY = 0;
    let pressed = false;
    let isDragMode = false;
    let pointerMoved = false;

    const beginDrag = (ev) => {
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        pressed = true;
        isDragMode = false;
        pointerMoved = false;
        startX = ev.clientX;
        startY = ev.clientY;
        const rect = ball.getBoundingClientRect();
        dragState = {
            offsetX: ev.clientX - rect.left,
            offsetY: ev.clientY - rect.top,
        };
        // 注意：这里**不使用 setPointerCapture**。
        // 移动端 WebView 上 setPointerCapture 会吞掉后续的 click，
        // 导致“球看得见但点不开”。改为纯几何判断，兼容性最好。
    };

    const moveDrag = (clientX, clientY) => {
        if (!pressed) return;
        const dx = clientX - startX;
        const dy = clientY - startY;
        if (!isDragMode && Math.hypot(dx, dy) >= DRAG_MOVE_THRESHOLD) {
            isDragMode = true;
            pointerMoved = true;
            ball.classList.add('cpf-dragging');
            els.panel?.classList.add('cpf-dragging');
        }
        if (isDragMode && dragState) {
            placeBall(clientX - dragState.offsetX, clientY - dragState.offsetY, { persist: false });
        }
    };

    const endDrag = () => {
        if (!pressed) return false;
        const wasDrag = isDragMode;
        pressed = false;
        isDragMode = false;
        ball.classList.remove('cpf-dragging');
        els.panel?.classList.remove('cpf-dragging');
        if (wasDrag) {
            const rect = ball.getBoundingClientRect();
            placeBall(rect.left, rect.top, { persist: true });
            dragState = null;
            return true;
        }
        dragState = null;
        return false;
    };

    // ── macOS/桌面：鼠标指针事件 ──
    ball.addEventListener('pointerdown', beginDrag);
    ball.addEventListener('pointermove', (ev) => moveDrag(ev.clientX, ev.clientY));
    ball.addEventListener('pointerup', () => {
        const dragged = endDrag();
        if (!dragged) safeTogglePanel();
    });

    // ── 移动端：原生 touch 事件（最可靠，不依赖 PointerEvent 支持） ──
    ball.addEventListener('touchstart', (ev) => {
        const t = ev.touches?.[0];
        if (!t) return;
        if (ev.touches.length > 1) return;
        beginDrag({ pointerType: 'touch', button: 0, clientX: t.clientX, clientY: t.clientY });
    }, { passive: true });

    ball.addEventListener('touchmove', (ev) => {
        const t = ev.touches?.[0];
        if (!t) return;
        moveDrag(t.clientX, t.clientY);
    }, { passive: true });

    ball.addEventListener('touchend', () => {
        const dragged = endDrag();
        if (!dragged) {
            lastTouchToggleAt = Date.now();
            safeTogglePanel();
        }
    }, { passive: true });

    ball.addEventListener('touchcancel', () => {
        endDrag();
    }, { passive: true });

    // ── 兜底：短按后的合成 click（鼠标点击 / 部分 WebView） ──
    // 直接挂在 onclick 属性上，优先级最高，任何事件系统的 click 都能进来。
    ball.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        // 触摸刚处理过就忽略这次合成 click，否则会「开→立刻关」
        if (Date.now() - lastTouchToggleAt < 900) return;
        if (pointerMoved) {
            pointerMoved = false;
            return;
        }
        safeTogglePanel();
    };

    ball.addEventListener('dragstart', (ev) => ev.preventDefault());
}

/* ==========================================================================
   9. 开 / 合 / 最小化 + 状态持久化
   ========================================================================== */

function readPanelState() {
    const s = lsGet(LS_PANEL_STATE, null);
    return { open: !!s?.open, minimized: !!s?.minimized };
}

function persistPanelState() {
    const panel = els.panel;
    if (!panel) return;
    lsSet(LS_PANEL_STATE, {
        open: panelOpen,
        minimized: panel.classList.contains('cpf-minimized'),
    });
}

/** 面板开合的唯一真相源（不依赖 class、不依赖 computedStyle） */
let panelOpen = false;

/**
 * 参考奶数据库（ACU-V2）做法：面板开合只认**内联 display**，
 * 不依赖任何 class 样式生效情况。即便 floating.css 没注入成功、
 * 或宿主主题把它盖掉，面板也一定能显示。
 */
function forcePanelStyle(panel) {
    if (!panel) return;
    const p = panel.style;
    const { win } = resolveHost();
    const vw = win?.innerWidth || 0;
    const isMobile = !vw || vw <= 600;

    // 面板现在是 #cpf-overlay 的 flex 子项：只要「在遮罩里居中」，
    // 位置就由浏览器算，不需要我们猜坐标，也就永远不会跑到屏幕外。
    p.display = 'flex';
    p.flexDirection = 'column';
    p.position = 'relative';
    p.left = 'auto';
    p.top = 'auto';
    p.right = 'auto';
    p.bottom = 'auto';
    p.margin = 'auto';
    p.visibility = 'visible';
    p.opacity = '1';
    p.transform = 'none';
    p.pointerEvents = 'auto';
    p.zIndex = 'auto';
    p.overflow = 'hidden';
    p.boxSizing = 'border-box';

    p.width = isMobile ? '94vw' : '420px';
    p.maxWidth = isMobile ? '94vw' : '420px';
    p.height = isMobile ? '86vh' : 'auto';
    p.maxHeight = isMobile ? '86vh' : 'min(82vh, 740px)';
    p.minHeight = '0px';
    p.borderRadius = '16px';
    // 兜底配色：CSS 未生效时也看得见是一块实心面板
    if (!p.backgroundColor || p.backgroundColor === 'transparent') {
        p.backgroundColor = 'rgba(13, 17, 24, 0.97)';
        p.color = '#f0f6fc';
        p.border = '1px solid rgba(56, 189, 248, 0.35)';
        p.boxShadow = '0 24px 60px -12px rgba(0, 0, 0, 0.85)';
        p.fontSize = '13px';
    }
}

/** 打开后自检：记录遮罩与面板的真实几何，异常时降级为“铺满遮罩” */
function verifyPanelVisible() {
    const panel = els.panel;
    const overlay = els.overlay;
    if (!panel || !panelOpen) return;
    const { win } = resolveHost();
    const vw = win?.innerWidth || 0;
    const vh = win?.innerHeight || 0;

    let rect = null;
    let orc = null;
    let cs = null;
    try {
        rect = panel.getBoundingClientRect();
        orc = overlay?.getBoundingClientRect() || null;
        cs = (win || globalThis).getComputedStyle?.(panel) || null;
    } catch (e) {
        console.warn('[CPF] 自检取值异常', e);
    }

    const r = rect
        ? `w=${Math.round(rect.width)} h=${Math.round(rect.height)} l=${Math.round(rect.left)} t=${Math.round(rect.top)}`
        : 'rect=null';
    const o = orc
        ? `ovl w=${Math.round(orc.width)} h=${Math.round(orc.height)} t=${Math.round(orc.top)}`
        : 'ovl=null';
    console.info(
        `[CPF] 自检 ${r} | ${o} | vw=${vw} vh=${vh} display=${cs?.display} opacity=${cs?.opacity} ` +
        `connected=${panel.isConnected} parent=${panel.parentNode?.id || panel.parentNode?.tagName || 'none'}`
    );

    const noSize = !rect || rect.width < 40 || rect.height < 40;
    const offscreen = rect
        && (rect.bottom <= 0 || rect.right <= 0 || rect.top >= (vh || 99999) || rect.left >= (vw || 99999));

    if (noSize || offscreen) {
        console.warn('[CPF] 面板自检未通过，改为铺满遮罩');
        const p = panel.style;
        p.position = 'absolute';
        p.left = '0px';
        p.top = '0px';
        p.right = '0px';
        p.bottom = '0px';
        p.width = 'auto';
        p.height = 'auto';
        p.maxWidth = 'none';
        p.maxHeight = 'none';
        p.margin = '0';
        p.borderRadius = '0px';
        p.display = 'flex';
        p.opacity = '1';
        p.visibility = 'visible';
        p.transform = 'none';
    }
}

function applyPanelOpen(open) {
    const panel = els.panel;
    if (!panel) return;
    const { doc } = resolveHost();

    if (open) {
        if (!els.ball?.isConnected && doc?.body) {
            try {
                doc.body.append(els.ball);
            } catch { /* ignore */ }
        }

        // 面板归位（宿主重绘可能整块摘掉）
        const useDialog = typeof els.dialog?.showModal === 'function';
        try {
            if (useDialog) {
                if (panel.parentNode !== els.dialog) els.dialog.append(panel);
                if (!els.dialog.isConnected && doc?.body) doc.body.append(els.dialog);
            } else if (els.overlay) {
                if (panel.parentNode !== els.overlay) els.overlay.append(panel);
                if (!els.overlay.isConnected && doc?.body) doc.body.append(els.overlay);
            }
        } catch (e) {
            console.warn('[CPF] 面板归位失败', e);
        }

        panel.setAttribute('data-theme', currentTheme);
        if (els.ball) els.ball.setAttribute('data-theme', currentTheme);

        panelOpen = true;
        panel.classList.add('cpf-open');
        panel.classList.remove('cpf-minimized');
        els.ball?.classList.add('cpf-active');
        forcePanelStyle(panel);

        if (useDialog) {
            // 顶层模态：不受任何祖先 transform / overflow / z-index 影响
            try {
                if (!els.dialog.open) els.dialog.showModal();
            } catch (e) {
                console.warn('[CPF] showModal 失败，降级为遮罩', e);
                if (els.overlay) {
                    els.overlay.append(panel);
                    els.overlay.style.display = 'flex';
                }
            }
        } else if (els.overlay) {
            els.overlay.style.display = 'flex';
            els.overlay.style.zIndex = '2147483000';
            els.overlay.style.position = 'fixed';
            els.overlay.style.left = '0px';
            els.overlay.style.top = '0px';
            els.overlay.style.width = '100vw';
            els.overlay.style.height = '100vh';
            els.overlay.style.opacity = '1';
            els.overlay.style.visibility = 'visible';
        }
        globalThis.setTimeout(verifyPanelVisible, 60);
    } else {
        panelOpen = false;
        panel.classList.remove('cpf-open', 'cpf-minimized');
        panel.style.display = 'none';
        if (els.dialog && typeof els.dialog.close === 'function') {
            try {
                if (els.dialog.open) els.dialog.close();
            } catch { /* ignore */ }
        }
        if (els.overlay) els.overlay.style.display = 'none';
        els.ball?.classList.remove('cpf-active');
        toggleThemeMenu(false);
    }
    persistPanelState();
}

function openPanel() {
    const panel = els.panel;
    if (!panel) {
        console.warn('[CPF] openPanel: els.panel 为空，无法打开');
        return;
    }
    console.info('[CPF] openPanel');
    applyPanelOpen(true);
    try {
        hudRefresh();
    } catch (e) {
        console.warn('[ContinuityPorter] hudRefresh error', e);
    }
}

function closePanel() {
    applyPanelOpen(false);
}

function setMinimized(flag) {
    const panel = els.panel;
    if (!panel) return;
    if (flag) {
        panel.classList.add('cpf-open', 'cpf-minimized');
        forcePanelStyle(panel);
        panel.style.maxHeight = '46px';
        panel.style.minHeight = '0';
        toggleThemeMenu(false);
        persistPanelState();
    } else {
        panel.classList.remove('cpf-minimized');
        openPanel();
    }
}

function togglePanel() {
    const panel = els.panel;
    if (!panel) {
        console.warn('[CPF] togglePanel: els.panel 为空');
        return;
    }
    console.info('[CPF] togglePanel, panelOpen =', panelOpen);
    if (panelOpen) closePanel();
    else openPanel();
}

function hudRefresh() {
    updateOldCardBanner();
    updateFloatingDbBadge();
    updateTwintailBadge();
    populateTargetCharSelect({ forceApi: false });
    renderProfileList();
    renderPreview();
}

/* ── 快捷键：Ctrl/Cmd + Shift + P ─────────────────────── */

function onHotkey(ev) {
    const isP = (ev.key || '').toLowerCase() === 'p';
    if (!isP) return;
    if (!(ev.ctrlKey || ev.metaKey) || !ev.shiftKey) return;

    const el = document.activeElement;
    const tag = el?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;

    ev.preventDefault();
    ev.stopPropagation();
    togglePanel();
    if (els.panel?.classList.contains('cpf-open')) {
        globalThis.setTimeout(() => els.moveChar?.focus?.({ preventScroll: true }), 30);
    }
}

function onResize() {
    const ball = els.ball;
    if (ball) {
        const rect = ball.getBoundingClientRect();
        placeBall(rect.left, rect.top, { persist: true });
    }
}

/* ==========================================================================
   10. 挂载 / 等待业务对象就绪
   ========================================================================== */

function waitForApi() {
    return new Promise((resolve) => {
        if (api()) {
            resolve(true);
            return;
        }
        const start = Date.now();
        waitTimer = globalThis.setInterval(() => {
            if (api()) {
                globalThis.clearInterval(waitTimer);
                waitTimer = null;
                resolve(true);
                return;
            }
            if (Date.now() - start > CP_READY_TIMEOUT_MS) {
                globalThis.clearInterval(waitTimer);
                waitTimer = null;
                console.warn(`[${MODULE}] 等待 ContinuityPorter 超时（${CP_READY_TIMEOUT_MS}ms），以降级模式挂载`);
                resolve(false);
            }
        }, CP_READY_POLL_MS);
    });
}

function ensureStylesheet() {
    const ID = 'cpf-floating-css';
    const { doc } = resolveHost();
    if (doc.getElementById(ID)) return;

    if (globalThis.__CPF_CSS__) {
        const style = doc.createElement('style');
        style.id = ID;
        style.textContent = globalThis.__CPF_CSS__;
        doc.head.append(style);
        return;
    }

    try {
        const link = doc.createElement('link');
        link.id = ID;
        link.rel = 'stylesheet';
        link.type = 'text/css';
        link.href = new URL('./floating.css', import.meta.url).href;
        doc.head.append(link);
    } catch (e) {
        console.warn(`[${MODULE}] 加载外部样式表异常，检查内联样式`, e);
    }
}

function mount() {
    if (mounted) return true;
    const { win: hostWin, doc: hostDoc } = resolveHost();
    if (!hostDoc?.body) return false;

    ensureStylesheet();

    hostDoc.getElementById('cpf-ball')?.remove();
    hostDoc.getElementById('cpf-panel')?.remove();
    hostDoc.getElementById('cpf-scope')?.remove();

    els.ball = buildBall();
    const panel = buildPanel();

    const savedTheme = lsGet(LS_THEME, 'obsidian');
    currentTheme = savedTheme;

    const savedTab = lsGet(LS_TAB, 'source');
    currentTab = savedTab;

    // 仿奶数据库：面板不直接算坐标，而是装进一个「全屏遮罩」里居中显示。
    // 遮罩用 inset:0 钉死在视口上，面板作为 flex 子项居中 —— 布局上不可能跑到屏幕外。
    // ★ 用原生 <dialog> + showModal() 打开面板。
    // 模态对话框进入浏览器的「顶层（top layer）」，完全绕开祖先元素的
    // transform / overflow / z-index / 尺寸约束 —— 这正是之前「遮罩只有 20px 高、
    // 面板被裁成一条」的根因：宿主的某个祖先带 transform，把 position:fixed 关进了它的盒子。
    const dialog = h('dialog', { id: 'cpf-dialog', class: 'cpf-dialog' });
    Object.assign(dialog.style, {
        padding: '0px',
        border: '0px',
        background: 'transparent',
        color: 'inherit',
        width: 'auto',
        height: 'auto',
        maxWidth: '96vw',
        maxHeight: '92vh',
        overflow: 'visible',
        margin: 'auto',
    });
    dialog.append(panel);
    els.dialog = dialog;

    // 点对话框外的空白（backdrop）关闭
    dialog.addEventListener('click', (ev) => {
        if (ev.target === dialog) closePanel();
    });
    // ESC
    dialog.addEventListener('cancel', (ev) => {
        ev.preventDefault();
        closePanel();
    });

    // 兜底容器：仅当浏览器不支持 showModal 时使用
    const overlay = h('div', { id: 'cpf-overlay', class: 'cpf-overlay' });
    Object.assign(overlay.style, {
        position: 'fixed',
        left: '0px',
        top: '0px',
        width: '100vw',
        height: '100vh',
        display: 'none',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '10px',
        boxSizing: 'border-box',
        background: 'rgba(0, 0, 0, 0.55)',
        zIndex: '2147483000',
        overflow: 'hidden',
    });
    els.overlay = overlay;
    overlay.addEventListener('click', (ev) => {
        if (ev.target === overlay) closePanel();
    });

    const scope = h('div', {
        id: 'cpf-scope',
        class: 'cpf-scope',
        'data-theme': currentTheme,
    }, [els.ball]);
    els.scope = scope;

    // 初始状态用内联样式锁定为「关闭」，不依赖外部 CSS 是否加载成功
    panel.style.display = 'none';

    hostDoc.body.append(scope);
    // dialog / overlay 直接挂 body，确保离开 #cpf-scope 的尺寸约束
    hostDoc.body.append(dialog);
    hostDoc.body.append(overlay);

    // ⚠️ 先接线，再做任何可能抛错的美化/同步动作。
    // 否则一旦后面的 applyTheme/syncFromNative 抛错，球就在页面上但没有任何点击处理，
    // 表现就是“悬浮球看得见却点不开”。
    wireBallDrag();
    try {
        wirePanelEvents();
    } catch (e) {
        console.warn('[CPF] wirePanelEvents error', e);
    }
    try {
        installLogHooks();
    } catch (e) {
        console.warn('[CPF] installLogHooks error', e);
    }

    // 事件委托兜底：无论球上的监听是否被宿主清掉，document 捕获阶段都能接管
    if (!mount.delegatedWired) {
        mount.delegatedWired = true;
        hostDoc.addEventListener('click', (ev) => {
            const t = ev.target;
            if (!t || typeof t.closest !== 'function') return;
            if (!t.closest('#cpf-ball')) return;
            ev.preventDefault();
            ev.stopPropagation();
            // 触摸链路已经处理过这次点击 → 不再重复开合
            if (Date.now() - lastTouchToggleAt < 900) return;
            safeTogglePanel();
        }, true);
    }

    for (const step of [
        () => applyTheme(currentTheme),
        () => setTab(currentTab),
        () => restoreBallPos(),
    ]) {
        try {
            step();
        } catch (e) {
            console.warn('[CPF] mount step error', e);
        }
    }

    // 一律以「关闭」状态启动：面板只由用户主动触发打开，
    // 避免历史 localStorage 残留状态导致“看起来没反应”。
    panelOpen = false;
    els.panel.style.display = 'none';
    console.info('[CPF] 悬浮层挂载完成，等待点击');

    const savedSel = lsGet(LS_SELECTED, '');
    if (typeof savedSel === 'string' && savedSel) selectedProfile = savedSel;
    for (const step of [
        () => syncFromNative(),
        () => applyModeVisibility(),
        () => paintProgress(null, ''),
    ]) {
        try {
            step();
        } catch (e) {
            console.warn('[CPF] mount sync error', e);
        }
    }

    if (!mount.hotkeyWired) {
        hostDoc.addEventListener('keydown', onHotkey, true);
        hostWin.addEventListener('resize', onResize);
        mount.hotkeyWired = true;
    }

    // 挂载后自动加载一次当前旧卡信息、目标新角色卡列表与世界书列表
    globalThis.setTimeout(async () => {
        try {
            updateOldCardBanner();
            if (api()) {
                const n = await populateTargetCharSelect({ forceApi: false });
                if (!n) {
                    const n2 = await populateTargetCharSelect({ forceApi: true });
                    safeLog(`⟳ 已自动载入目标新角色卡：${n2} 张`, n2 ? 'info' : 'warn');
                }
                call('refreshWorldList');
                syncFromNative();
            }
        } catch (e) {
            console.warn('[CPF] 自动刷新目标新卡失败', e);
        }
    }, 600);

    mounted = true;
    hydrated = true;

    hostWin.CPF = globalThis.CPF;
    if (globalThis.ContinuityPorter) {
        hostWin.ContinuityPorter = globalThis.ContinuityPorter;
    }

    if (!api()) {
        safeLog('⚠ ContinuityPorter 未就绪：降级模式待命中', 'warn');
    } else {
        safeLog('✓ Continuity Porter 悬浮台已就绪', 'ok');
    }
    return true;
}

/* ── 对外：初始化（幂等） ─────────────────────────────── */

export function initFloating() {
    if (mounted) return Promise.resolve(true);
    if (initPromise) return initPromise;

    initPromise = (async () => {
        if (!document?.body) {
            await new Promise((resolve) => {
                const kick = () => {
                    document.removeEventListener('DOMContentLoaded', kick);
                    globalThis.removeEventListener('load', kick);
                    resolve();
                };
                if (document.readyState === 'complete' || document.readyState === 'interactive') {
                    resolve();
                    return;
                }
                document.addEventListener('DOMContentLoaded', kick);
                globalThis.addEventListener('load', kick);
            });
        }

        await waitForApi();
        return mount();
    })();

    return initPromise;
}

/* ── 调试导出 ─────────────────────────────────────────── */

globalThis.CPF = {
    initFloating,
    syncFromNative,
    syncToNative,
    renderProfileList,
    renderPreview,
    renderPreviewEdits: renderPreview,
    openPanel,
    closePanel,
    setMinimized,
    togglePanel,
    savePreviewFromFloating,
    applyModeVisibility,
    setSelected,
    sections,
    applyTheme,
    setTab,
    THEMES,
    get selectedProfile() {
        return selectedProfile;
    },
    get busy() {
        return busy;
    },
    get mounted() {
        return mounted;
    },
    get hydrated() {
        return hydrated;
    },
    get els() {
        return els;
    },
};

export default { initFloating };
