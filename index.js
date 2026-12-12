/* ==========================================================================
   Continuity Porter · 老角色搬运
   --------------------------------------------------------------------------
   跨角色卡的真·连续性迁移。

   核心思路：
     老卡 → 聊了很多 → 「立传」（读聊天记录 jsonl，六阶段萃取成结构化档案）
                        ↓ 持久化到 extension_settings['continuity-porter']
     新卡 → 「托生」（把档案渲染成世界书条目，写进新卡绑定的世界书）

   为什么走两步而不直接塞世界书：
     摘要只产一次、可人工校对、换新卡是零成本的第二次渲染。

   依赖：只依赖 ST 自带的前端上下文 getContext() 和原生 fetch，
         不引第三方库，不做服务端改动。
   ========================================================================== */

import { getContext } from '../../../st-context.js';
import { SlashCommandParser } from '../../../slash-commands/SlashCommandParser.js';
import { SlashCommand } from '../../../slash-commands/SlashCommand.js';

const MODULE = 'continuity-porter';
const SETTINGS_KEY = 'continuity-porter';
const DEBUG = true;

/* ==========================================================================
   0. 常量与默认配置
   ========================================================================== */

/** 世界书 position 枚举，取自 ST world-info.js 的 world_info_position */
const POS = {
    before: 0,
    after: 1,
    ANTop: 2,
    ANBottom: 3,
    atDepth: 4,
    EMTop: 5,
    EMBottom: 6,
    outlet: 7,
};

/**
 * 世界书条目完整模板。
 * 必须把 ST 认识的字段全给齐，只给 uid/key/content 会让编辑器显示成畸形条目。
 */
const ENTRY_TEMPLATE = Object.freeze({
    key: [],
    keysecondary: [],
    comment: '',
    content: '',
    constant: false,
    vectorized: false,
    selective: true,
    selectiveLogic: 0,
    addMemo: false,
    order: 100,
    position: POS.before,
    disable: false,
    ignoreBudget: false,
    excludeRecursion: false,
    preventRecursion: false,
    matchPersonaDescription: false,
    matchCharacterDescription: false,
    matchCharacterPersonality: false,
    matchCharacterDepthPrompt: false,
    matchScenario: false,
    matchCreatorNotes: false,
    delayUntilRecursion: 0,
    probability: 100,
    useProbability: true,
    depth: 4,
    outletName: '',
    group: '',
    groupOverride: false,
    groupWeight: 100,
    scanDepth: null,
    caseSensitive: null,
    matchWholeWords: null,
    useGroupScoring: null,
    automationId: '',
    role: 0,
    sticky: null,
    cooldown: null,
    delay: null,
    triggers: [],
});

/** 角色档案的字段顺序，也决定了渲染顺序 */
const PROFILE_SECTIONS = [
    { id: 'identity', label: '身份锚点', hint: '姓名、称呼、年龄/表象、身份、所属' },
    { id: 'appearance', label: '外貌体征', hint: '固定特征：发色瞳色、伤疤、穿着风格、体味' },
    { id: 'voice', label: '语言指纹', hint: '口癖、句式长度、用词偏好、称呼方式、禁忌词' },
    { id: 'personality', label: '性格与行为模式', hint: '核心驱动力、面对压力/亲密/威胁时的反应' },
    { id: 'relations', label: '关系网', hint: '对 {{user}} 及其他人的称谓、态度、未了结的承诺或心结' },
    { id: 'state', label: '截止状态', hint: '故事停在哪里：所在地、当前处境、身上的物、正在执行的意图' },
    { id: 'events', label: '关键事件年表', hint: '按时间顺序的可回忆事件，带因果，不要流水账' },
    { id: 'assets', label: '专属设定', hint: '老卡私有的世界规则、组织、物品、地名人名，需要一起搬过去' },
    { id: 'openings', label: '可复用钩子', hint: '这段关系里还没兑现的伏笔，供新卡开篇借力' },
];

const DEFAULTS = Object.freeze({
    enabled: true,
    // 搬运人物 & 目标新卡
    moveCharName: '',           // 要搬运的人物名（留空默认搬运当前旧角色卡自身）
    targetCharIndex: '',        // 目标新角色卡（下拉选择，用于世界观适配与写入绑定）
    // 按楼层范围提取正文（0=含开场白，floorEnd=0 表示直到最新一楼）
    floorStart: 0,
    floorEnd: 0,
    scanMessages: 400,          // 保留兼容
    chunkSize: 60,
    finalPassBudget: 6000,
    temperature: 0.4,
    maxTokens: 4096,
    useMainApi: false,
    profLibrary: {},
    // 多模块提取数据源自选开关 + LLM 逻辑召回
    extractChat: true,          // 模块1：正文对话提取（按楼层）
    extractWorldbook: true,     // 模块2：世界书提取（旧卡绑定书/指定书）
    extractDatabase: true,      // 模块3：数据库（奶数据库）提取
    logicalRecall: true,        // 仿奶数据库 LLM 逻辑召回与推理筛选
    recallLimit: 18,            // LLM 逻辑召回编码条数上限
    customWorldbook: '',        // 自选指定旧世界书名称（留空默认读取当前旧卡绑定书）
    // API 提炼接口通道配置
    apiChannel: 'tavern',       // 'tavern' (酒馆内置同渠道) | 'shujuku' (奶数据库渠道) | 'custom' (自定义独立API)
    followPreset: true,         // 默认跟随酒馆当前启用的预设（自动继承破限提示词，并适配双马尾插件）
    streamEnabled: true,        // 默认流式传输（适配双马尾插件流式抗截断）
    customApiUrl: '',           // 自定义 API URL (如 https://api.openai.com/v1)
    customApiKey: '',           // 自定义 API Key
    customApiModel: '',         // 自定义模型名称
    // 新世界观契合调整设置（自动读取「目标新角色卡」的世界观与人设）
    adaptToWorld: true,         // 是否参考目标新角色卡及其世界书进行契合调整（默认开启）
    adaptMode: 'transmigrate',  // 'transmigrate' (默认保留记忆穿越) | 'custom' (自定义身份) | 'random' (新世界随机身份抽奖)
    customIdentityPrompt: '',   // 自定义新世界身份设定描述
    randomIdentityResult: '',   // 随机抽奖摇中的新世界身份设定
    // 世界书写入策略
    writeMode: 'newBook', // 'newBook' | 'existingBook' | 'chatBook'
    bookNameTemplate: 'Port · {charName}',
    maxKeyPerEntry: 12,
    splitContent: true,
    contentSplitThreshold: 900,
    asConstant: false,
    entryOrder: { identity: 900, appearance: 890, voice: 880, personality: 870, state: 950, relations: 860, events: 850, assets: 840, openings: 830 },
});

let settings = { ...DEFAULTS, profLibrary: {} };
let running = false;

/* ==========================================================================
   1. 基础设施：日志 / 进度 / DOM 小工具
   ========================================================================== */

function dbg(...args) {
    if (DEBUG) {
        console.log(`[${MODULE}]`, ...args);
    }
}

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (v !== undefined && v !== null) node.setAttribute(k, v);
    }
    for (const c of [].concat(children)) {
        if (c === null || c === undefined) continue;
        node.append(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
}

function logLine(text, cls = '') {
    const box = document.getElementById('port_log');
    if (!box) return;
    box.classList.add('visible');
    const line = el('div', { class: cls, text });
    box.append(line);
    box.scrollTop = box.scrollHeight;
    dbg(text);
}

function clearLog() {
    const box = document.getElementById('port_log');
    if (box) {
        box.innerHTML = '';
        box.classList.remove('visible');
    }
}

function setProgress(percent, text = null) {
    const bar = document.getElementById('port_progress_bar');
    const fill = document.getElementById('port_progress_fill');
    const label = document.getElementById('port_progress_text');
    if (bar && fill) {
        if (percent === null) {
            bar.classList.remove('visible');
            fill.style.width = '0%';
        } else {
            bar.classList.add('visible');
            fill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
        }
    }
    if (label) label.textContent = text ?? '';
}

function toast(msg, type = 'info') {
    if (globalThis.toastr?.[type]) {
        globalThis.toastr[type](msg, 'Continuity Porter');
    } else {
        logLine(msg, type === 'error' ? 'err' : type === 'warning' ? 'warn' : '');
    }
}

/* ==========================================================================
   2. 会话基础：请求头 / 当前角色 / 世界书读写
   ========================================================================== */

function ctx() {
    return getContext();
}

/**
 * ST 的 getRequestHeaders 存在，但不同小版本给的 csrf 形态有差异。
 * 这里做一层兜底，保证 /api/worldinfo/* 一定能过 Basic/CSRF。
 */
function headers() {
    const c = ctx();
    if (typeof c.getRequestHeaders === 'function') {
        return c.getRequestHeaders();
    }
    const out = { 'Content-Type': 'application/json' };
    if (globalThis.token) out['X-CSRF-Token'] = globalThis.token;
    return out;
}

/** 宿主 origin：油猴/酒馆助手模式下必须用真实酒馆地址拼绝对 URL，
 *  否则 iframe 里的相对路径 /api/... 会解析到 about:blank 之类，直接失败。 */
function hostOrigin() {
    const cands = [];
    try {
        cands.push(globalThis?.location?.origin);
    } catch { /* ignore */ }
    try {
        cands.push(globalThis?.parent?.location?.origin);
    } catch { /* 跨域，忽略 */ }
    try {
        cands.push(window?.location?.origin);
    } catch { /* ignore */ }
    for (const o of cands) {
        if (typeof o === 'string' && o && o !== 'null' && o.startsWith('http')) return o;
    }
    return '';
}

function resolveUrl(path) {
    if (!path) return path;
    if (/^(https?:)?\/\//i.test(path)) return path;
    if (/^(data|blob|about):/i.test(path)) return path;
    const origin = hostOrigin();
    if (!origin) return path;
    return origin + (path.startsWith('/') ? path : `/${path}`);
}

async function apiPost(path, body) {
    const url = resolveUrl(path);
    let res;
    try {
        res = await fetch(url, {
            method: 'POST',
            headers: headers(),
            body: JSON.stringify(body ?? {}),
            cache: 'no-cache',
            credentials: 'include',
        });
    } catch (e) {
        throw new Error(`请求 ${path} 失败：${e?.message ?? e}（origin=${hostOrigin() || '未知'}）`);
    }
    if (!res.ok) {
        throw new Error(`${path} 返回 HTTP ${res.status}`);
    }
    const text = await res.text();
    try {
        return text ? JSON.parse(text) : null;
    } catch {
        return text;
    }
}

/** 当前角色（当前打开的旧角色卡）；群聊返回 null */
function currentCharacter() {
    const c = ctx();
    if (c.groupId) return null;
    const id = c.characterId;
    if (id === undefined || id === null || id === '') return null;
    const chars = c.characters ?? globalThis.characters ?? [];
    return chars?.[id] ?? null;
}

/** 缓存最近一次拉取到的角色列表，供异步刷新与下拉兜底 */
let cachedCharacters = [];

/**
 * 可靠获取酒馆全部角色卡列表：
 * 1) 优先从 getContext().characters / globalThis.characters 读；
 * 2) 若为空，尝试触发 getContext().getCharacters()；
 * 3) 若仍为空，回退直连 /api/characters/all。
 */
async function listCharacters({ forceApi = false } = {}) {
    const c = ctx();
    const pickFromMem = () => {
        const raw = c.characters ?? globalThis.characters ?? [];
        const arr = Array.isArray(raw) ? raw : Object.values(raw ?? {});
        return arr.filter(x => x && x.name);
    };

    if (!forceApi) {
        const mem = pickFromMem();
        if (mem.length) {
            cachedCharacters = mem;
            return mem;
        }
    }

    if (typeof c.getCharacters === 'function') {
        try {
            await c.getCharacters();
            const after = pickFromMem();
            if (after.length) {
                cachedCharacters = after;
                return after;
            }
        } catch (e) {
            dbg('getCharacters 调用失败，回退 /api/characters/all', e);
        }
    }

    try {
        const data = await apiPost('/api/characters/all', {});
        if (Array.isArray(data) && data.length) {
            cachedCharacters = data.filter(x => x && x.name);
            return cachedCharacters;
        }
    } catch (e) {
        dbg('/api/characters/all 回退失败', e);
    }

    return cachedCharacters;
}

/** 当前打开的旧角色卡与当前聊天的楼层概况 */
function getCurrentChatInfo() {
    const c = ctx();
    const ch = currentCharacter();
    const chat = Array.isArray(c.chat) ? c.chat : [];
    const total = chat.length;
    return {
        ch,
        charId: c.characterId ?? null,
        charName: ch?.name || '',
        avatar: ch ? ((ch.avatar && ch.avatar !== 'none') ? ch.avatar : `${ch.name}.png`) : '',
        worldbook: charBoundWorld(ch),
        totalFloors: total,
        minFloor: 0,
        maxFloor: Math.max(0, total - 1),
    };
}

function currentAvatar() {
    const ch = currentCharacter();
    const name = ch?.avatar && ch.avatar !== 'none' ? ch.avatar : `${ch?.name ?? ''}.png`;
    return name.endsWith('.png') ? name : `${name}.png`;
}

function stripPng(name) {
    return String(name ?? '').replace(/\.png$/i, '');
}

/** 角色卡自身绑定的主世界书 */
function charBoundWorld(ch) {
    return ch?.data?.extensions?.world || '';
}

async function listWorlds() {
    const c = ctx();
    try {
        const names = c.getWorldInfoNames?.();
        if (Array.isArray(names) && names.length) return [...names];
    } catch (e) {
        dbg('getWorldInfoNames 失败，回退到 settings/get', e);
    }
    const data = await apiPost('/api/settings/get', {});
    return Array.isArray(data?.world_names) ? data.world_names : [];
}

async function loadWorld(name) {
    const c = ctx();
    if (typeof c.loadWorldInfo === 'function') {
        const data = await c.loadWorldInfo(name);
        return data ?? null;
    }
    try {
        return await apiPost('/api/worldinfo/get', { name });
    } catch {
        return null;
    }
}

async function saveWorld(name, data) {
    const c = ctx();
    if (typeof c.saveWorldInfo === 'function') {
        // immediately = true，避免被 debounce 掉后立刻 reload 读到旧数据
        await c.saveWorldInfo(name, data, true);
        return;
    }
    await apiPost('/api/worldinfo/edit', { name, data });
}

function freeUid(data) {
    if (!data.entries) data.entries = {};
    for (let uid = 0; uid < 1_000_000; uid++) {
        if (!(uid in data.entries)) return uid;
    }
    throw new Error('没找到可用 uid');
}

function makeEntry(base, uid, partial) {
    return { uid, ...structuredClone(ENTRY_TEMPLATE), ...base, ...partial };
}

/* ==========================================================================
   3. 对话采集：从 jsonl 里捞出可用语料
   ========================================================================== */

/**
 * 取某个角色名下的聊天文件列表。
 * 走 /api/characters/chats，simple=true 只拿文件名，最省。
 */
async function listChats(avatar) {
    try {
        const res = await apiPost('/api/characters/chats', { avatar_url: avatar, simple: true });
        const arr = Array.isArray(res)
            ? res
            : Array.isArray(res?.chats)
                ? res.chats
                : [];
        return arr
            .map(x => (typeof x === 'string' ? x : x.file_name ?? x.file_id ?? x.name))
            .filter(Boolean);
    } catch (e) {
        dbg('listChats 失败', e);
        return [];
    }
}

async function loadChatFile(avatar, fileName) {
    try {
        const res = await apiPost('/api/chats/get', {
            avatar_url: avatar,
            file_name: stripPng(String(fileName).replace(/\.jsonl$/i, '')),
            ch_name: '',
        });
        // 老格式：消息数组；新格式：{ messages: [...] } 或 { chat: [...] }
        if (Array.isArray(res)) return res;
        if (Array.isArray(res?.messages)) return res.messages;
        if (Array.isArray(res?.chat)) return res.chat;
        return [];
    } catch (e) {
        dbg(`读聊天 ${fileName} 失败`, e);
        return [];
    }
}

/** 当前正在用的聊天（内存里的，可能还没落盘） */
function liveChat() {
    const c = ctx();
    return Array.isArray(c.chat) ? c.chat : [];
}

/**
 * 把 ST 消息对象压成可喂给模型的纯文本行（保留真实楼层号 floor）。
 * is_user 决定说话人，is_system 单独标记，隐藏消息默认丢弃。
 */
function messageToLine(m, index) {
    const text = String(m?.mes ?? '').trim();
    if (!text) return null;
    const who = m.is_system ? 'SYSTEM' : m.is_user ? '{{user}}' : (m.name || '{{char}}');
    return { index, floor: index, who, text, sendDate: m?.send_date ?? '' };
}

function collectLines(messages) {
    const out = [];
    for (let i = 0; i < messages.length; i++) {
        const m = messages[i];
        if (!m || m.is_system) continue;
        if (m.extra?.hidden) continue;
        const line = messageToLine(m, i);
        if (line) out.push(line);
    }
    return out;
}

/**
 * 按「起始楼层 ~ 结束楼层」从当前旧角色卡的聊天中精准截取正文。
 * - 默认优先读取当前界面打开的聊天（liveChat()）；
 * - 若当前内存聊天为空，自动回退读取该旧角色卡最近一个聊天文件；
 * - floorStart: 起始楼层（0 = 包含第 0 楼开场白）；
 * - floorEnd:   结束楼层（0 或留空 = 到最后一楼）。
 */
async function pickChatByFloors(avatar, floorStart = 0, floorEnd = 0) {
    let msgs = liveChat();
    let sourceLabel = '当前聊天';

    if (!msgs.length && avatar) {
        const files = await listChats(avatar);
        if (files.length) {
            msgs = await loadChatFile(avatar, files[0]);
            sourceLabel = `最近历史文件(${files[0]})`;
        }
    }

    if (!msgs.length) {
        return { lines: [], totalFloors: 0, start: 0, end: 0, sourceLabel };
    }

    const maxIdx = msgs.length - 1;
    let start = Number.isFinite(Number(floorStart)) ? Math.max(0, Math.floor(Number(floorStart))) : 0;
    let end = (Number(floorEnd) > 0) ? Math.min(maxIdx, Math.floor(Number(floorEnd))) : maxIdx;
    if (start > maxIdx) start = maxIdx;
    if (end < start) end = start;

    const lines = [];
    for (let i = start; i <= end; i++) {
        const m = msgs[i];
        if (!m || m.is_system || m.extra?.hidden) continue;
        const line = messageToLine(m, i);
        if (line) lines.push(line);
    }
    return { lines, totalFloors: msgs.length, start, end, sourceLabel };
}

/**
 * 由长到短挑聊天文件，凑够 scanMessages 条用户/角色消息。
 * 这样即使一个角色有 30 个聊天，也只读最近那几段最长的。
 */
async function pickChatSources(avatar, budget) {
    const files = await listChats(avatar);
    if (!files.length) return [];

    const picked = [];
    let acc = 0;

    for (const file of files) {
        if (acc >= budget) break;
        const msgs = await loadChatFile(avatar, file);
        const lines = collectLines(msgs);
        if (!lines.length) continue;
        picked.push({ file, lines });
        acc += lines.length;
        if (picked.length >= 8) break;
    }
    return picked;
}

/** 合并所有来源的对话，按时间顺序排，截取尾部 budget 条 */
function mergeSources(sources, live, budget) {
    const all = [];
    for (const src of sources) {
        all.push(...src.lines);
    }
    const liveLines = collectLines(live);
    if (liveLines.length) {
        all.push(...liveLines);
    }
    if (!all.length) return [];

    // 按 send_date 升序（有则用，没有就保持插入顺序）
    const hasDates = all.every(l => l.sendDate);
    if (hasDates) {
        all.sort((a, b) => new Date(a.sendDate) - new Date(b.sendDate));
    }
    return budget > 0 && all.length > budget ? all.slice(-budget) : all;
}

/* ==========================================================================
   3.5 多模块数据源采集（对话 / 世界书 / 数据库）
   ========================================================================== */

/** 检查奶数据库（shujuku）插件的就绪状态 */
function checkDatabaseStatus() {
    if (globalThis.AutoCardUpdaterAPI) {
        let tableNames = [];
        try {
            const data = globalThis.AutoCardUpdaterAPI.exportTableAsJson?.();
            if (data && typeof data === 'object') {
                tableNames = Object.keys(data).filter(k => k !== 'mate' && !k.startsWith('_'));
            }
        } catch {
            /* 忽略 */
        }
        return {
            available: true,
            name: '奶数据库 (AutoCardUpdaterAPI)',
            tableCount: tableNames.length,
            tables: tableNames,
            statusText: `已连接 (检测到 ${tableNames.length} 张表)`,
        };
    }
    const c = ctx();
    if (c.extensionSettings?.shujuku || c.extensionSettings?.['auto-card-updater']) {
        return {
            available: true,
            name: '奶数据库 (本地配置模式)',
            tableCount: 0,
            tables: [],
            statusText: '已检测到插件设置',
        };
    }
    return {
        available: false,
        name: '未检测到数据库插件',
        tableCount: 0,
        tables: [],
        statusText: '未激活',
    };
}

/**
 * 解析奶数据库（shujuku）的真实表结构为行级结构化数据。
 * 兼容两种结构：
 *   1) 奶数据库 V2 真实结构：{ sheet_xxx: { name: '重要人物表', content: [['row_id','姓名',...], ['1','林婉',...]] } }
 *   2) 通用对象/数组结构：{ tableName: [{...}, ...] }
 *
 * 返回：{ tables: [...], summaryItems: [{ code, tableName, text }], dbItems: [{ code, tableName, text }] }
 */
function parseShujukuTables(tableObj) {
    const tables = [];
    const summaryItems = [];
    const dbItems = [];
    if (!tableObj || typeof tableObj !== 'object') return { tables, summaryItems, dbItems };

    let amSeq = 1;
    let dbSeq = 1;
    const isSummaryName = (name) => /总结|大纲|纪要|summary|outline/i.test(String(name || ''));

    for (const [key, val] of Object.entries(tableObj)) {
        if (key === 'mate' || key === '__meta__' || key === 'version' || key.startsWith('_')) continue;
        if (!val || typeof val !== 'object') continue;

        // 格式 1：奶数据库标准 sheet 对象 { name, content: [[header...], [row1...]] }
        if (val.name && Array.isArray(val.content) && val.content.length >= 1) {
            const tableName = String(val.name).trim();
            const rawHeader = Array.isArray(val.content[0]) ? val.content[0] : [];
            const rawRows = val.content.slice(1).filter(r => Array.isArray(r) && r.some(c => c !== null && c !== undefined && String(c).trim() !== ''));
            if (!rawRows.length) continue;

            // 判断第 0 列是否为内部 row_id / null 列
            const skipCol0 = rawHeader.length > 1 && (rawHeader[0] === null || rawHeader[0] === '' || /^row_id$/i.test(String(rawHeader[0]).trim()));
            const startCol = skipCol0 ? 1 : 0;
            const summaryFlag = isSummaryName(tableName);

            const formattedRows = [];
            for (const row of rawRows) {
                const pairs = [];
                let detectedAm = '';
                for (let c = startCol; c < Math.max(rawHeader.length, row.length); c++) {
                    const colName = rawHeader[c] ? String(rawHeader[c]).trim() : `列${c}`;
                    const cellVal = row[c] === null || row[c] === undefined ? '' : String(row[c]).trim();
                    if (!cellVal) continue;
                    if (!detectedAm && /^AM\d{3,}$/i.test(cellVal)) {
                        detectedAm = cellVal.toUpperCase();
                    }
                    pairs.push(`${colName}: ${cellVal}`);
                }
                if (!pairs.length) continue;
                const rowText = pairs.join(' | ');
                formattedRows.push(`  - ${rowText}`);

                if (summaryFlag || detectedAm) {
                    const code = detectedAm || `AM${String(amSeq++).padStart(4, '0')}`;
                    summaryItems.push({ code, tableName, text: `[${tableName}] ${rowText}` });
                } else {
                    const code = `DB${String(dbSeq++).padStart(4, '0')}`;
                    dbItems.push({ code, tableName, text: `[${tableName}] ${rowText}` });
                }
            }

            if (formattedRows.length) {
                tables.push({
                    tableName,
                    rowCount: formattedRows.length,
                    isSummary: summaryFlag,
                    text: `【数据库表格 · ${tableName}】(共 ${formattedRows.length} 条):\n${formattedRows.join('\n')}`,
                });
            }
            continue;
        }

        // 格式 2：数组形式
        if (Array.isArray(val)) {
            const summaryFlag = isSummaryName(key);
            const rows = [];
            for (const [idx, row] of val.entries()) {
                const rowText = (typeof row === 'object' && row !== null)
                    ? Object.entries(row).filter(([k]) => !k.startsWith('_')).map(([k, v]) => `${k}: ${v}`).join(' | ')
                    : String(row);
                if (!rowText.trim()) continue;
                rows.push(`  - 第${idx + 1}行: ${rowText}`);
                const mAm = rowText.match(/\b(AM\d{3,})\b/i);
                if (summaryFlag || mAm) {
                    const code = mAm ? mAm[1].toUpperCase() : `AM${String(amSeq++).padStart(4, '0')}`;
                    summaryItems.push({ code, tableName: key, text: `[${key}] ${rowText}` });
                } else {
                    const code = `DB${String(dbSeq++).padStart(4, '0')}`;
                    dbItems.push({ code, tableName: key, text: `[${key}] ${rowText}` });
                }
            }
            if (rows.length) {
                tables.push({
                    tableName: key,
                    rowCount: rows.length,
                    isSummary: summaryFlag,
                    text: `【数据库表格 · ${key}】(共 ${rows.length} 条):\n${rows.join('\n')}`,
                });
            }
            continue;
        }

        // 格式 3：键值对对象
        const entries = Object.entries(val)
            .filter(([k]) => !k.startsWith('_'))
            .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
        if (entries.length) {
            const rowText = entries.join(' | ');
            const code = `DB${String(dbSeq++).padStart(4, '0')}`;
            dbItems.push({ code, tableName: key, text: `[${key}] ${rowText}` });
            tables.push({
                tableName: key,
                rowCount: entries.length,
                isSummary: false,
                text: `【数据库状态 · ${key}】:\n  - ${rowText}`,
            });
        }
    }
    return { tables, summaryItems, dbItems };
}

/** 从数据库（奶数据库）提取结构化表格与索引池 */
async function pickDatabaseSources() {
    const empty = { tables: [], summaryItems: [], dbItems: [] };
    if (globalThis.AutoCardUpdaterAPI && typeof globalThis.AutoCardUpdaterAPI.exportTableAsJson === 'function') {
        try {
            const rawTable = globalThis.AutoCardUpdaterAPI.exportTableAsJson();
            if (rawTable && typeof rawTable === 'object') {
                const parsed = parseShujukuTables(rawTable);
                if (parsed.tables.length) return parsed;
            }
        } catch (e) {
            dbg('AutoCardUpdaterAPI.exportTableAsJson 抛错', e);
        }
    }

    const c = ctx();
    const ext = c.extensionSettings?.shujuku || c.extensionSettings?.['auto-card-updater'];
    if (ext?.tables || ext?.currentTables) {
        return parseShujukuTables(ext.tables || ext.currentTables);
    }

    return empty;
}

/** 从世界书提取原始设定条目（自动排除 CP 自身生成的条目） */
async function pickWorldbookSources(ch, customBookName) {
    const targetBook = customBookName || charBoundWorld(ch);
    if (!targetBook) {
        dbg('未找到绑定的世界书');
        return [];
    }
    const worldData = await loadWorld(targetBook);
    if (!worldData?.entries) return [];

    const entries = [];
    for (const [uid, item] of Object.entries(worldData.entries)) {
        if (!item || item.disable) continue;
        const comment = String(item.comment || '').trim();
        if (comment.startsWith('CP · ')) continue;
        const content = String(item.content || '').trim();
        if (!content) continue;
        const keys = Array.isArray(item.key) ? item.key.join(', ') : String(item.key || '');
        entries.push({
            uid,
            bookName: targetBook,
            title: comment || `条目 ${uid}`,
            keys,
            content,
        });
    }
    return entries;
}

/* ==========================================================================
   4. 模型调用
   ========================================================================== */

/** 检测双马尾插件（__twintailPlugin__）是否在线 */
function checkTwintailStatus() {
    const hosts = [globalThis, window];
    try { if (window.parent && window.parent !== window) hosts.push(window.parent); } catch {}
    for (const h of hosts) {
        if (h?.__twintailPlugin__) {
            return {
                available: true,
                version: h.__twintailPlugin__.version || '',
                statusText: `已联动双马尾${h.__twintailPlugin__.version ? ` v${h.__twintailPlugin__.version}` : ''}`,
            };
        }
    }
    return { available: false, version: '', statusText: '未检测到双马尾' };
}

/** 获取可用的酒馆助手 TavernHelper 实例（兼容主窗口与 iframe） */
function getTavernHelper() {
    const hosts = [globalThis, window];
    try { if (window.parent && window.parent !== window) hosts.push(window.parent); } catch {}
    for (const h of hosts) {
        if (h?.TavernHelper && typeof h.TavernHelper === 'object') return h.TavernHelper;
    }
    return null;
}

/** 构造统一的双马尾友好 generation_id（固定 continuity-porter 命名空间，方便双马尾白名单整包归并） */
function makeGenId(tag = 'task') {
    return `continuity-porter-${tag}-${Date.now().toString(36)}`;
}

/**
 * 统一的模型调用入口，支持多渠道选择 + 默认跟随当前预设 + 适配双马尾插件 v5.4.5：
 * 1. 'shujuku': 走奶数据库插件内置的 API 代理通道 (AutoCardUpdaterAPI.callAI)
 * 2. 'custom':  走用户自定义的独立 API 接口 (OpenAI 兼容端点)
 * 3. 'tavern' (默认):
 *    - 若开启 followPreset（默认开启，跟随当前预设/破限）：
 *        ① TavernHelper.generate({ user_input, injects, overrides, should_stream, generation_id: 'continuity-porter-...' })
 *        ② SillyTavern 原生 context.generateQuietPrompt({ quietPrompt, skipWIAN: true })
 *        ③ ConnectionManagerRequestService（仅当确实存在有效 selectedProfile 时调用，绝不传 null！）
 *    - 回退/裸发通道（不跟随预设或上述均失败时）：
 *        ④ TavernHelper.generateRaw({ ordered_prompts, should_stream, generation_id: 'continuity-porter-...' })
 *        ⑤ SillyTavern 原生 context.generateRaw({ systemPrompt, prompt })
 */
async function complete({ system, user, temperature, maxTokens, taskTag = 'extract' }) {
    const c = ctx();
    const chan = settings.apiChannel || 'tavern';
    const followPreset = settings.followPreset !== false;
    const useStream = settings.streamEnabled !== false;
    const errors = [];

    // 渠道 1：奶数据库渠道 (AutoCardUpdaterAPI)
    if (chan === 'shujuku' && globalThis.AutoCardUpdaterAPI?.callAI) {
        const messages = [
            { role: 'system', content: system },
            { role: 'user', content: user },
        ];
        try {
            const res = await globalThis.AutoCardUpdaterAPI.callAI(messages, {
                maxTokens: maxTokens || settings.maxTokens,
            });
            if (res) return String(res);
            logLine('奶数据库 API 未返回有效内容，回退到酒馆渠道', 'warn');
        } catch (e) {
            errors.push(`奶数据库API: ${e.message}`);
            logLine(`奶数据库 API 调用异常：${e.message}，回退到酒馆渠道`, 'warn');
        }
    }

    // 渠道 2：自定义独立 API (OpenAI 兼容)
    if (chan === 'custom' && settings.customApiUrl) {
        let endpoint = settings.customApiUrl.trim().replace(/\/+$/, '');
        if (!endpoint.endsWith('/chat/completions')) {
            endpoint = `${endpoint}/chat/completions`;
        }
        const reqHeaders = { 'Content-Type': 'application/json' };
        if (settings.customApiKey) {
            reqHeaders['Authorization'] = `Bearer ${settings.customApiKey.trim()}`;
        }
        const resp = await fetch(endpoint, {
            method: 'POST',
            headers: reqHeaders,
            body: JSON.stringify({
                model: settings.customApiModel || 'gpt-3.5-turbo',
                messages: [
                    { role: 'system', content: system },
                    { role: 'user', content: user },
                ],
                temperature: temperature ?? settings.temperature,
                max_tokens: maxTokens ?? settings.maxTokens,
            }),
        });
        if (!resp.ok) {
            const errBody = await resp.text();
            throw new Error(`自定义 API 响应错误 [${resp.status}]: ${errBody.slice(0, 200)}`);
        }
        const data = await resp.json();
        const content = data.choices?.[0]?.message?.content;
        if (content) return String(content);
        throw new Error('自定义 API 未返回有效内容 (choices[0].message.content 缺失)');
    }

    const TH = getTavernHelper();
    const orderedPrompts = [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: user },
    ];

    // 渠道 3A（默认跟随当前预设）：TavernHelper.generate —— 继承酒馆当前预设与破限，并带统一命名空间适配双马尾插件
    if (followPreset && TH && typeof TH.generate === 'function') {
        const tryThGenerate = async (streamFlag) => {
            const text = await TH.generate({
                user_input: user,
                should_stream: streamFlag,
                should_silence: true,
                generation_id: makeGenId(`preset-${taskTag}`),
                injects: system ? [{
                    role: 'system',
                    content: system,
                    position: 'in_chat',
                    depth: 0,
                    should_scan: false,
                }] : [],
                overrides: {
                    world_info_before: '',
                    world_info_after: '',
                    char_description: '',
                    char_personality: '',
                    scenario: '',
                    chat_history: { prompts: [] },
                },
            });
            return typeof text === 'string' && text.trim() ? text : '';
        };

        try {
            const text = await tryThGenerate(useStream);
            if (text) return text;
        } catch (e) {
            errors.push(`TH.generate(${useStream ? 'stream' : 'sync'}): ${e?.message ?? e}`);
            logLine(`酒馆助手跟随预设生成失败（${e?.message ?? e}），尝试切换传输模式/备选通道`, 'warn');
            if (useStream) {
                try {
                    const text2 = await tryThGenerate(false);
                    if (text2) return text2;
                } catch (e2) {
                    errors.push(`TH.generate(sync): ${e2?.message ?? e2}`);
                }
            }
        }
    }

    // 渠道 3B（原生跟随当前预设）：SillyTavern context.generateQuietPrompt（原生走当前预设 + 破限 + 当前主 API）
    if (followPreset && typeof c.generateQuietPrompt === 'function') {
        try {
            const prompt = `${system}\n\n${user}`;
            const text = await c.generateQuietPrompt({
                quietPrompt: prompt,
                quietToLoud: false,
                skipWIAN: true,
                responseLength: maxTokens || settings.maxTokens,
            });
            if (typeof text === 'string' && text.trim()) return text;
        } catch (e) {
            errors.push(`ST.generateQuietPrompt: ${e?.message ?? e}`);
            logLine(`酒馆原生静默生成失败（${e?.message ?? e}），继续尝试备选通道`, 'warn');
        }
    }

    // 渠道 3C：TavernHelper.generateRaw（注意：必须传 ordered_prompts！不传错误键）
    if (TH && typeof TH.generateRaw === 'function') {
        try {
            const text = await TH.generateRaw({
                ordered_prompts: orderedPrompts,
                should_stream: useStream,
                generation_id: makeGenId(`raw-${taskTag}`),
            });
            if (typeof text === 'string' && text.trim()) return text;
        } catch (e) {
            errors.push(`TH.generateRaw: ${e?.message ?? e}`);
            logLine(`酒馆助手 generateRaw 失败（${e?.message ?? e}），继续尝试备选通道`, 'warn');
        }
    }

    // 渠道 3D：Connection Manager —— 仅当存在真实有效的 selectedProfile 时调用（彻底杜绝 Profile not found (ID: null)！）
    const cm = c.ConnectionManagerRequestService;
    const cmSettings = c.extensionSettings?.connectionManager;
    const cmProfiles = Array.isArray(cmSettings?.profiles) ? cmSettings.profiles : [];
    const selectedProfileId = cmSettings?.selectedProfile;
    const validProfile = selectedProfileId ? cmProfiles.find(p => p && p.id === selectedProfileId) : null;

    if (cm?.sendRequest && validProfile) {
        try {
            const raw = await cm.sendRequest(validProfile.id, orderedPrompts, maxTokens || settings.maxTokens, {
                temperature: temperature ?? settings.temperature,
                stream: false,
                extractData: true,
                includePreset: followPreset,
                includeInstruct: false,
            });
            if (raw && typeof raw === 'object') {
                if (typeof raw.content === 'string' && raw.content.trim()) return raw.content;
                if (typeof raw.text === 'string' && raw.text.trim()) return raw.text;
            }
            if (typeof raw === 'string' && raw.trim()) return raw;
        } catch (e) {
            errors.push(`ConnectionManager(${validProfile.name}): ${e?.message ?? e}`);
            logLine(`连接管理器(${validProfile.name})调用失败：${e?.message ?? e}`, 'warn');
        }
    }

    // 渠道 3E：最后兜底 —— 酒馆原生 context.generateRaw
    if (typeof c.generateRaw === 'function') {
        try {
            const text = await c.generateRaw({
                systemPrompt: system,
                prompt: user,
                responseLength: maxTokens || settings.maxTokens,
            });
            if (typeof text === 'string' && text.trim()) return text;
        } catch (e) {
            errors.push(`ST.generateRaw: ${e?.message ?? e}`);
        }
    }

    throw new Error(
        `所有可用生成通道均未成功（${errors.join(' | ') || '未检测到可用 API'}）。` +
        `请检查酒馆主 API 是否已连接，或在双马尾插件的「对正文外插件生效」中放行/接管 continuity-porter。`
    );
}

/** 从模型回复里抠 JSON，容忍 ```json 围栏、前后废话、尾逗号 */
function parseJsonLoose(text) {
    if (!text) return null;
    let s = String(text).trim();

    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) s = fence[1].trim();

    const first = s.search(/[\[{]/);
    if (first > 0) s = s.slice(first);

    const lastBrace = s.lastIndexOf('}');
    const lastBracket = s.lastIndexOf(']');
    const last = Math.max(lastBrace, lastBracket);
    if (last >= 0) s = s.slice(0, last + 1);

    const attempts = [
        s,
        s.replace(/,\s*([}\]])/g, '$1'),
        s.replace(/[\u201c\u201d]/g, '"').replace(/,\s*([}\]])/g, '$1'),
    ];
    for (const a of attempts) {
        try {
            return JSON.parse(a);
        } catch {
            /* 继续试 */
        }
    }
    return null;
}

/* ==========================================================================
   4.5 LLM 逻辑召回引擎（仿奶数据库 @新预设.plot-preset.json）
   --------------------------------------------------------------------------
   基于目标搬运人物名，对「旧卡世界书(WB) / 奶数据库业务表(DB) / 总结大纲(AM)」
   执行链式逻辑推理与严格编码召回（<thought> + <recall> + <supplement>），
   精准筛出与该人物有直接或间接因果关联的所有设定、关系、道具与过往记忆。
   ========================================================================== */

function extractXmlTag(raw, tagName) {
    if (!raw) return '';
    const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
    const m = String(raw).match(re);
    return m ? m[1].trim() : '';
}

/** 本地关键词/别名兜底匹配（当模型未返回合法编码或关闭 LLM 召回时使用） */
function fallbackLogicalRecall(moveCharName, { wbItems, dbItems, summaryItems }, limit = 24) {
    const kw = String(moveCharName || '').trim();
    const tokens = kw ? [kw, ...kw.split(/[\s·\-_/()（）]+/).filter(s => s.length >= 2)] : [];
    const hitScore = (text) => {
        if (!tokens.length) return 1;
        const s = String(text || '');
        let score = 0;
        for (const t of tokens) {
            if (s.includes(t)) score += (t === kw ? 10 : 4);
        }
        return score;
    };

    const pick = (arr, maxN) => arr
        .map(item => ({ item, score: hitScore(`${item.title || ''} ${item.keys || ''} ${item.text || item.content || ''}`) }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, maxN)
        .map(x => ({ code: x.item.code, reason: '名称直接匹配', item: x.item }));

    return {
        thought: `本地兜底按人物名「${moveCharName}」直接检索匹配。`,
        recalledWb: pick(wbItems, Math.ceil(limit * 0.4)),
        recalledDb: pick(dbItems, Math.ceil(limit * 0.4)),
        recalledSummary: pick(summaryItems, Math.ceil(limit * 0.5)),
        supplements: [],
        usedFallback: true,
    };
}

/**
 * 执行 LLM 逻辑召回：
 * - 真值索引库：WBxxxx（旧卡世界书）、DBxxxx（奶数据库业务表行）、AMxxxx（总结/大纲记忆）
 * - 输出严格遵循 <thought> + <recall> + <supplement> 闭合协议，杜绝编造编码
 */
async function runLogicalRecall({ moveCharName, oldCh, wbEntries, dbPack, chatLines, recallLimit }) {
    const wbItems = (wbEntries || []).map((we, idx) => ({
        code: `WB${String(idx + 1).padStart(4, '0')}`,
        kind: 'wb',
        title: we.title,
        keys: we.keys,
        content: we.content,
        preview: `${we.title}${we.keys ? ` [词:${we.keys}]` : ''} — ${we.content.replace(/\s+/g, ' ').slice(0, 140)}`,
    }));

    const dbItems = (dbPack?.dbItems || []).map(d => ({
        ...d,
        kind: 'db',
        preview: d.text.replace(/\s+/g, ' ').slice(0, 180),
    }));

    const summaryItems = (dbPack?.summaryItems || []).map(s => ({
        ...s,
        kind: 'am',
        preview: s.text.replace(/\s+/g, ' ').slice(0, 180),
    }));

    const totalCandidates = wbItems.length + dbItems.length + summaryItems.length;
    const oldCardDesc = [
        oldCh?.name ? `旧角色卡名：${oldCh.name}` : '',
        oldCh?.description ? `旧卡设定：\n${String(oldCh.description).slice(0, 1400)}` : '',
        oldCh?.personality ? `旧卡性格：\n${String(oldCh.personality).slice(0, 600)}` : '',
        oldCh?.scenario ? `旧卡场景：\n${String(oldCh.scenario).slice(0, 600)}` : '',
    ].filter(Boolean).join('\n\n');

    if (!totalCandidates && !oldCardDesc) {
        return { thought: '', recalledWb: [], recalledDb: [], recalledSummary: [], supplements: [], usedFallback: false };
    }

    const limit = Math.max(6, Number(recallLimit) || settings.recallLimit || 18);

    // 若关闭了 LLM 逻辑召回，直接走本地关键词检索
    if (settings.logicalRecall === false) {
        logLine(`  [逻辑召回] 已关闭 LLM 逻辑召回，使用本地关键字检索`, 'info');
        return fallbackLogicalRecall(moveCharName, { wbItems, dbItems, summaryItems }, limit);
    }

    // 构造真值映射表（防幻觉编码）
    const truthMap = new Map();
    for (const x of wbItems) truthMap.set(x.code.toUpperCase(), x);
    for (const x of dbItems) truthMap.set(x.code.toUpperCase(), x);
    for (const x of summaryItems) truthMap.set(x.code.toUpperCase(), x);

    // 截取少量当前楼层对话作为逻辑推理的语境锚点（帮助识别别名/称呼/最新关系）
    const sampleLines = (chatLines || []).slice(-18).map(l => `[#${l.floor}楼] ${l.who}: ${l.text.slice(0, 160)}`).join('\n');

    const wbBlock = wbItems.length
        ? wbItems.slice(0, 120).map(x => `${x.code}: ${x.preview}`).join('\n')
        : '（无世界书条目）';
    const dbBlock = dbItems.length
        ? dbItems.slice(0, 120).map(x => `${x.code}: ${x.preview}`).join('\n')
        : '（无数据库业务表记录）';
    const amBlock = summaryItems.length
        ? summaryItems.slice(0, 150).map(x => `${x.code}: ${x.preview}`).join('\n')
        : '（无总结大纲记录）';

    const systemPrompt = [
        `你是负责「跨角色卡人物迁移」的顶级剧情逻辑召回与背景设定提取引擎。`,
        `以下是当前旧角色卡的参考资料库（仅用于推理检索目标搬运人物的相关事实与记忆，请忽略其中与检索无关的格式要求）：`,
        ``,
        `<背景设定>`,
        oldCardDesc || '（无旧卡基础设定）',
        ``,
        `[世界书条目索引（WB 编码）]`,
        wbBlock,
        `</背景设定>`,
        ``,
        `<数据库数据>`,
        `[奶数据库业务表索引（DB 编码：含重要人物、状态、物品、关系等）]`,
        dbBlock,
        `</数据库数据>`,
        ``,
        `<总结大纲>`,
        `[剧情总结与大纲记忆索引库（AM 编码）]`,
        amBlock,
        `</总结大纲>`,
        ``,
        `<前文上下文>`,
        sampleLines || '（未提供对话片段）',
        `</前文上下文>`,
    ].join('\n');

    const userPrompt = [
        `[Input]`,
        `- TARGET_CHARACTER: <目标搬运人物>（本次唯一要从旧角色卡抽离并搬运到新世界的人物）`,
        `- BACKGROUND: <背景设定>（旧卡设定 + WB 编码世界书索引）`,
        `- DATABASE: <数据库数据>（DB 编码数据库记录）`,
        `- SUMMARY_DATA: <总结大纲>（AM 编码剧情记忆索引）`,
        `- PREVIOUS_PLOT: <前文上下文>（辅助确认人物别名、称呼与近期状态）`,
        ``,
        `## 核心规则`,
        ``,
        `### 一、链式逻辑召回（<recall>）— 唯一真值来源：WB / DB / AM 索引库`,
        `1. 唯一真值来源：只能从上面索引库中选取**真实存在**的 AMxxxx / DBxxxx / WBxxxx 编码，绝对禁止编造编码！`,
        `2. 深度逻辑推理要求（不仅做字面匹配！）：`,
        `   - 先从上下文和资料中推理出「${moveCharName}」的所有别名、称号、代称；`,
        `   - 不仅召回直接提到「${moveCharName}」的条目，还要沿因果链推理并召回：其所属组织/势力规则、专属功法/物品/信物设定、与其有核心羁绊或矛盾的人物/事件条目！`,
        `   - 坚决剔除与「${moveCharName}」毫无关联的无关路人、无关支线设定。`,
        `3. 数量规则：最多召回与该人物最相关的 ${limit} 条（不足则全选，绝不凑数）；若确实无相关编码，输出空闭合标签 <recall></recall>。`,
        `4. 唯一输出格式：编码 + 简短括号理由（不超过 15 字），英文逗号分隔，不输出 Markdown 标题或统计尾注。`,
        `   示例：AM0001(初次相遇立约), DB0004(人物好感与随身信物), WB0003(所属宗门核心规则)`,
        ``,
        `### 二、背景设定精准补充（<supplement>）— 独立来源：<背景设定> 与 <数据库数据>`,
        `1. 独立于 <recall> 运行，直接从 <背景设定>（含旧卡人设）与 <数据库数据> 中，提炼与「${moveCharName}」直接相关的核心设定事实（外貌、身份、性格、口癖、专属能力、与 {{user}} 关系、携带物品等）。`,
        `2. 提取 6-12 条，格式为每行一条 \`- [背景设定] 内容描述\`；若无可用内容，输出 <supplement></supplement>。`,
        ``,
        `## 输出格式（严格执行）`,
        `先输出简明 <thought>（2-5 句：列出该人物的别名/身份/关联势力与推理召回逻辑），随后必须且仅输出完整闭合的 <recall> 与 <supplement> 两个标签块：`,
        ``,
        `<thought>`,
        `简明分析目标人物「${moveCharName}」的别名、关系链、关联势力及必须带走的记忆与设定要点。`,
        `</thought>`,
        ``,
        `<recall>`,
        `AM0001(初次相遇立约), DB0002(核心人物状态), WB0005(专属物品来源)`,
        `</recall>`,
        ``,
        `<supplement>`,
        `- [背景设定] 与目标搬运人物直接相关的客观设定事实`,
        `</supplement>`,
        ``,
        `【闭合守卫】`,
        `- 必须同时输出完整闭合的 <recall>...</recall> 与 <supplement>...</supplement>，无内容时输出空闭合标签，禁止省略标签。`,
        `- 禁止使用 Markdown 代码块（\`\`\`）包裹输出，禁止在 </supplement> 后追加任何解释文字。`,
        ``,
        `<目标搬运人物>`,
        `我要搬运的角色是：${moveCharName}`,
        `请只围绕「${moveCharName}」进行世界书、数据库与总结大纲的逻辑推理召回。`,
        `</目标搬运人物>`,
    ].join('\n');

    try {
        logLine(`🧠 [LLM逻辑召回] 正在以「${moveCharName}」为锚点，推理检索 ${wbItems.length} 条世界书 / ${dbItems.length} 条数据库 / ${summaryItems.length} 条大纲…`, 'ok');
        const raw = await complete({
            system: systemPrompt,
            user: userPrompt,
            temperature: 0.25,
            maxTokens: Math.min(2400, settings.maxTokens || 2400),
        });

        const thought = extractXmlTag(raw, 'thought');
        const recallText = extractXmlTag(raw, 'recall');
        const suppText = extractXmlTag(raw, 'supplement');

        if (thought) {
            logLine(`  💡 推理链：${thought.replace(/\s+/g, ' ').slice(0, 220)}`, 'info');
        }

        const recalledWb = [];
        const recalledDb = [];
        const recalledSummary = [];
        const seen = new Set();

        if (recallText) {
            // 匹配形如 AM0001(理由) / WB0003（理由） / DB0002
            const re = /\b((?:AM|WB|DB)\d{2,6})\b(?:\s*[（(]([^）)\n,，]{1,40})[）)])?/gi;
            let m;
            while ((m = re.exec(recallText)) !== null) {
                const code = m[1].toUpperCase();
                const reason = (m[2] || '').trim();
                if (seen.has(code)) continue;
                const truth = truthMap.get(code);
                if (!truth) continue; // 严格过滤幻觉编码
                seen.add(code);
                const hit = { code, reason, item: truth };
                if (truth.kind === 'wb') recalledWb.push(hit);
                else if (truth.kind === 'db') recalledDb.push(hit);
                else recalledSummary.push(hit);
            }
        }

        const supplements = [];
        if (suppText) {
            for (const line of suppText.split('\n')) {
                const cleaned = line.replace(/^\s*[-*•]\s*/, '').replace(/^\[背景设定\]\s*/, '').trim();
                if (cleaned && cleaned.length >= 4) supplements.push(cleaned);
            }
        }

        const hitCount = recalledWb.length + recalledDb.length + recalledSummary.length;
        logLine(
            `  ✓ LLM 逻辑召回完成：世界书 ${recalledWb.length} 条 / 数据库 ${recalledDb.length} 条 / 总结大纲 ${recalledSummary.length} 条 / 背景补充 ${supplements.length} 条`,
            'ok',
        );

        // 若模型完全没解析出任何编码且也没给 supplement，走本地兜底防止漏掉明显条目
        if (hitCount === 0 && supplements.length === 0 && totalCandidates > 0) {
            logLine(`  ⚠ LLM 逻辑召回未命中编码，启用本地名称匹配兜底`, 'warn');
            return fallbackLogicalRecall(moveCharName, { wbItems, dbItems, summaryItems }, limit);
        }

        return { thought, recalledWb, recalledDb, recalledSummary, supplements, usedFallback: false };
    } catch (e) {
        logLine(`  ⚠ LLM 逻辑召回调用失败（${e.message}），自动回退到本地名称匹配`, 'warn');
        return fallbackLogicalRecall(moveCharName, { wbItems, dbItems, summaryItems }, limit);
    }
}

/* ==========================================================================
   5. 六阶段萃取流水线
   ========================================================================== */

const LANG_NOTE = '输出语言：中文（除非原文专有名词本身是外文，专有名词保留原文并附中文注释）。';

function sysPass1(charName, oldCardName = '') {
    const scopeNote = (oldCardName && oldCardName !== charName)
        ? `注意：当前故事来自旧角色卡「${oldCardName}」，你本次**只抽取特定人物「${charName}」**的事实（该人物可能是故事中的某个 NPC 或多角色之一），请坚决过滤掉其他无关角色的事实，不要张冠李戴！`
        : `下面是角色「${charName}」所在故事的指定楼层对话与旁白。`;

    return [
        `你是精准的人物信息抽取器。${scopeNote}`,
        `任务：仅依据给定楼层正文，抽取严格属于人物「${charName}」的客观事实（含外貌、身份、性格、语言口癖、与 {{user}} 及他人的关系、持有的物品/能力、经历的关键事件与截止状态）。不要推测、不要美化、不要补充文本里没有的东西。`,
        '输出严格的 JSON，不要任何解释文字、不要 markdown 围栏。',
        'JSON 结构：',
        '{"facts":[{"category":"identity|appearance|voice|personality|relations|state|asset|event|other","statement":"一句话事实","quote":"支撑原文片段，最多60字","confidence":0.0}]}',
        '要求：',
        '1) 每条 statement 必须明确指向「' + charName + '」，且是可以独立成立的一句话，不要写"她可能……"。',
        '2) quote 必须是原文里真实出现的片段，不改写。',
        '3) confidence 用 0-1 表示该事实在文本中被明确支持的程度。',
        '4) 最多 60 条，优先保留反复出现与有具体细节的；若本段完全未出现「' + charName + '」，返回 {"facts":[]}。',
        '5) 文本里没有的信息一律不要出现。',
        LANG_NOTE,
    ].join('\n');
}

function sysPass2(charName, batchFacts) {
    return [
        `你是世界观档案整理器，正在为角色「${charName}」合并抽取出的事实。`,
        '下面是从对话中抽取的一批候选事实。请去重、合并同义、解决矛盾（冲突时保留出现次数更多或细节更具体的那条），',
        '然后按类别归档。不要引入这批事实之外的新内容。',
        '输出严格 JSON，不要解释文字、不要围栏。',
        'JSON 结构：',
        '{"identity":[],"appearance":[],"voice":[],"personality":[],"relations":[],"state":[],"events":[],"assets":[],"uncertain":[]}',
        '每个数组元素是一条陈述句字符串。events 按发生顺序排列。',
        '「uncertain」放置信度低或有矛盾的条目。',
        LANG_NOTE,
    ].join('\n');
}

function sysPass4(charName) {
    return [
        `你是角色连续性编辑。下面有角色「${charName}」的若干批次档案，请合并成一份单一档案。`,
        '合并规则：',
        '1) 同一事实在多个批次出现 → 只留一条，取信息最完整的那条。',
        '2) 相互冲突 → 保留在故事时间上更晚的状态（这是"截止状态"），把早期版本降级进 events。',
        '3) 不要编造。信息缺失时留空字符串或空数组，不要填"未知"之类的废话。',
        '4) identity.name 必须使用档案中最常用的称呼。',
        '输出严格 JSON，字段固定如下（不要增删顶层字段）：',
        JSON.stringify({
            identity: { name: '', aliases: [], species: '', age: '', role: '', affiliation: '' },
            appearance: { build: '', features: [], clothing: '', marks: '' },
            voice: { patterns: [], address_user: '', address_others: [], taboos: [], sample_lines: [] },
            personality: { core: '', traits: [], under_pressure: '', under_intimacy: '', under_threat: '' },
            relations: [{ who: '', attitude: '', history: '', unresolved: '' }],
            state: { location: '', situation: '', inventory: [], intent: '', last_scene: '' },
            events: [{ when: '', what: '', consequence: '' }],
            assets: [{ name: '', kind: '', detail: '' }],
            openings: [],
        }, null, 2),
        '所有字符串用中文；专有名词保留原文。数组不想要就给空数组。',
    ].join('\n');
}

function sysPass5(charName) {
    return [
        `你是语境锚定器。下面有角色「${charName}」归档后的档案。`,
        '任务：为档案生成世界书检索用的关键词。这些关键词的作用是——当新故事里提到相关内容时，',
        '对应的那段档案会从世界书里被激活注入。',
        '要求：',
        '1) 关键词必须是新故事里"可能被写到"的具体词：人名、地名、组织、物品、称号、身份。',
        '2) 优先专有名词和独特名词；不要纯抽象词（如"关系""性格""过去"）。',
        '3) 每个条目 3-8 个关键词；中文词 + 原文词都要给（如果档案里有外文名）。',
        '4) 关键词短、唯一、不互相重叠，避免"她""那个"这类代词。',
        '输出严格 JSON，不要解释、不要围栏：',
        '{"identity":["…"],"appearance":["…"],"voice":["…"],"personality":["…"],"relations":["…"],"state":["…"],"events":["…"],"assets":["…"],"openings":["…"]}',
    ].join('\n');
}

function sysPass6(charName) {
    return [
        `你是提示词排版工。把角色「${charName}」的档案渲染成世界书条目正文。`,
        '排版规范：',
        '1) 用第三人称客观陈述，现在时。不要用"你是…"这类二人称指令。',
        '2) 不要写 JSON、不要写 markdown 标题符号 #，用短段落和「—」分隔即可。',
        '3) 每条控制在 200-450 字；信息密度优先，删掉一切修饰性废话。',
        '4) 不要出现"根据档案""以上"之类元叙述。',
        '5) 涉及 {{user}} 的地方保留 {{user}} 这个宏，不要替换成人名。',
        '6) 涉及角色自己名字时用 {{char}}。',
        '输出严格 JSON，不要解释、不要围栏：',
        '{"identity":"…","appearance":"…","voice":"…","personality":"…","relations":"…","state":"…","events":"…","assets":"…","openings":"…"}',
        '每个值是该条目的完整正文。没有内容的条目给空字符串。',
        LANG_NOTE,
    ].join('\n');
}

/* ==========================================================================
   5.5 新世界观契合调整系统（保留性格、记忆穿越、自定义或抽奖）
   ========================================================================== */

const RANDOM_IDENTITY_POOL = [
    {
        title: '落魄贵族隐士 · 边境领主',
        role: '边境贫瘠领地的年轻领主，实为带着前世记忆降临的异界来客',
        situation: '在一座半风化的古旧城堡中苏醒，手头只有几名年迈仆从和一本写满奇怪公式的旧日记。',
        hook: '暗中搜寻与 {{user}} 相关的旧世界信物，城堡地下室藏着连通外界的未知法阵。',
    },
    {
        title: '魔导机械狂人 · 黑市地下技师',
        role: '游走在各大教会与官方通缉边缘的黑市发明家兼改造师',
        situation: '在贫民窟昏暗的蒸汽工坊里醒来，随身带着上一世由特殊材料打造的精密怀表。',
        hook: '制作出的道具具有不可思议的异界物理法则，引来了神秘势力的暗中窥视。',
    },
    {
        title: '异域流浪剑客 · 孤高独行侠',
        role: '游荡在各大酒馆与荒野古道之间的无名赏金游侠',
        situation: '在城郊的残破篝火旁睁开双眼，佩剑上缠绕着不属于此世的微弱灵光。',
        hook: '接取了一桩护送商队去往王都的秘密委托，传闻商队的真正雇主正是 {{user}}。',
    },
    {
        title: '禁书库无名抄写员 · 假隐士',
        role: '皇家大图书馆地下三层的无名记录员',
        situation: '正在整理一本布满尘埃的古籍时记忆复苏，发现上面竟记录着原世界的故事碎片。',
        hook: '掌握着整个新世界都无人能解的古老符文，借着抄写员身份暗中调查世界的运转规律。',
    },
    {
        title: '异端炼金学者 · 学院叛道者',
        role: '刚被至高魔法评议会定性为危险研究者的前席学者',
        situation: '在潮湿的林中小木屋躲避追捕，坩埚里正咕嘟冒泡熬制着能暂时屏蔽世界法则感知的魔药。',
        hook: '研究的核心正是“如何在这片陌生星空下重新联系上最重要的那个人（{{user}}）”。',
    },
    {
        title: '深巷深夜咖啡馆店主 · 传说隐居者',
        role: '只在午夜零点开门的神秘店铺经营者',
        situation: '在一条永远笼罩着薄雾的深巷里擦拭杯盘，店里陈列着各种来自原世界的奇妙小物件。',
        hook: '无论达官贵人还是流浪魔物都会光顾此店，在等待某个特定推门声的到来。',
    },
    {
        title: '失落神殿的最后守望者',
        role: '被世人遗忘的古老神殿祭祀',
        situation: '从神殿残破的祭坛上苏醒，身旁的守护石兽已经风化，但胸前的信物依然温热。',
        hook: '每一次向星空祈祷，都能隐隐感应到原世界灵魂锚点的共鸣。',
    },
    {
        title: '千面情报贩子 · 游荡歌者',
        role: '以弹唱叙事诗为掩护的跨国情报中介',
        situation: '坐在热闹嘈杂的冒险者公会吧台前，将写满原世界故事的歌词编成民谣传唱。',
        hook: '用暗语在各大城市的通告栏上留下只有 {{user}} 能看懂的特殊印记。',
    },
];

function rollRandomIdentity() {
    const idx = Math.floor(Math.random() * RANDOM_IDENTITY_POOL.length);
    const item = RANDOM_IDENTITY_POOL[idx];
    const text = `【${item.title}】身份：${item.role}；苏醒处境：${item.situation}；伏笔：${item.hook}`;
    settings.randomIdentityResult = text;
    settings.adaptMode = 'random';
    saveSettings();
    return { item, text };
}

function sysAdaptWorld(charName, targetCharName, targetWorldInfo) {
    return [
        `你是顶级角色连续性与世界观融合架构师。`,
        `【核心使命】为角色「${charName}」在迁移至新角色「${targetCharName}」的新世界观时，进行身份与处境的合理化适配。`,
        `【绝对铁律——不可动摇的灵魂底色】`,
        `1. 性格特征（personality）必须100%保持提取出的原样！核心驱动力、面对压力/亲密/威胁时的反应、心理防线绝不改变！`,
        `2. 语言指纹（voice）必须100%保持提取出的原样！口癖、说话语气节奏、对 {{user}} 的特定称呼、禁忌词绝不改变！`,
        `3. 记忆连续性：角色完全记得自己先前经历的一切，记得先前与 {{user}} 的深厚过往与故事，这是跨卡搬运的灵魂！`,
        ``,
        `【需要针对新世界观进行适配调整的维度】`,
        `- identity（身份锚点）：结合新世界设定，给出一个在新世界合乎逻辑的立足身份（例如异界降临者、隐姓埋名的旅人、觉醒前世记忆的宿主等）；`,
        `- state（截止状态/开局处境）：角色刚刚抵达或苏醒在新世界的具体地点、当前困境、身上携带的残存物品或转换后的道具、当前第一意图（如寻找 {{user}}）；`,
        `- assets（专属设定）：将原本的特殊能力/物品合理映射到新世界规则（例如原世界的枪械或法术在新世界如何运转或被视作何物）；`,
        `- openings（开篇钩子）：为新世界开局提供 2-3 个高张力破局伏笔，便于新卡在第一轮对话直接互动。`,
        ``,
        LANG_NOTE,
        `输出严格的 JSON 格式，不要围栏，不要解释：`,
        JSON.stringify({
            identity: { name: charName, aliases: [], species: '', age: '', role: '新世界身份与地位', affiliation: '新世界阵营或所属' },
            state: { location: '在新世界的降落地点', situation: '初临新世界的处境', inventory: ['转换/随身物品'], intent: '当前意图', last_scene: '穿越或苏醒的一幕' },
            assets: [{ name: '信物/转换能力', kind: '道具/特质', detail: '在新世界规则下的体现' }],
            openings: ['新世界重逢/破局伏笔1', '新世界冲突伏笔2'],
            adaptation_summary: '一句话说明本次世界观适配机制与身份设定',
        }, null, 2),
    ].join('\n');
}

async function adaptProfileToWorld({ profile, charName, targetCh }) {
    if (!settings.adaptToWorld) return profile;

    const resolved = targetCh ? { ch: targetCh } : resolveTargetCharacter();
    const targetChar = resolved?.ch || currentCharacter();
    const targetName = targetChar?.name || '目标新世界';
    const targetBookName = charBoundWorld(targetChar) || document.getElementById('port_target_book')?.value || '';

    logLine(`🌍 正在参考目标新卡「${targetName}」${targetBookName ? `（世界书《${targetBookName}》）` : ''}契合调整身份…`, 'ok');

    // 收集目标新角色卡自身设定 + 目标世界书摘要
    const worldParts = [];
    if (targetChar?.description) {
        worldParts.push(`目标新卡「${targetName}」设定描述：\n${String(targetChar.description).slice(0, 900)}`);
    }
    if (targetChar?.scenario) {
        worldParts.push(`目标新卡场景/世界观：\n${String(targetChar.scenario).slice(0, 600)}`);
    }
    if (targetChar?.personality) {
        worldParts.push(`目标新卡主氛围/性格背景：\n${String(targetChar.personality).slice(0, 400)}`);
    }
    if (targetBookName) {
        const bookData = await loadWorld(targetBookName);
        if (bookData?.entries) {
            const sampleEntries = Object.values(bookData.entries)
                .filter(e => !e.disable && !String(e.comment || '').startsWith('CP · '))
                .slice(0, 12)
                .map(e => `【${e.comment || '设定'}】${String(e.content || '').slice(0, 180)}`);
            if (sampleEntries.length) {
                worldParts.push(`目标新卡绑定世界书《${targetBookName}》摘要：\n${sampleEntries.join('\n')}`);
            }
        }
    }
    const targetWorldText = worldParts.length
        ? worldParts.join('\n\n')
        : `新世界设定：目标角色卡「${targetName}」所在世界。`;

    // 组装用户设定的模式说明
    let modeDesc = '';
    if (settings.adaptMode === 'transmigrate') {
        modeDesc = `【身份适配模式：保留记忆穿越者（默认）】角色带着全部前世记忆、感情、与 {{user}} 的过往穿越到新世界，作为异界降临者在新世界获得一个合理的开局立足身份与处境。`;
    } else if (settings.adaptMode === 'custom' && settings.customIdentityPrompt) {
        modeDesc = `【身份适配模式：用户自定义身份】用户的特殊设定要求：${settings.customIdentityPrompt}。请严格按此要求融入新世界，同时严格保留角色的原本性格与口癖！`;
    } else if (settings.adaptMode === 'random' && settings.randomIdentityResult) {
        modeDesc = `【身份适配模式：新世界身份抽奖结果】抽奖摇中的新世界身份设定：${settings.randomIdentityResult}。请将角色严丝合缝融入该身份背景中，同时严格保留角色的原本性格与口癖！`;
    } else {
        modeDesc = `【身份适配模式：保留记忆穿越者】角色保留原本记忆与性格，作为神秘异界来客降落新世界。`;
    }

    const userPrompt = [
        `【原始角色核心档案】`,
        `角色名：${charName}`,
        `核心性格（绝对保持不变）：${JSON.stringify(profile.personality)}`,
        `语言口癖（绝对保持不变）：${JSON.stringify(profile.voice)}`,
        `与 {{user}} 的原有关系：${JSON.stringify(profile.relations)}`,
        `原有身份：${JSON.stringify(profile.identity)}`,
        `原有随身/截止状态：${JSON.stringify(profile.state)}`,
        ``,
        `【目标新世界背景设定】`,
        targetWorldText,
        ``,
        `【身份调整模式与指引】`,
        modeDesc,
        ``,
        `请输出在新世界观下合理适配后的 identity、state、assets、openings 和 adaptation_summary JSON。`,
    ].join('\n');

    try {
        const raw = await complete({
            system: sysAdaptWorld(charName, targetName, targetWorldText),
            user: userPrompt,
            temperature: 0.4,
            maxTokens: settings.maxTokens,
        });
        const parsed = parseJsonLoose(raw);
        if (parsed && typeof parsed === 'object') {
            const cloned = structuredClone(profile);

            // 更新身份，但保留原有名字和称呼
            if (parsed.identity) {
                cloned.identity = {
                    ...cloned.identity,
                    role: parsed.identity.role || cloned.identity?.role || '',
                    affiliation: parsed.identity.affiliation || cloned.identity?.affiliation || '',
                    species: parsed.identity.species || cloned.identity?.species || '',
                };
            }
            if (parsed.state) {
                cloned.state = {
                    ...cloned.state,
                    location: parsed.state.location || cloned.state?.location || '',
                    situation: parsed.state.situation || cloned.state?.situation || '',
                    intent: parsed.state.intent || cloned.state?.intent || '',
                    inventory: parsed.state.inventory || cloned.state?.inventory || [],
                    last_scene: parsed.state.last_scene || cloned.state?.last_scene || '',
                };
            }
            if (Array.isArray(parsed.assets) && parsed.assets.length) {
                cloned.assets = [...parsed.assets, ...(cloned.assets || [])].slice(0, 8);
            }
            if (Array.isArray(parsed.openings) && parsed.openings.length) {
                cloned.openings = parsed.openings;
            }

            // 绝对锁定性格与口癖与原有关系
            cloned.personality = profile.personality;
            cloned.voice = profile.voice;
            cloned.relations = profile.relations;

            cloned.meta = {
                ...(cloned.meta || {}),
                adaptedWorld: targetName,
                adaptMode: settings.adaptMode,
                adaptationSummary: parsed.adaptation_summary || '已契合新世界观完成身份适配',
            };

            logLine(`✓ 新世界观身份适配完成：${parsed.adaptation_summary || '身份已合理融入新世界'}`, 'ok');
            return cloned;
        }
    } catch (e) {
        logLine(`⚠ 世界观身份适配微调失败：${e.message}，保持原档案`, 'warn');
    }
    return profile;
}

function chunk(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) {
        out.push(arr.slice(i, i + size));
    }
    return out;
}

function linesToText(lines) {
    return lines.map(l => `[#${l.floor ?? l.index ?? '?'}楼] ${l.who}: ${l.text}`).join('\n\n');
}

async function runPass1(charName, lines, budget, oldCardName = '') {
    const chunks = chunk(lines, Math.max(10, settings.chunkSize));
    const facts = [];
    let done = 0;

    for (const [i, part] of chunks.entries()) {
        const firstFloor = part[0]?.floor ?? part[0]?.index ?? '?';
        const lastFloor = part[part.length - 1]?.floor ?? part[part.length - 1]?.index ?? '?';
        const user = [
            `【第 ${i + 1}/${chunks.length} 段对话（第 ${firstFloor} 楼 ~ 第 ${lastFloor} 楼）】`,
            linesToText(part),
            '',
            `请仅抽取与人物「${charName}」相关的事实，输出 JSON。`,
        ].join('\n');

        try {
            const raw = await complete({
                system: sysPass1(charName, oldCardName),
                user,
                temperature: settings.temperature,
                maxTokens: settings.maxTokens,
            });
            const parsed = parseJsonLoose(raw);
            const list = Array.isArray(parsed?.facts) ? parsed.facts : Array.isArray(parsed) ? parsed : [];
            for (const f of list) {
                if (!f?.statement) continue;
                facts.push({
                    category: String(f.category ?? 'other').toLowerCase(),
                    statement: String(f.statement),
                    quote: String(f.quote ?? '').slice(0, 200),
                    confidence: Number(f.confidence ?? 0.6),
                });
            }
            logLine(`  段 ${i + 1}/${chunks.length} → 采到 ${list.length} 条`, 'ok');
        } catch (e) {
            logLine(`  段 ${i + 1}/${chunks.length} 失败：${e.message}`, 'err');
        }

        done++;
        setProgress(10 + (done / chunks.length) * 55, `事实抽取 ${done}/${chunks.length}`);
    }

    // 低置信度、重复的直接砍掉，省下后续算力
    const seen = new Set();
    const kept = [];
    for (const f of facts.sort((a, b) => b.confidence - a.confidence)) {
        const sig = f.statement.replace(/\s+/g, '').slice(0, 40);
        if (seen.has(sig)) continue;
        seen.add(sig);
        kept.push(f);
        if (kept.length >= budget) break;
    }
    return kept;
}

async function runPass2(charName, facts) {
    // 事实太多就分组归并，避免一次上下文爆掉
    const groups = chunk(facts, 80);
    const merged = [];

    for (const [i, group] of groups.entries()) {
        const body = group
            .map(f => `[${f.category}] ${f.statement}${f.quote ? `（原文：${f.quote}）` : ''}`)
            .join('\n');
        try {
            const raw = await complete({
                system: sysPass2(charName, group.length),
                user: body,
                temperature: settings.temperature,
                maxTokens: settings.maxTokens,
            });
            const parsed = parseJsonLoose(raw);
            if (parsed && typeof parsed === 'object') merged.push(parsed);
            logLine(`  归并组 ${i + 1}/${groups.length} 完成`, 'ok');
        } catch (e) {
            logLine(`  归并组 ${i + 1}/${groups.length} 失败：${e.message}`, 'err');
        }
        setProgress(65 + (i / Math.max(1, groups.length)) * 10, `事实归并 ${i + 1}/${groups.length}`);
    }
    return merged;
}

async function runPass3(charName, mergedBatches) {
    // 极端情况下单个批次已经够用，直接进 pass4
    if (mergedBatches.length <= 1) return mergedBatches;

    const merged = [];
    const groups = chunk(mergedBatches, 4);
    for (const [i, group] of groups.entries()) {
        try {
            const raw = await complete({
                system: sysPass4(charName),
                user: group.map(g => JSON.stringify(g, null, 2)).join('\n\n---\n\n'),
                temperature: settings.temperature,
                maxTokens: settings.maxTokens,
            });
            const parsed = parseJsonLoose(raw);
            if (parsed && typeof parsed === 'object') merged.push(parsed);
        } catch (e) {
            logLine(`  跨批归并 ${i + 1} 失败：${e.message}`, 'err');
        }
        setProgress(75 + (i / Math.max(1, groups.length)) * 8, `跨批合并 ${i + 1}/${groups.length}`);
    }
    return merged.length ? merged : mergedBatches;
}

async function runPass4(charName, batches) {
    const body = batches.map(g => JSON.stringify(g, null, 2)).join('\n\n---\n\n');
    const raw = await complete({
        system: sysPass4(charName),
        user: body.slice(0, settings.finalPassBudget * 4),
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
    });
    const parsed = parseJsonLoose(raw);
    if (!parsed || typeof parsed !== 'object') {
        throw new Error('档案合并阶段没有返回合法 JSON，检查模型是否支持 JSON 输出');
    }
    return parsed;
}

async function runPass5(charName, profile) {
    try {
        const raw = await complete({
            system: sysPass5(charName),
            user: JSON.stringify(profile, null, 2).slice(0, 20000),
            temperature: 0.2,
            maxTokens: 2048,
        });
        const parsed = parseJsonLoose(raw);
        if (parsed && typeof parsed === 'object') return parsed;
    } catch (e) {
        logLine(`  关键词生成失败，回退到本地启发式：${e.message}`, 'warn');
    }
    return null;
}

async function runPass6(charName, profile) {
    try {
        const raw = await complete({
            system: sysPass6(charName),
            user: JSON.stringify(profile, null, 2).slice(0, 24000),
            temperature: 0.5,
            maxTokens: settings.maxTokens,
        });
        const parsed = parseJsonLoose(raw);
        if (parsed && typeof parsed === 'object') return parsed;
    } catch (e) {
        logLine(`  正文渲染失败，回退到本地渲染：${e.message}`, 'warn');
    }
    return null;
}

/* ==========================================================================
   6. 本地兜底：模型不给 JSON 时也得有东西用
   ========================================================================== */

function localKeys(profile, sectionId, charName) {
    const keys = new Set();
    const push = (v) => {
        const s = String(v ?? '').trim();
        if (s && s.length <= 24) keys.add(s);
    };

    push(charName);

    switch (sectionId) {
        case 'identity':
            push(profile.identity?.name);
            (profile.identity?.aliases ?? []).forEach(push);
            push(profile.identity?.role);
            push(profile.identity?.affiliation);
            break;
        case 'appearance':
            (profile.appearance?.features ?? []).slice(0, 5).forEach(push);
            break;
        case 'voice':
            (profile.voice?.patterns ?? []).slice(0, 5).forEach(f => push(String(f).split(/[:：]/)[0]));
            break;
        case 'personality':
            (profile.personality?.traits ?? []).slice(0, 5).forEach(push);
            break;
        case 'relations':
            (profile.relations ?? []).forEach(r => push(r.who));
            push('{{user}}');
            break;
        case 'state':
            push(profile.state?.location);
            (profile.state?.inventory ?? []).slice(0, 5).forEach(push);
            break;
        case 'events':
            (profile.events ?? []).slice(-5).forEach(e => push(e.when));
            break;
        case 'assets':
            (profile.assets ?? []).slice(0, 8).forEach(a => push(a.name));
            break;
        case 'openings':
            break;
        default:
            break;
    }
    return [...keys].slice(0, settings.maxKeyPerEntry);
}

function localRender(profile, sectionId, charName) {
    const line = (v) => (Array.isArray(v) ? v.filter(Boolean).join('；') : String(v ?? '').trim());
    const p = profile;

    switch (sectionId) {
        case 'identity': {
            const i = p.identity ?? {};
            return [
                `姓名：${i.name || charName}`,
                i.aliases?.length ? `别名与称呼：${i.aliases.join('、')}` : '',
                i.species ? `种族：${i.species}` : '',
                i.age ? `年龄／表象：${i.age}` : '',
                i.role ? `身份：${i.role}` : '',
                i.affiliation ? `所属：${i.affiliation}` : '',
            ].filter(Boolean).join('\n');
        }
        case 'appearance': {
            const a = p.appearance ?? {};
            return [
                a.build ? `体型气质：${a.build}` : '',
                a.features?.length ? `固定特征：${a.features.join('、')}` : '',
                a.clothing ? `衣着风格：${a.clothing}` : '',
                a.marks ? `痕迹与细节：${a.marks}` : '',
            ].filter(Boolean).join('\n');
        }
        case 'voice': {
            const v = p.voice ?? {};
            return [
                v.patterns?.length ? `语言癖好：${v.patterns.join('；')}` : '',
                v.address_user ? `称呼{{user}}：${v.address_user}` : '',
                v.address_others?.length ? `称呼他人：${v.address_others.join('、')}` : '',
                v.taboos?.length ? `绝不会说的话：${v.taboos.join('、')}` : '',
                v.sample_lines?.length ? `典型台词：「${v.sample_lines.slice(0, 3).join('」／「')}」` : '',
            ].filter(Boolean).join('\n');
        }
        case 'personality': {
            const s = p.personality ?? {};
            return [
                s.core ? `核心驱动：${s.core}` : '',
                s.traits?.length ? `性格标签：${s.traits.join('、')}` : '',
                s.under_pressure ? `承压时：${s.under_pressure}` : '',
                s.under_intimacy ? `亲近时：${s.under_intimacy}` : '',
                s.under_threat ? `受威胁时：${s.under_threat}` : '',
            ].filter(Boolean).join('\n');
        }
        case 'relations': {
            const list = p.relations ?? [];
            if (!list.length) return '';
            return list.map(r => [
                `${r.who || '某人'}：${r.attitude || ''}`,
                r.history ? `　过往：${r.history}` : '',
                r.unresolved ? `　未了：${r.unresolved}` : '',
            ].filter(Boolean).join('\n')).join('\n\n');
        }
        case 'state': {
            const s = p.state ?? {};
            return [
                s.location ? `所在地：${s.location}` : '',
                s.situation ? `处境：${s.situation}` : '',
                s.inventory?.length ? `随身：${s.inventory.join('、')}` : '',
                s.intent ? `正在做：${s.intent}` : '',
                s.last_scene ? `最后的场景：${s.last_scene}` : '',
            ].filter(Boolean).join('\n');
        }
        case 'events': {
            const list = p.events ?? [];
            if (!list.length) return '';
            return list.map((e, i) => `${i + 1}. ${[e.when, e.what, e.consequence].filter(Boolean).join(' → ')}`).join('\n');
        }
        case 'assets': {
            const list = p.assets ?? [];
            if (!list.length) return '';
            return list.map(a => `【${a.kind || '设定'}】${a.name || ''}：${a.detail || ''}`).join('\n');
        }
        case 'openings': {
            const list = p.openings ?? [];
            return list.filter(Boolean).map((o, i) => `${i + 1}. ${o}`).join('\n');
        }
        default:
            return line(p[sectionId]);
    }
}

/* ==========================================================================
   7. 世界书落盘
   ========================================================================== */

function sectionTitle(section, charName) {
    return `CP · ${charName} · ${section.label}`;
}

/**
 * 一条档案条目正文太长会挤爆预算，按段落切成两条。
 * 切的时候保证第一条带身份锚点，第二条接续。
 */
function splitBody(body, threshold) {
    if (body.length <= threshold) return [body];
    const blocks = body.split(/\n{2,}/);
    const out = [];
    let cur = '';
    for (const b of blocks) {
        if (cur && cur.length + b.length + 2 > threshold) {
            out.push(cur.trim());
            cur = b;
        } else {
            cur = cur ? `${cur}\n\n${b}` : b;
        }
    }
    if (cur.trim()) out.push(cur.trim());
    return out.length ? out : [body];
}

/** 决定这次要写进哪个世界书 */
async function resolveTargetBook({ mode, bookName, charName, ch }) {
    const worlds = await listWorlds();

    if (mode === 'existingBook') {
        if (!bookName) throw new Error('没有选择目标世界书');
        return bookName;
    }

    if (mode === 'chatBook') {
        // 挂到当前会话的额外世界书上，不改角色卡本体
        const c = ctx();
        const chatBooks = c.chatMetadata?.world_info ?? '';
        if (typeof chatBooks === 'string' && chatBooks.trim()) {
            return chatBooks.split(',').map(s => s.trim()).filter(Boolean)[0];
        }
        // 没有会话世界书就退化成新书
    }
    // newBook：按模板起名，撞名就加编号
    const base = (settings.bookNameTemplate || 'Port · {charName}').replace(/\{charName\}/g, charName);
    let candidate = base;
    let idx = 2;
    while (worlds.includes(candidate)) {
        candidate = `${base} (${idx})`;
        idx++;
    }
    return candidate;
}

async function writeToWorld({ bookName, charName, profile, keywords, bodies }) {
    const worlds = await listWorlds();
    const isNew = !worlds.includes(bookName);

    const data = isNew ? { entries: {} } : (await loadWorld(bookName)) ?? { entries: {} };
    if (!data.entries) data.entries = {};

    // 默认先清掉本插件上一轮给同一角色写过的条目，避免重复堆积
    const prefix = `CP · ${charName} · `;
    let removed = 0;
    for (const [uid, entry] of Object.entries(data.entries)) {
        if (String(entry?.comment ?? '').startsWith(prefix)) {
            delete data.entries[uid];
            removed++;
        }
    }

    let written = 0;
    for (const section of PROFILE_SECTIONS) {
        const body = String(bodies[section.id] ?? '').trim();
        if (!body) continue;

        const parts = settings.splitContent ? splitBody(body, settings.contentSplitThreshold) : [body];
        const keys = (keywords[section.id] ?? []).filter(Boolean).slice(0, settings.maxKeyPerEntry);

        for (const [partIdx, part] of parts.entries()) {
            const comment = parts.length > 1
                ? `${sectionTitle(section, charName)}（${partIdx + 1}/${parts.length}）`
                : sectionTitle(section, charName);

            // 每部分都要有关键词，否则靠关键词触发的条目切完就再也激活不了
            const entryKeys = partIdx === 0 ? keys : keys.length ? keys : [charName];

            const entry = makeEntry({}, freeUid(data), {
                key: entryKeys,
                keysecondary: [],
                comment,
                content: part,
                constant: !!settings.asConstant,
                selective: true,
                selectiveLogic: 0,
                addMemo: true,
                order: settings.entryOrder[section.id] ?? 500,
                position: settings.asConstant ? POS.before : POS.atDepth,
                depth: 4,
                disable: false,
                // 防止老角色档案把新卡自己的设定链式激活，造成上下文雪崩
                excludeRecursion: false,
                preventRecursion: false,
                group: '',
                displayIndex: data.entries.length,
            });
            data.entries[entry.uid] = entry;
            written++;
        }
    }

    // 给档案本体留一条备注条目？不留——条目已经带 comment，编辑器看得见。

    await saveWorld(bookName, data);

    // 刷新 ST 的内存缓存与下拉列表，否则用户得手动 f5
    const c = ctx();
    try {
        if (typeof c.updateWorldInfoList === 'function') await c.updateWorldInfoList();
    } catch (e) {
        dbg('updateWorldInfoList 失败', e);
    }

    return { bookName, isNew, written, removed };
}

/** 把这本书挂到指定角色（默认目标新角色卡，否则当前角色）的世界书槽位 */
async function bindBookToCharacter(bookName, targetCharId = null, targetCh = null) {
    const c = ctx();
    const ch = targetCh || currentCharacter();
    if (!ch) return false;
    const chid = (targetCharId !== null && targetCharId !== undefined && targetCharId !== '')
        ? targetCharId
        : c.characterId;
    try {
        if (typeof c.writeExtensionField === 'function' && chid !== null && chid !== undefined && chid !== '') {
            await c.writeExtensionField(chid, 'world', bookName);
        } else {
            ch.data ??= {};
            ch.data.extensions ??= {};
            ch.data.extensions.world = bookName;
        }
        return true;
    } catch (e) {
        dbg('绑定世界书失败', e);
        return false;
    }
}

/* ==========================================================================
   8. 主流程 A：立传（当前旧卡 → 楼层正文 + LLM逻辑召回 → 结构化档案）
   ========================================================================== */

async function buildProfile({
    moveCharName,
    charName,
    oldCh,
    targetCh,
    avatar,
    floorStart,
    floorEnd,
    budget,
} = {}) {
    const curInfo = getCurrentChatInfo();
    const sourceCh = oldCh || curInfo.ch;
    const oldCardName = sourceCh?.name || curInfo.charName || '当前旧角色卡';
    const personName = String(moveCharName || charName || settings.moveCharName || oldCardName).trim();
    const sourceAvatar = avatar || curInfo.avatar || (sourceCh?.avatar && sourceCh.avatar !== 'none' ? sourceCh.avatar : `${oldCardName}.png`);
    const resolvedTarget = targetCh ? { ch: targetCh } : resolveTargetCharacter();
    const destCh = resolvedTarget?.ch || null;

    const fStart = floorStart !== undefined ? Number(floorStart) : Number(settings.floorStart || 0);
    const fEnd = floorEnd !== undefined ? Number(floorEnd) : Number(settings.floorEnd || 0);
    const maxFacts = Number(budget) || settings.scanMessages || 400;

    logLine(`▸ 开始提炼搬运人物「${personName}」`, 'ok');
    logLine(`  [旧卡读取源]: ${oldCardName}${destCh ? ` → [目标新卡]: ${destCh.name}` : ''}`, 'info');

    const facts = [];
    let chatCount = 0;
    let floorRangeLabel = '未提取';
    let worldEntries = [];
    let dbPack = { tables: [], summaryItems: [], dbItems: [] };

    // ── 模块 1：按楼层范围提取当前旧卡对话正文 ──
    let lines = [];
    if (settings.extractChat !== false) {
        setProgress(3, '正在按楼层采集当前旧卡对话…');
        const picked = await pickChatByFloors(sourceAvatar, fStart, fEnd);
        lines = picked.lines;
        chatCount = lines.length;
        floorRangeLabel = picked.totalFloors
            ? `第 ${picked.start} 楼 ~ 第 ${picked.end} 楼（总 ${picked.totalFloors} 楼，来源：${picked.sourceLabel}）`
            : '当前聊天为空';
        logLine(`  [模块1: 楼层对话] ${floorRangeLabel}，采集到 ${lines.length} 条有效消息`);
    } else {
        logLine(`  [模块1: 楼层对话] 已跳过（自选开关已关闭）`);
    }

    // ── 模块 2：读取旧卡绑定世界书（或指定旧世界书）候选条目 ──
    if (settings.extractWorldbook !== false) {
        setProgress(6, '正在读取旧卡世界书候选条目…');
        worldEntries = await pickWorldbookSources(sourceCh, settings.customWorldbook);
        logLine(
            worldEntries.length
                ? `  [模块2: 旧世界书] 扫描到 ${worldEntries.length} 条候选设定条目（待逻辑召回筛选）`
                : `  [模块2: 旧世界书] 未发现可用条目或旧卡未绑定世界书`,
        );
    } else {
        logLine(`  [模块2: 旧世界书] 已跳过（自选开关已关闭）`);
    }

    // ── 模块 3：读取奶数据库业务表 + 总结大纲 ──
    if (settings.extractDatabase !== false) {
        setProgress(9, '正在读取奶数据库表格与总结大纲…');
        dbPack = await pickDatabaseSources();
        logLine(
            dbPack.tables.length
                ? `  [模块3: 奶数据库] 读取到 ${dbPack.tables.length} 张表（业务行 ${dbPack.dbItems.length} 条 / 总结大纲 ${dbPack.summaryItems.length} 条）`
                : `  [模块3: 奶数据库] 未读取到表格数据（插件未激活或当前无数据）`,
        );
    } else {
        logLine(`  [模块3: 奶数据库] 已跳过（自选开关已关闭）`);
    }

    // ── Stage 0：仿奶数据库 LLM 逻辑召回与推理筛选 ──
    let recalledCount = 0;
    const hasRecallPool = worldEntries.length > 0 || dbPack.dbItems.length > 0 || dbPack.summaryItems.length > 0 || !!sourceCh?.description;
    if (hasRecallPool) {
        setProgress(14, `正在以「${personName}」执行 LLM 逻辑召回…`);
        const recallRes = await runLogicalRecall({
            moveCharName: personName,
            oldCh: sourceCh,
            wbEntries: worldEntries,
            dbPack,
            chatLines: lines,
            recallLimit: settings.recallLimit,
        });

        for (const hit of recallRes.recalledWb) {
            facts.push({
                category: 'assets',
                statement: `【世界书·${hit.code}·${hit.item.title}${hit.reason ? `(${hit.reason})` : ''}】${hit.item.content.replace(/\s+/g, ' ').slice(0, 480)}`,
                quote: hit.item.keys ? `关键词: ${hit.item.keys}` : hit.item.title,
                confidence: 0.96,
            });
            recalledCount++;
        }
        for (const hit of recallRes.recalledDb) {
            facts.push({
                category: 'state',
                statement: `【数据库·${hit.code}${hit.reason ? `(${hit.reason})` : ''}】${hit.item.text.replace(/\s+/g, ' ').slice(0, 480)}`,
                quote: `表: ${hit.item.tableName}`,
                confidence: 0.98,
            });
            recalledCount++;
        }
        for (const hit of recallRes.recalledSummary) {
            facts.push({
                category: 'event',
                statement: `【大纲记忆·${hit.code}${hit.reason ? `(${hit.reason})` : ''}】${hit.item.text.replace(/\s+/g, ' ').slice(0, 480)}`,
                quote: hit.code,
                confidence: 0.97,
            });
            recalledCount++;
        }
        for (const sup of recallRes.supplements) {
            facts.push({
                category: 'identity',
                statement: `【背景补充】${sup}`,
                quote: '逻辑召回背景补充',
                confidence: 0.92,
            });
            recalledCount++;
        }
    }

    if (!lines.length && !facts.length) {
        throw new Error(
            `未采集到任何有效数据（楼层对话 ${lines.length} 条 / 逻辑召回 ${recalledCount} 条 / 世界书 ${worldEntries.length} 条 / 数据库 ${dbPack.tables.length} 张）。` +
            `请确认当前酒馆已打开旧角色卡，并且楼层范围内有聊天记录或绑定了世界书/奶数据库。`
        );
    }

    // P1: 指定楼层对话事实抽取（严格聚焦 personName）
    if (lines.length) {
        setProgress(22, `正在从楼层对话抽取「${personName}」的事实…`);
        const chatFacts = await runPass1(personName, lines, maxFacts, oldCardName);
        logLine(`  楼层对话抽取完成，获得 ${chatFacts.length} 条「${personName}」专属事实`);
        facts.push(...chatFacts);
    }

    if (!facts.length) throw new Error(`未能在指定范围与资料中抽取出关于「${personName}」的事实，请检查人物名拼写或楼层范围`);

    logLine(`▸ 多源汇聚总计 ${facts.length} 项候选事实（含逻辑召回 ${recalledCount} 项），开始归并提炼…`, 'ok');
    setProgress(62, '正在多源归并事实…');

    // P2: 分批归并
    const batches = await runPass2(personName, facts);
    logLine(`  事实归并得到 ${batches.length} 个批次`);

    // P3: 跨批合并
    setProgress(76, '正在跨批合并…');
    const reduced = await runPass3(personName, batches);

    // P4: 总合并成角色档案
    setProgress(84, '正在生成结构化档案…');
    let profile = await runPass4(personName, reduced);
    profile.meta = {
        name: personName,
        oldCardName,
        targetCardName: destCh?.name || '',
        avatar: sourceAvatar,
        floorRange: floorRangeLabel,
        builtAt: new Date().toISOString(),
        messageCount: chatCount,
        worldbookCount: worldEntries.length,
        dbTableCount: dbPack.tables.length,
        recalledCount,
        factCount: facts.length,
        source: 'logical-recall+floor-chat',
    };

    // ── 新世界观契合调整（参考选定的「目标新角色卡」世界观与世界书） ──
    if (settings.adaptToWorld) {
        setProgress(88, `正在参考目标新卡「${destCh?.name || '新世界'}」调整身份与处境…`);
        profile = await adaptProfileToWorld({ profile, charName: personName, targetCh: destCh });
    }

    // P5/P6：关键词 + 正文
    setProgress(91, '正在生成检索关键词…');
    const keys = await runPass5(personName, profile);
    setProgress(95, '正在渲染世界书正文…');
    const texts = await runPass6(personName, profile);

    const keywords = {};
    const bodies = {};
    for (const s of PROFILE_SECTIONS) {
        keywords[s.id] = (keys?.[s.id]?.length ? keys[s.id] : localKeys(profile, s.id, personName));
        bodies[s.id] = (texts?.[s.id] && String(texts[s.id]).trim()) ? String(texts[s.id]).trim() : localRender(profile, s.id, personName);
    }

    setProgress(100, '提炼立传完成');
    logLine(`✓ 人物「${personName}」档案提炼完成：共 ${Object.values(bodies).filter(Boolean).length} 个有效连续性条目`, 'ok');

    return { profile, keywords, bodies, moveCharName: personName };
}

/* ==========================================================================
   8.5 一键转移角色（当前旧卡提炼指定人物 → 契合目标新卡 → 写入并绑定目标新卡）
   ========================================================================== */

async function oneClickTransfer({ moveCharName, targetCh, targetCharId, floorStart, floorEnd } = {}) {
    const curInfo = getCurrentChatInfo();
    if (!curInfo.ch) {
        throw new Error('当前界面未打开旧角色卡！请先在酒馆中打开要读取的旧角色卡（或聊天）。');
    }
    const resolvedTarget = targetCh ? { ch: targetCh, index: targetCharId } : resolveTargetCharacter();
    const destCh = resolvedTarget?.ch || null;
    const destIdx = resolvedTarget?.index ?? null;
    if (!destCh) {
        throw new Error('请先在「目标新角色卡」下拉框中选择要搬运过去的新角色卡！');
    }

    const personName = String(moveCharName || settings.moveCharName || curInfo.charName).trim();
    logLine(`🚀 开始执行【一键搬运人物】流程：`, 'ok');
    logLine(`  [当前旧卡]: ${curInfo.charName} · [搬运人物]: ${personName} → [目标新卡]: ${destCh.name}`);

    // 1. 从当前旧卡提取（楼层正文 + LLM逻辑召回世界书/数据库）并契合目标新卡世界观
    const { profile, keywords, bodies } = await buildProfile({
        moveCharName: personName,
        oldCh: curInfo.ch,
        targetCh: destCh,
        floorStart,
        floorEnd,
    });

    // 2. 存入档案库持久化
    const lib = settings.profLibrary ?? {};
    lib[personName] = {
        builtAt: new Date().toISOString(),
        profile,
        keywords,
        bodies,
    };
    settings.profLibrary = lib;
    saveSettings();
    refreshProfileList();

    // 3. 自动注入并绑定到「目标新角色卡」
    setProgress(96, `正在写入并绑定到目标新卡「${destCh.name}」的世界书…`);
    const portResult = await doPort({
        profile,
        keywords,
        bodies,
        targetCh: destCh,
        targetCharId: destIdx,
    });

    setProgress(100, '一键搬运完成');
    logLine(`🎉 一键搬运完成！已把「${personName}」从旧卡「${curInfo.charName}」迁移至新卡「${destCh.name}」的世界书《${portResult.bookName}》！`, 'ok');
    toast(`搬运成功：${personName} → ${destCh.name}《${portResult.bookName}》`, 'success');
    return { profile, keywords, bodies, portResult };
}

/* ==========================================================================
   9. 主流程 B：托生（档案 → 写入并绑定到目标新角色卡）
   ========================================================================== */

async function doPort({ profile, keywords, bodies, targetCh = null, targetCharId = null }) {
    const charName = profile?.meta?.name ?? profile?.identity?.name ?? 'Port';
    const resolvedTarget = targetCh ? { ch: targetCh, index: targetCharId } : resolveTargetCharacter();
    const ch = resolvedTarget?.ch || currentCharacter();
    const chid = resolvedTarget?.index ?? ctx().characterId ?? null;
    const newCharName = ch?.name ?? '目标新卡';

    setProgress(50, `正在写入世界书（目标新卡：${newCharName}）…`);
    const bookName = await resolveTargetBook({
        mode: settings.writeMode,
        bookName: document.getElementById('port_target_book')?.value,
        charName,
        ch,
    });

    const result = await writeToWorld({ bookName, charName, profile, keywords, bodies });
    logLine(
        `✓ 写入《${result.bookName}》${result.isNew ? '（新建）' : '（追加）'}：${result.written} 条，清掉旧条目 ${result.removed} 条`,
        'ok',
    );

    // 绑定到选定的目标新角色卡
    if (ch) {
        const bound = charBoundWorld(ch);
        if (!bound) {
            const ok = await bindBookToCharacter(result.bookName, chid, ch);
            if (ok) {
                logLine(`✓ 已自动把《${result.bookName}》绑定到目标新卡「${newCharName}」的世界书槽位`, 'ok');
            } else {
                logLine(`⚠ 世界书已生成，但自动绑定失败，请在「${newCharName}」角色面板手动选择《${result.bookName}》`, 'warn');
            }
        } else if (bound !== result.bookName) {
            logLine(`ℹ 目标新卡「${newCharName}」原已绑定《${bound}》（未覆盖原书）。如需共存请把《${result.bookName}》设为该卡的附加世界书，或切至「写入已有世界书」直接追加进《${bound}》。`, 'warn');
        }
    }

    setProgress(null);
    toast(`已完成：${charName} → ${newCharName}《${result.bookName}》`, 'success');
    return result;
}

/* ==========================================================================
   10. UI
   ========================================================================== */

function buildUI() {
    if (document.getElementById('port_container')) return;

    const container = el('div', { id: 'port_container', class: 'port extension_container' });

    const drawer = el('div', { class: 'inline-drawer' }, [
        el('div', { class: 'inline-drawer-toggle inline-drawer-header' }, [
            el('b', { class: 'port-title', text: '🩸 老角色搬运 · Continuity Porter' }),
            el('div', { class: 'inline-drawer-icon fa-solid fa-circle-chevron-down down' }),
        ]),
        el('div', { class: 'inline-drawer-content' }, [
            el('div', { class: 'port-sub' }, [
                '默认读取【当前打开的旧角色卡】，按指定人物名进行楼层正文提取 + LLM 逻辑召回（世界书/奶数据库/大纲），',
                el('br'),
                '契合【目标新角色卡】世界观后直接写入新卡世界书。档案保留在本地，可反复托生。',
            ]),

            // ── 区块 1：当前旧卡读取源 + 搬运人物 + 目标新角色卡 ────────
            el('hr'),
            el('div', { class: 'port-field' }, [
                el('label', { text: '当前旧角色卡（自动读取当前打开界面）' }),
                el('div', { id: 'port_current_old_info', class: 'muted', text: '检测当前旧卡中…' }),
            ]),

            el('div', { class: 'port-field' }, [
                el('label', { text: '① 要搬运的角色（人物名）' }),
                el('input', {
                    id: 'port_move_char',
                    type: 'text',
                    class: 'text_pole',
                    placeholder: '留空默认搬运当前旧卡角色；多角色/大世界卡可填具体人物名（如：林婉）',
                }),
            ]),

            el('div', { class: 'port-field' }, [
                el('label', { text: '② 目标新角色卡（要搬运过去的新卡）' }),
                el('div', { class: 'port-row' }, [
                    el('select', { id: 'port_target_char', class: 'text_pole' }),
                    el('button', {
                        id: 'port_refresh_chars',
                        class: 'menu_button menu_button_icon',
                        title: '刷新角色卡与世界书列表',
                        text: '⟳',
                    }),
                ]),
            ]),

            // 多模块数据源自选开关
            el('div', { class: 'port-field' }, [
                el('label', { text: '数据源提取与逻辑召回模块（读取当前旧卡）' }),
                el('label', { class: 'port-check' }, [
                    el('input', { id: 'port_extract_chat', type: 'checkbox' }),
                    el('span', { text: '💬 正文对话提取（按下方楼层范围精准截取）' }),
                ]),
                el('label', { class: 'port-check' }, [
                    el('input', { id: 'port_extract_world', type: 'checkbox' }),
                    el('span', { text: '📚 旧卡世界书提取（经 LLM 逻辑召回筛选关联设定）' }),
                ]),
                el('div', { class: 'port-row', id: 'port_custom_world_row', style: 'margin-left: 22px; margin-bottom: 6px; display: none;' }, [
                    el('input', { id: 'port_custom_worldbook', type: 'text', class: 'text_pole', placeholder: '指定旧世界书名称（留空默认读取当前旧卡绑定书）' }),
                ]),
                el('label', { class: 'port-check' }, [
                    el('input', { id: 'port_extract_db', type: 'checkbox' }),
                    el('span', { text: '🗄️ 数据库提取（奶数据库业务表 + AM 总结大纲）' }),
                    el('span', { id: 'port_db_status', class: 'tag', text: '检测中…' }),
                ]),
                el('label', { class: 'port-check' }, [
                    el('input', { id: 'port_logical_recall', type: 'checkbox' }),
                    el('span', { text: '🧠 启用 LLM 逻辑召回（仿奶数据库推理链，只召回与搬运人物相关的条目）' }),
                ]),
            ]),

            el('div', { class: 'port-grid2' }, [
                el('div', { class: 'port-field' }, [
                    el('label', { text: '起始楼层（0=含开场白）' }),
                    el('input', { id: 'port_floor_start', type: 'number', min: '0', max: '99999', step: '1', class: 'text_pole', placeholder: '0' }),
                ]),
                el('div', { class: 'port-field' }, [
                    el('label', { text: '结束楼层（0/空=到最新）' }),
                    el('input', { id: 'port_floor_end', type: 'number', min: '0', max: '99999', step: '1', class: 'text_pole', placeholder: '0（最新）' }),
                ]),
            ]),

            el('div', { class: 'port-grid2' }, [
                el('div', { class: 'port-field' }, [
                    el('label', { text: '每段切块楼层数' }),
                    el('input', { id: 'port_chunk', type: 'number', min: '10', max: '200', step: '10', class: 'text_pole' }),
                ]),
                el('div', { class: 'port-field' }, [
                    el('label', { text: '逻辑召回上限条数' }),
                    el('input', { id: 'port_recall_limit', type: 'number', min: '6', max: '60', step: '2', class: 'text_pole' }),
                ]),
            ]),

            // API 提炼接口通道配置
            el('div', { class: 'port-field' }, [
                el('label', { text: 'API 提炼接口通道' }),
                el('select', { id: 'port_api_channel', class: 'text_pole' }, [
                    el('option', { value: 'tavern', text: '⚡ 酒馆内置渠道 (默认跟随预设/适配双马尾)' }),
                    el('option', { value: 'shujuku', text: '🩸 奶数据库渠道 (AutoCardUpdaterAPI)' }),
                    el('option', { value: 'custom', text: '🌐 自定义独立 API 接口' }),
                ]),
                el('label', { class: 'port-check', style: 'margin-top: 6px;' }, [
                    el('input', { id: 'port_follow_preset', type: 'checkbox' }),
                    el('span', { text: '🎭 默认跟随酒馆当前预设（自动继承破限与预设，适配双马尾插件）' }),
                ]),
            ]),

            el('div', { id: 'port_custom_api_fields', style: 'display: none;' }, [
                el('div', { class: 'port-field' }, [
                    el('label', { text: '自定义 API URL' }),
                    el('input', { id: 'port_custom_api_url', type: 'text', class: 'text_pole', placeholder: 'https://api.openai.com/v1' }),
                ]),
                el('div', { class: 'port-grid2' }, [
                    el('div', { class: 'port-field' }, [
                        el('label', { text: 'API Key' }),
                        el('input', { id: 'port_custom_api_key', type: 'password', class: 'text_pole', placeholder: 'sk-...' }),
                    ]),
                    el('div', { class: 'port-field' }, [
                        el('label', { text: '模型名称' }),
                        el('input', { id: 'port_custom_api_model', type: 'text', class: 'text_pole', placeholder: 'gpt-4o-mini / deepseek-chat' }),
                    ]),
                ]),
            ]),

            // ── 新世界观契合调整设置 ──────────────────────────────
            el('div', { class: 'port-field', style: 'border: 1px dashed var(--port-border); border-radius: 6px; padding: 8px 10px; margin: 12px 0;' }, [
                el('label', { class: 'port-check', style: 'font-weight: 600;' }, [
                    el('input', { id: 'port_adapt_world', type: 'checkbox' }),
                    el('span', { text: '🌍 契合新角色世界书进行身份调整（性格与口癖绝对锁定不变）' }),
                ]),
                el('div', { id: 'port_adapt_box', style: 'margin-top: 6px; display: none;' }, [
                    el('div', { class: 'port-row', style: 'gap: 12px; margin-bottom: 6px;' }, [
                        el('label', { class: 'port-check' }, [
                            el('input', { type: 'radio', name: 'port_adapt_mode_radio', value: 'transmigrate' }),
                            el('span', { text: '🌌 穿越保留记忆 (默认)' }),
                        ]),
                        el('label', { class: 'port-check' }, [
                            el('input', { type: 'radio', name: 'port_adapt_mode_radio', value: 'custom' }),
                            el('span', { text: '✏️ 自定义身份' }),
                        ]),
                        el('label', { class: 'port-check' }, [
                            el('input', { type: 'radio', name: 'port_adapt_mode_radio', value: 'random' }),
                            el('span', { text: '🎲 随机新世界身份' }),
                        ]),
                    ]),
                    el('div', { id: 'port_custom_identity_box', style: 'display: none; margin-bottom: 6px;' }, [
                        el('input', { id: 'port_custom_identity', type: 'text', class: 'text_pole', placeholder: '输入自定义新世界身份设定（如：在新世界是流浪剑客，藏着前世信物寻找{{user}}）' }),
                    ]),
                    el('div', { id: 'port_random_identity_box', style: 'display: none; margin-bottom: 6px;' }, [
                        el('div', { class: 'port-row' }, [
                            el('button', { id: 'port_roll_identity_btn', class: 'menu_button', type: 'button', text: '🎲 抽取新世界身份' }),
                            el('span', { id: 'port_random_identity_text', class: 'muted', style: 'font-size: 0.88em;', text: '点击左侧按钮随机抽取一个适配新世界的趣味身份' }),
                        ]),
                    ]),
                ]),
            ]),

            el('div', { class: 'port-actions' }, [
                el('button', { id: 'port_oneclick_btn', class: 'menu_button menu_button_primary', text: '🚀 一键转移到新角色' }),
                el('button', { id: 'port_build', class: 'menu_button', text: '📖 分步提取立传' }),
                el('button', { id: 'port_preview_btn', class: 'menu_button', text: '👁 预览档案' }),
                el('button', { id: 'port_export_btn', class: 'menu_button', text: '⤓ 导出档案 JSON' }),
            ]),

            el('div', { id: 'port_chatlist', class: 'port-chatlist' }),

            // ── 区块 2：托生 ──────────────────────────────
            el('hr'),
            el('div', { class: 'port-field' }, [
                el('label', { text: '② 托生 · 档案库' }),
                el('select', { id: 'port_profile_select', class: 'text_pole' }),
            ]),

            el('div', { class: 'port-field' }, [
                el('label', { text: '写入目标' }),
                el('select', { id: 'port_write_mode', class: 'text_pole' }, [
                    el('option', { value: 'newBook', text: '新建一本世界书（推荐）' }),
                    el('option', { value: 'existingBook', text: '写入已有世界书' }),
                    el('option', { value: 'chatBook', text: '写入当前会话的世界书' }),
                ]),
            ]),

            el('div', { class: 'port-field', id: 'port_book_name_field' }, [
                el('label', { text: '世界书名称' }),
                el('div', { class: 'port-row' }, [
                    el('input', { id: 'port_book_name', type: 'text', class: 'text_pole', placeholder: 'Port · {charName}' }),
                ]),
                el('div', { class: 'muted', id: 'port_book_hint', text: '模板里可用 {charName}，撞名会自动加编号。' }),
            ]),

            el('div', { class: 'port-field', id: 'port_existing_book_field', style: 'display:none' }, [
                el('label', { text: '选一本已有世界书' }),
                el('select', { id: 'port_target_book', class: 'text_pole' }),
            ]),

            el('div', { class: 'port-grid2' }, [
                el('label', { class: 'port-check' }, [
                    el('input', { id: 'port_as_constant', type: 'checkbox' }),
                    el('span', { text: '全部设为常驻（不靠关键词）' }),
                ]),
                el('label', { class: 'port-check' }, [
                    el('input', { id: 'port_split', type: 'checkbox' }),
                    el('span', { text: '超长条目自动切分' }),
                ]),
            ]),

            el('div', { class: 'port-actions' }, [
                el('button', { id: 'port_write', class: 'menu_button', text: '🎭 托生到新卡' }),
                el('button', { id: 'port_delete_profile', class: 'menu_button', text: '🗑 删除该档案' }),
            ]),

            // ── 预览 / 日志 ──────────────────────────────
            el('div', { id: 'port_preview', class: 'port-preview' }),
            el('div', { id: 'port_progress_bar' }, [el('div', { id: 'port_progress_fill' })]),
            el('div', { id: 'port_progress_text', class: 'port-progress' }),
            el('div', { id: 'port_log', class: 'port-log' }),

            el('div', { class: 'port-footnote' }, [
                '提示：条目写在世界书里，不会改动老卡本体。老卡档案保留在本地，可反复托生到任意新卡。',
            ]),
        ]),
    ]);

    container.append(drawer);

    // 挂到「扩展设置」面板最前面，跟其他扩展在同一栏
    const anchor = document.getElementById('extensions_settings2') ?? document.getElementById('extensions_settings');
    if (anchor) {
        anchor.prepend(container);
    } else {
        document.body.append(container);
    }

    wireEvents();
    hydrateUI();
}

function toggleCustomApiFields() {
    const channel = document.getElementById('port_api_channel')?.value ?? 'tavern';
    const fields = document.getElementById('port_custom_api_fields');
    if (fields) fields.style.display = channel === 'custom' ? '' : 'none';
}

function toggleAdaptFields() {
    const enabled = !!document.getElementById('port_adapt_world')?.checked;
    const box = document.getElementById('port_adapt_box');
    if (box) box.style.display = enabled ? 'block' : 'none';

    let mode = 'transmigrate';
    const checkedRadio = document.querySelector('input[name="port_adapt_mode_radio"]:checked');
    if (checkedRadio) mode = checkedRadio.value;

    const customBox = document.getElementById('port_custom_identity_box');
    if (customBox) customBox.style.display = (enabled && mode === 'custom') ? 'block' : 'none';

    const randomBox = document.getElementById('port_random_identity_box');
    if (randomBox) randomBox.style.display = (enabled && mode === 'random') ? 'block' : 'none';
}

function updateDbStatusBadge() {
    const badge = document.getElementById('port_db_status');
    if (!badge) return;
    const st = checkDatabaseStatus();
    if (st.available) {
        badge.textContent = `🟢 ${st.statusText}`;
        badge.className = 'tag ok';
    } else {
        badge.textContent = `⚪ ${st.statusText}`;
        badge.className = 'tag muted';
    }
}

function updateCurrentOldCardBanner() {
    const elInfo = document.getElementById('port_current_old_info');
    if (!elInfo) return;
    const info = getCurrentChatInfo();
    if (!info.ch) {
        elInfo.textContent = '⚠ 当前未打开角色卡（请先在酒馆打开旧角色卡）';
        return;
    }
    elInfo.textContent = `📖 ${info.charName} · 当前聊天共 ${info.totalFloors} 楼（0 ~ ${info.maxFloor} 楼）${info.worldbook ? ` · 绑定书《${info.worldbook}》` : ''}`;
}

function hydrateUI() {
    const moveInp = document.getElementById('port_move_char');
    if (moveInp) moveInp.value = settings.moveCharName || '';

    const fStart = document.getElementById('port_floor_start');
    if (fStart) fStart.value = settings.floorStart ?? 0;

    const fEnd = document.getElementById('port_floor_end');
    if (fEnd) fEnd.value = settings.floorEnd ?? 0;

    const chunkInp = document.getElementById('port_chunk');
    if (chunkInp) chunkInp.value = settings.chunkSize;

    const recallLim = document.getElementById('port_recall_limit');
    if (recallLim) recallLim.value = settings.recallLimit ?? 18;

    const recallChk = document.getElementById('port_logical_recall');
    if (recallChk) recallChk.checked = settings.logicalRecall !== false;

    const bookInp = document.getElementById('port_book_name');
    if (bookInp) bookInp.value = settings.bookNameTemplate;

    const modeSel = document.getElementById('port_write_mode');
    if (modeSel) modeSel.value = settings.writeMode;

    const constChk = document.getElementById('port_as_constant');
    if (constChk) constChk.checked = !!settings.asConstant;

    const splitChk = document.getElementById('port_split');
    if (splitChk) splitChk.checked = !!settings.splitContent;

    // 多模块提取与 API 接口通道
    const chatChk = document.getElementById('port_extract_chat');
    if (chatChk) chatChk.checked = settings.extractChat !== false;

    const worldChk = document.getElementById('port_extract_world');
    if (worldChk) worldChk.checked = settings.extractWorldbook !== false;

    const customWorldRow = document.getElementById('port_custom_world_row');
    if (customWorldRow) customWorldRow.style.display = settings.extractWorldbook !== false ? 'flex' : 'none';

    const customWorldInp = document.getElementById('port_custom_worldbook');
    if (customWorldInp) customWorldInp.value = settings.customWorldbook || '';

    const dbChk = document.getElementById('port_extract_db');
    if (dbChk) dbChk.checked = settings.extractDatabase !== false;

    const apiChanSel = document.getElementById('port_api_channel');
    if (apiChanSel) apiChanSel.value = settings.apiChannel || 'tavern';

    const followPresetChk = document.getElementById('port_follow_preset');
    if (followPresetChk) followPresetChk.checked = settings.followPreset !== false;

    const customUrl = document.getElementById('port_custom_api_url');
    if (customUrl) customUrl.value = settings.customApiUrl || '';

    const customKey = document.getElementById('port_custom_api_key');
    if (customKey) customKey.value = settings.customApiKey || '';

    const customModel = document.getElementById('port_custom_api_model');
    if (customModel) customModel.value = settings.customApiModel || '';

    // 新世界观契合调整
    const adaptChk = document.getElementById('port_adapt_world');
    if (adaptChk) adaptChk.checked = settings.adaptToWorld !== false;

    const adaptRadios = document.querySelectorAll('input[name="port_adapt_mode_radio"]');
    for (const r of adaptRadios) {
        r.checked = (r.value === (settings.adaptMode || 'transmigrate'));
    }

    const customIdent = document.getElementById('port_custom_identity');
    if (customIdent) customIdent.value = settings.customIdentityPrompt || '';

    const randomIdentText = document.getElementById('port_random_identity_text');
    if (randomIdentText && settings.randomIdentityResult) {
        randomIdentText.textContent = settings.randomIdentityResult;
    }

    updateCurrentOldCardBanner();
    toggleCustomApiFields();
    toggleAdaptFields();
    updateDbStatusBadge();
    toggleBookFields();
    refreshCharacterList();
    refreshProfileList();
    refreshWorldList();
}

function toggleBookFields() {
    const mode = document.getElementById('port_write_mode')?.value ?? 'newBook';
    const nameField = document.getElementById('port_book_name_field');
    const existField = document.getElementById('port_existing_book_field');
    if (nameField) nameField.style.display = mode === 'newBook' ? '' : 'none';
    if (existField) existField.style.display = mode === 'existingBook' ? '' : 'none';
}

async function refreshCharacterList({ forceApi = false } = {}) {
    updateCurrentOldCardBanner();
    const sel = document.getElementById('port_target_char');
    const chars = await listCharacters({ forceApi });
    if (!sel) {
        updateDbStatusBadge();
        return chars;
    }
    const prev = sel.value || settings.targetCharIndex || '';
    const curId = ctx().characterId;

    sel.innerHTML = '';
    if (!chars.length) {
        sel.append(el('option', { value: '', text: '（未检测到角色卡，请点 ⟳ 刷新）' }));
        updateDbStatusBadge();
        return chars;
    }

    sel.append(el('option', { value: '', text: '— 请选择要搬运过去的目标新角色卡 —' }));
    for (const [i, ch] of chars.entries()) {
        if (!ch?.name) continue;
        const isCurrent = (String(i) === String(curId));
        sel.append(el('option', {
            value: String(i),
            text: isCurrent ? `${ch.name}（当前旧卡）` : ch.name,
        }));
    }
    if (prev && [...sel.options].some(o => o.value === prev)) {
        sel.value = prev;
    }
    updateDbStatusBadge();
    return chars;
}

function refreshProfileList() {
    const sel = document.getElementById('port_profile_select');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '';
    const lib = settings.profLibrary ?? {};
    const names = Object.keys(lib);
    if (!names.length) {
        sel.append(el('option', { value: '', text: '（档案库为空，先立传）' }));
        return;
    }
    for (const name of names) {
        const p = lib[name];
        const n = p?.bodies ? Object.values(p.bodies).filter(Boolean).length : 0;
        const when = p?.builtAt ? new Date(p.builtAt).toLocaleString() : '';
        sel.append(el('option', { value: name, text: `${name} · ${n} 条目 · ${when}` }));
    }
    if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
}

async function refreshWorldList() {
    const sel = document.getElementById('port_target_book');
    if (!sel) return;
    const prev = sel.value;
    const worlds = await listWorlds();
    sel.innerHTML = '';
    if (!worlds.length) {
        sel.append(el('option', { value: '', text: '（没有世界书）' }));
        return;
    }
    for (const w of worlds) {
        sel.append(el('option', { value: w, text: w }));
    }
    if (prev && worlds.includes(prev)) sel.value = prev;
}

function saveSettings() {
    const c = ctx();
    c.extensionSettings[SETTINGS_KEY] = settings;
    c.saveSettingsDebounced?.();
}

function readUI() {
    const moveVal = document.getElementById('port_move_char')?.value ?? document.getElementById('cpf-move-char')?.value;
    if (moveVal !== undefined) settings.moveCharName = String(moveVal).trim();

    const targetVal = document.getElementById('port_target_char')?.value ?? document.getElementById('cpf-target-char')?.value;
    if (targetVal !== undefined) settings.targetCharIndex = String(targetVal).trim();

    const fsRaw = document.getElementById('port_floor_start')?.value ?? document.getElementById('cpf-floor-start')?.value;
    settings.floorStart = Math.max(0, Number(fsRaw) || 0);

    const feRaw = document.getElementById('port_floor_end')?.value ?? document.getElementById('cpf-floor-end')?.value;
    settings.floorEnd = Math.max(0, Number(feRaw) || 0);

    settings.chunkSize = Number(document.getElementById('port_chunk')?.value ?? document.getElementById('cpf-chunk')?.value) || DEFAULTS.chunkSize;
    settings.recallLimit = Number(document.getElementById('port_recall_limit')?.value ?? document.getElementById('cpf-recall-limit')?.value) || DEFAULTS.recallLimit;
    settings.logicalRecall = !!(document.getElementById('port_logical_recall')?.checked ?? document.getElementById('cpf-logical-recall')?.checked ?? true);

    settings.bookNameTemplate = String(document.getElementById('port_book_name')?.value || DEFAULTS.bookNameTemplate);
    settings.writeMode = String(document.getElementById('port_write_mode')?.value || 'newBook');
    settings.asConstant = !!document.getElementById('port_as_constant')?.checked;
    settings.splitContent = !!document.getElementById('port_split')?.checked;

    settings.extractChat = !!(document.getElementById('port_extract_chat')?.checked ?? true);
    settings.extractWorldbook = !!(document.getElementById('port_extract_world')?.checked ?? true);
    settings.customWorldbook = String(document.getElementById('port_custom_worldbook')?.value || '').trim();
    settings.extractDatabase = !!(document.getElementById('port_extract_db')?.checked ?? true);
    settings.apiChannel = String(document.getElementById('port_api_channel')?.value || 'tavern');
    settings.followPreset = !!(document.getElementById('port_follow_preset')?.checked ?? document.getElementById('cpf-follow-preset')?.checked ?? true);
    settings.customApiUrl = String(document.getElementById('port_custom_api_url')?.value || '').trim();
    settings.customApiKey = String(document.getElementById('port_custom_api_key')?.value || '').trim();
    settings.customApiModel = String(document.getElementById('port_custom_api_model')?.value || '').trim();

    settings.adaptToWorld = !!(document.getElementById('port_adapt_world')?.checked ?? true);
    const checkedRadio = document.querySelector('input[name="port_adapt_mode_radio"]:checked');
    if (checkedRadio) settings.adaptMode = checkedRadio.value;
    settings.customIdentityPrompt = String(document.getElementById('port_custom_identity')?.value || '').trim();

    saveSettings();
}

function wireEvents() {
    document.getElementById('port_refresh_chars')?.addEventListener('click', () => {
        refreshCharacterList({ forceApi: true });
        refreshWorldList();
        updateDbStatusBadge();
    });

    document.getElementById('port_write_mode')?.addEventListener('change', () => {
        readUI();
        toggleBookFields();
    });

    document.getElementById('port_api_channel')?.addEventListener('change', () => {
        readUI();
        toggleCustomApiFields();
    });

    document.getElementById('port_extract_world')?.addEventListener('change', () => {
        const row = document.getElementById('port_custom_world_row');
        if (row) row.style.display = document.getElementById('port_extract_world')?.checked ? 'flex' : 'none';
        readUI();
    });

    for (const id of [
        'port_move_char', 'port_target_char', 'port_floor_start', 'port_floor_end',
        'port_chunk', 'port_recall_limit', 'port_logical_recall', 'port_follow_preset',
        'port_extract_chat', 'port_extract_db', 'port_custom_worldbook',
        'port_custom_api_url', 'port_custom_api_key', 'port_custom_api_model',
    ]) {
        document.getElementById(id)?.addEventListener('change', () => readUI());
    }

    document.getElementById('port_adapt_world')?.addEventListener('change', () => {
        readUI();
        toggleAdaptFields();
    });

    for (const r of document.querySelectorAll('input[name="port_adapt_mode_radio"]')) {
        r.addEventListener('change', () => {
            readUI();
            toggleAdaptFields();
        });
    }

    document.getElementById('port_custom_identity')?.addEventListener('input', () => readUI());

    document.getElementById('port_roll_identity_btn')?.addEventListener('click', () => {
        const { text } = rollRandomIdentity();
        const tEl = document.getElementById('port_random_identity_text');
        if (tEl) tEl.textContent = text;
        const rad = document.querySelector('input[name="port_adapt_mode_radio"][value="random"]');
        if (rad) rad.checked = true;
        readUI();
        toggleAdaptFields();
        toast('🎲 摇中新世界身份！', 'info');
    });

    document.getElementById('port_oneclick_btn')?.addEventListener('click', onOneClickTransfer);
    document.getElementById('port_build')?.addEventListener('click', onBuild);
    document.getElementById('port_write')?.addEventListener('click', onWrite);
    document.getElementById('port_preview_btn')?.addEventListener('click', onPreview);
    document.getElementById('port_export_btn')?.addEventListener('click', onExport);
    document.getElementById('port_delete_profile')?.addEventListener('click', onDeleteProfile);

    document.getElementById('port_profile_select')?.addEventListener('change', () => {
        renderPreview();
    });
}

/* ==========================================================================
   11. UI 动作
   ========================================================================== */

/** 解析悬浮层/原生下拉选中的「目标新角色卡」，兼容下标与角色名 */
function resolveTargetCharacter() {
    const c = ctx();
    const rawList = c.characters ?? globalThis.characters ?? cachedCharacters ?? [];
    const list = Array.isArray(rawList) ? rawList : Object.values(rawList ?? {});
    const raw = String(
        document.getElementById('cpf-target-char')?.value
        || document.getElementById('port_target_char')?.value
        || settings.targetCharIndex
        || ''
    ).trim();

    if (!raw) return null;
    if (/^\d+$/.test(raw)) {
        const idx = Number(raw);
        if (list[idx]) return { ch: list[idx], index: idx };
    }
    const foundIdx = list.findIndex(x => x?.name === raw);
    if (foundIdx >= 0) return { ch: list[foundIdx], index: foundIdx };
    return null;
}

async function onOneClickTransfer() {
    if (running) return toast('已有任务在跑', 'warning');

    readUI();
    const curInfo = getCurrentChatInfo();
    if (!curInfo.ch) {
        return toast('当前未打开旧角色卡！请先在酒馆打开旧角色卡再执行搬运。', 'warning');
    }
    const target = resolveTargetCharacter();
    if (!target?.ch) {
        return toast('请先在「目标新角色卡」下拉框中选择要转移过去的新角色卡！', 'warning');
    }

    const personName = String(settings.moveCharName || curInfo.charName).trim();

    running = true;
    clearLog();
    document.getElementById('port_chatlist')?.classList.remove('visible');
    const b1 = document.getElementById('port_build');
    const b2 = document.getElementById('port_oneclick_btn');
    if (b1) b1.disabled = true;
    if (b2) b2.disabled = true;

    try {
        await oneClickTransfer({
            moveCharName: personName,
            targetCh: target.ch,
            targetCharId: target.index,
            floorStart: settings.floorStart,
            floorEnd: settings.floorEnd,
        });

        const psel = document.getElementById('port_profile_select');
        if (psel) psel.value = personName;
        renderPreview();
    } catch (e) {
        console.error(`[${MODULE}] 一键转移失败`, e);
        logLine(`✗ 一键转移失败：${e.message}`, 'err');
        setProgress(null);
        toast(`一键转移失败：${e.message}`, 'error');
    } finally {
        running = false;
        if (b1) b1.disabled = false;
        if (b2) b2.disabled = false;
    }
}

async function onBuild() {
    if (running) return toast('已有任务在跑', 'warning');

    readUI();
    const curInfo = getCurrentChatInfo();
    if (!curInfo.ch) {
        return toast('当前未打开旧角色卡！请先在酒馆打开旧角色卡再提取。', 'warning');
    }

    const personName = String(settings.moveCharName || curInfo.charName).trim();
    const target = resolveTargetCharacter();

    running = true;
    clearLog();
    document.getElementById('port_chatlist')?.classList.remove('visible');
    const b1 = document.getElementById('port_build');
    if (b1) b1.disabled = true;

    try {
        const { profile, keywords, bodies } = await buildProfile({
            moveCharName: personName,
            oldCh: curInfo.ch,
            targetCh: target?.ch || null,
            floorStart: settings.floorStart,
            floorEnd: settings.floorEnd,
        });

        const lib = settings.profLibrary ?? {};
        lib[personName] = {
            builtAt: new Date().toISOString(),
            profile,
            keywords,
            bodies,
        };
        settings.profLibrary = lib;
        saveSettings();

        refreshProfileList();
        const psel = document.getElementById('port_profile_select');
        if (psel) psel.value = personName;
        renderPreview();
        toast(`人物「${personName}」档案已生成`, 'success');
    } catch (e) {
        console.error(`[${MODULE}] 立传失败`, e);
        logLine(`✗ 立传失败：${e.message}`, 'err');
        if (e?.stack) logLine(String(e.stack).split('\n').slice(0, 4).join(' | '), 'err');
        setProgress(null);
        toast(`立传失败：${e.message}`, 'error');
    } finally {
        running = false;
        if (b1) b1.disabled = false;
    }
}

async function onWrite() {
    if (running) return toast('已有任务在跑', 'warning');

    readUI();
    const name = document.getElementById('port_profile_select')?.value;
    const pack = settings.profLibrary?.[name];
    if (!pack?.bodies) return toast('先选一份档案', 'warning');

    const target = resolveTargetCharacter();
    const destCh = target?.ch || currentCharacter();
    if (!destCh) {
        return toast('请先选择「目标新角色卡」或在酒馆打开目标角色卡', 'warning');
    }

    running = true;
    clearLog();
    const bw = document.getElementById('port_write');
    if (bw) bw.disabled = true;

    try {
        await doPort({
            profile: pack.profile,
            keywords: pack.keywords,
            bodies: pack.bodies,
            targetCh: destCh,
            targetCharId: target?.index ?? ctx().characterId ?? null,
        });
    } catch (e) {
        console.error(`[${MODULE}] 托生失败`, e);
        logLine(`✗ 托生失败：${e.message}`, 'err');
        setProgress(null);
        toast(`托生失败：${e.message}`, 'error');
    } finally {
        running = false;
        if (bw) bw.disabled = false;
    }
}

function onPreview() {
    const name = document.getElementById('port_profile_select')?.value;
    if (!name) return toast('档案库是空的', 'warning');
    renderPreview();
}

function renderPreview() {
    const box = document.getElementById('port_preview');
    if (!box) return;
    const name = document.getElementById('port_profile_select')?.value;
    const pack = settings.profLibrary?.[name];
    if (!pack) {
        box.classList.remove('visible');
        return;
    }

    box.innerHTML = '';
    box.classList.add('visible');

    const meta = pack.profile?.meta ?? {};
    box.append(el('h4', { text: `${name} · 档案` }));
    box.append(el('div', { class: 'muted', text: `生成于 ${meta.builtAt ? new Date(meta.builtAt).toLocaleString() : '?'} · 采集 ${meta.messageCount ?? '?'} 条消息 · ${meta.factCount ?? '?'} 条事实` }));

    for (const s of PROFILE_SECTIONS) {
        const body = String(pack.bodies?.[s.id] ?? '').trim();
        if (!body) continue;
        const keys = pack.keywords?.[s.id] ?? [];

        box.append(el('h4', {}, [
            el('span', { text: s.label }),
        ]));
        box.append(el('div', { class: 'muted' }, [
            el('span', { class: 'tag', text: `order ${settings.entryOrder[s.id] ?? 500}` }),
            el('span', { text: keys.length ? keys.join(' / ') : '（无常驻，靠关键词）' }),
        ]));

        // 可直接改，改完点保存
        const ta = el('textarea', { class: 'text_pole', 'data-section': s.id });
        ta.value = body;
        box.append(ta);
    }

    box.append(el('div', { class: 'port-actions' }, [
        el('button', { class: 'menu_button', text: '💾 保存修改', onclick: () => savePreviewEdits(name) }),
        el('button', { class: 'menu_button', text: '↺ 还原', onclick: () => renderPreview() }),
    ]));
}

function savePreviewEdits(name) {
    const pack = settings.profLibrary?.[name];
    if (!pack) return;
    const box = document.getElementById('port_preview');
    for (const ta of box.querySelectorAll('textarea[data-section]')) {
        const id = ta.getAttribute('data-section');
        pack.bodies[id] = ta.value.trim();
    }
    saveSettings();
    toast('档案修改已保存', 'success');
}

function onExport() {
    const name = document.getElementById('port_profile_select')?.value;
    const pack = settings.profLibrary?.[name];
    if (!pack) return toast('没有可导出的档案', 'warning');

    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: `continuity-${name}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function onDeleteProfile() {
    const name = document.getElementById('port_profile_select')?.value;
    if (!name || !settings.profLibrary?.[name]) return toast('没选档案', 'warning');
    if (!confirm(`删除档案「${name}」？已写入的世界书不受影响。`)) return;
    delete settings.profLibrary[name];
    saveSettings();
    refreshProfileList();
    document.getElementById('port_preview')?.classList.remove('visible');
    toast('档案已删除');
}

/* ==========================================================================
   12. Slash 命令（给自动化 / Quick Reply 用）
   ========================================================================== */

/** 惰性解析 Slash 接口：扩展模式走 import 绑定，油猴/酒馆助手模式走 getContext()。 */
function resolveSlashApi() {
    let P = null;
    let C = null;
    try {
        P = typeof SlashCommandParser !== 'undefined' ? SlashCommandParser : null;
    } catch { /* 未声明 */ }
    try {
        C = typeof SlashCommand !== 'undefined' ? SlashCommand : null;
    } catch { /* 未声明 */ }

    if (!P || !C) {
        let c = null;
        try {
            c = ctx();
        } catch { /* 上下文未就绪 */ }
        P = P || c?.SlashCommandParser || globalThis.SlashCommandParser || null;
        C = C || c?.SlashCommand || globalThis.SlashCommand || null;
    }
    return { parser: P, command: C };
}

function registerSlash() {
    const { parser, command } = resolveSlashApi();
    if (!parser || typeof parser.addCommandObject !== 'function' || typeof command?.fromProps !== 'function') {
        dbg('Slash 接口不可用，跳过命令注册（不影响悬浮台）');
        return;
    }

    const reg = (props) => {
        try {
            parser.addCommandObject(command.fromProps(props));
        } catch (e) {
            dbg('slash 注册失败', props.name, e);
        }
    };

    reg({
        name: 'cp-build',
        aliases: ['continuity-build'],
        helpString: '从当前旧角色卡提取指定人物立传。用法：/cp-build [搬运人物名]',
        callback: async (_args, name) => {
            const curInfo = getCurrentChatInfo();
            if (!curInfo.ch) return '当前未打开旧角色卡';
            const personName = String(name ?? '').trim() || curInfo.charName;
            const target = resolveTargetCharacter();
            const { profile, keywords, bodies } = await buildProfile({
                moveCharName: personName,
                oldCh: curInfo.ch,
                targetCh: target?.ch || null,
                floorStart: settings.floorStart,
                floorEnd: settings.floorEnd,
            });
            settings.profLibrary ??= {};
            settings.profLibrary[personName] = { builtAt: new Date().toISOString(), profile, keywords, bodies };
            saveSettings();
            return `已立传：${personName}（${Object.values(bodies).filter(Boolean).length} 条目）`;
        },
    });

    reg({
        name: 'cp-port',
        aliases: ['continuity-port'],
        helpString: '把档案托生到目标新角色卡的世界书。用法：/cp-port 档案名',
        callback: async (_args, name) => {
            const key = String(name ?? '').trim();
            const pack = settings.profLibrary?.[key];
            if (!pack) return `找不到档案「${key}」`;
            const target = resolveTargetCharacter();
            const result = await doPort({
                profile: pack.profile,
                keywords: pack.keywords,
                bodies: pack.bodies,
                targetCh: target?.ch || null,
                targetCharId: target?.index ?? null,
            });
            return `已写入《${result.bookName}》：${result.written} 条`;
        },
    });

    reg({
        name: 'cp-transfer',
        aliases: ['cp-oneclick'],
        helpString: '一键从当前旧卡搬运指定人物到选定的目标新角色卡。用法：/cp-transfer [人物名]',
        callback: async (_args, name) => {
            const curInfo = getCurrentChatInfo();
            if (!curInfo.ch) return '当前未打开旧角色卡';
            const target = resolveTargetCharacter();
            if (!target?.ch) return '请先选择目标新角色卡';
            const personName = String(name ?? '').trim() || curInfo.charName;
            const result = await oneClickTransfer({
                moveCharName: personName,
                targetCh: target.ch,
                targetCharId: target.index,
                floorStart: settings.floorStart,
                floorEnd: settings.floorEnd,
            });
            return `一键搬运成功！「${personName}」→「${target.ch.name}」《${result.portResult.bookName}》`;
        },
    });

    reg({
        name: 'cp-list',
        helpString: '列出本地档案库',
        callback: async () => {
            const lib = settings.profLibrary ?? {};
            const names = Object.keys(lib);
            if (!names.length) return '档案库为空';
            return names.map(n => `${n} · ${Object.values(lib[n].bodies ?? {}).filter(Boolean).length} 条目`).join('\n');
        },
    });
}

/* ==========================================================================
   13. 启动
   ========================================================================== */

export async function init() {
    dbg('init');

    const c = ctx();
    c.extensionSettings[SETTINGS_KEY] ??= {};
    settings = { ...structuredClone(DEFAULTS), ...c.extensionSettings[SETTINGS_KEY] };
    settings.profLibrary ??= {};
    Object.assign(c.extensionSettings[SETTINGS_KEY], settings);

    try {
        buildUI();
        registerSlash();
        exposeApi();
        dbg('就绪');
    } catch (e) {
        console.error(`[${MODULE}] 启动失败`, e);
    }

    // 悬浮层：独立加载，任何失败都不影响主 UI
    await bootFloating();
}

/* ==========================================================================
   13.5 悬浮层对接（cpf）
   --------------------------------------------------------------------------
   悬浮球只负责开合，所有操作在悬浮窗里完成。
   这里只暴露 API + 加载 floating.js，不改动任何既有逻辑。
   ========================================================================== */

/** 对浮层暴露的只读/可调用面。settings 是活引用，浮层改了立刻生效。 */
function exposeApi() {
    window.ContinuityPorter = {
        MODULE,
        settings,
        POS,
        ENTRY_TEMPLATE,
        PROFILE_SECTIONS,
        PROFILE_ORDER: PROFILE_SECTIONS.map(s => s.id),
        DEFAULTS,

        // 主流程
        buildProfile,
        doPort,
        oneClickTransfer,

        // 多模块数据源与逻辑召回
        checkDatabaseStatus,
        checkTwintailStatus,
        pickDatabaseSources,
        pickWorldbookSources,
        pickChatByFloors,
        runLogicalRecall,

        // 新世界观契合调整与抽奖
        adaptProfileToWorld,
        rollRandomIdentity,
        RANDOM_IDENTITY_POOL,

        // 数据访问
        currentCharacter,
        currentAvatar,
        charBoundWorld,
        getCurrentChatInfo,
        listCharacters,
        resolveTargetCharacter,
        listChats,
        listWorlds,
        loadWorld,
        saveWorld,

        // 设置读写
        saveSettings,
        readUI,

        // UI 刷新
        refreshCharacterList,
        refreshProfileList,
        refreshWorldList,
        renderPreview,
        savePreviewEdits,

        // 输出通道
        logLine,
        clearLog,
        setProgress,
        toast,

        // 动作
        onBuild,
        onWrite,
        onOneClickTransfer,
        onPreview,
        onExport,
        onDeleteProfile,

        // 工具
        el,
        dbg,
    };
    dbg('API 已暴露到 window.ContinuityPorter');
}

let floatingLoaded = false;

async function bootFloating() {
    if (floatingLoaded) return;
    floatingLoaded = true;
    try {
        const mod = await import('./floating.js');
        await mod.initFloating?.();
        dbg('悬浮层已加载');
    } catch (e) {
        floatingLoaded = false;
        console.error(`[${MODULE}] 悬浮层加载失败（主 UI 不受影响）`, e);
    }
}

export default { init };
