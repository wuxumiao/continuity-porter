import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const indexPath = path.join(__dirname, 'index.js');
const floatingJsPath = path.join(__dirname, 'floating.js');
const floatingCssPath = path.join(__dirname, 'floating.css');
const outputPath = path.join(__dirname, '酒馆助手脚本-ContinuityPorter-老角色搬运.json');
const userJsPath = path.join(__dirname, 'ContinuityPorter.user.js');

const indexCode = fs.readFileSync(indexPath, 'utf8');
const floatingJsCode = fs.readFileSync(floatingJsPath, 'utf8');
const floatingCssCode = fs.readFileSync(floatingCssPath, 'utf8');

// 1. 净化 index.js 核心逻辑
let cleanIndexCode = indexCode
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
    .replace(/export\s+async\s+function\s+init\b/g, 'async function init')
    .replace(/export\s+default\s+[\s\S]*?;?$/g, '');

// 替换 bootFloating 为直接调用宿主/全局上的 initFloating()
cleanIndexCode = cleanIndexCode.replace(
    /async function bootFloating\(\)[\s\S]*?^\}/m,
    `async function bootFloating() {
    if (floatingLoaded) return;
    floatingLoaded = true;
    try {
        const fn = window.CPF?.initFloating || globalThis.CPF?.initFloating;
        if (typeof fn === 'function') {
            await fn();
        }
        dbg('悬浮层已加载 (酒馆助手/Userscript模式)');
    } catch (e) {
        floatingLoaded = false;
        console.error('[ContinuityPorter] 悬浮层加载失败', e);
    }
}`
);

// 2. 净化 floating.js 核心逻辑
let cleanFloatingJsCode = floatingJsCode
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
    .replace(/export\s+const\s+THEMES\b/g, 'const THEMES')
    .replace(/export\s+function\s+initFloating\b/g, 'function initFloating')
    .replace(/export\s+default\s+[\s\S]*?;?$/g, '')
    .replace(/import\.meta\.url/g, "''");

// 构建酒馆助手脚本 content
const userscriptContent = `// ==UserScript==
// @name         Continuity Porter · 老角色搬运
// @namespace    https://github.com/YG/continuity-porter
// @version      1.1.8
// @description  跨角色卡的真·连续性迁移。立传（萃取老卡记忆）+ 托生（写入新卡世界书）+ 4套高定美化主题悬浮台。已参考奶数据库架构完成 hostDoc 宿主穿透与双重唤起。
// @author       YG
// @match        */*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // ── 0. 基础 polyfill 与环境健壮性垫片 ─────────────────────────────
    if (typeof globalThis.structuredClone !== 'function') {
        globalThis.structuredClone = function (val) {
            try { return JSON.parse(JSON.stringify(val)); } catch (e) { return val; }
        };
    }
    if (typeof window.structuredClone !== 'function') {
        window.structuredClone = globalThis.structuredClone;
    }

    // ── 1. 宿主环境探测（参考奶数据库 host-document，穿透 iframe 挂载顶层） ───
    function getHost() {
        let win = window;
        let doc = document;
        try {
            while (win.parent && win.parent !== win && win.parent.document && win.parent.document.body) {
                doc = win.parent.document;
                win = win.parent;
            }
        } catch { }
        return { win, doc };
    }
    const { win: hostWin, doc: hostDoc } = getHost();

    if (hostWin.__CONTINUITY_PORTER_LOADED__) {
        console.log('[ContinuityPorter] 宿主中已存在实例，跳过重复初始化');
        return;
    }
    hostWin.__CONTINUITY_PORTER_LOADED__ = true;

    // 注入内置独立美化样式到宿主顶层 head
    const STYLE_ID = 'cpf-floating-css';
    if (!hostDoc.getElementById(STYLE_ID)) {
        const styleEl = hostDoc.createElement('style');
        styleEl.id = STYLE_ID;
        styleEl.textContent = ${JSON.stringify(floatingCssCode)};
        hostDoc.head.appendChild(styleEl);
    }
    globalThis.__CPF_CSS__ = ${JSON.stringify(floatingCssCode)};
    hostWin.__CPF_CSS__ = globalThis.__CPF_CSS__;

    // 解析 SillyTavern 上下文
    function getContext() {
        let c = null;
        try {
            if (typeof hostWin.SillyTavern?.getContext === 'function') {
                c = hostWin.SillyTavern.getContext();
            } else if (typeof window.SillyTavern?.getContext === 'function') {
                c = window.SillyTavern.getContext();
            } else if (typeof hostWin.getContext === 'function') {
                c = hostWin.getContext();
            } else if (typeof window.getContext === 'function') {
                c = window.getContext();
            }
        } catch {}
        if (!c || typeof c !== 'object') {
            c = {};
        }
        if (!c.extensionSettings || typeof c.extensionSettings !== 'object') {
            c.extensionSettings = {};
        }
        return c;
    }

    // Slash 接口：SillyTavern 不把它们挂在 window 上，必须从 getContext() 取。
    // 取不到时留 null，业务层的 resolveSlashApi() 会安全跳过，绝不抛错。
    let SlashCommandParser = null;
    let SlashCommand = null;
    try {
        const c = getContext();
        SlashCommandParser = c?.SlashCommandParser || hostWin.SlashCommandParser || window.SlashCommandParser || null;
        SlashCommand = c?.SlashCommand || hostWin.SlashCommand || window.SlashCommand || null;
    } catch (e) {
        console.warn('[ContinuityPorter] Slash 接口解析失败（已忽略）', e);
    }

    // ── 2. 悬浮窗视觉交互层声明（Floating UI，直接在 hostWin/hostDoc 下运行） ─────
    (function (window, document, globalThis) {
        ${cleanFloatingJsCode}

        if (globalThis.CPF) {
            hostWin.CPF = globalThis.CPF;
            window.CPF = globalThis.CPF;
        }
    })(hostWin, hostDoc, hostWin);

    // 全局兜底入口：任何入口拿不到 CPF 时都能用
    hostWin.__CPF_FORCE_OPEN__ = () => {
        try {
            if (hostWin.CPF?.openPanel) hostWin.CPF.openPanel();
        } catch (e) {
            console.warn('[CPF] force open 失败', e);
        }
    };

    // ── 3. 业务逻辑层（ContinuityPorter Core，直接在 hostWin/hostDoc 下运行） ──────
    (function (window, document, globalThis) {
        ${cleanIndexCode}

        try {
            exposeApi();
        } catch (e) {
            console.warn('[ContinuityPorter] exposeApi early call warning', e);
        }

        if (window.ContinuityPorter) {
            hostWin.ContinuityPorter = window.ContinuityPorter;
        }

        async function startApp() {
            try {
                await init();
            } catch (e) {
                console.error('[ContinuityPorter] Core init error', e);
            }
            try {
                const initFloat = hostWin.CPF?.initFloating || globalThis.CPF?.initFloating;
                if (typeof initFloat === 'function') {
                    await initFloat();
                }
            } catch (e) {
                console.error('[ContinuityPorter] Floating init error', e);
            }
        }

        function attemptMount(retries = 0) {
            if (document.body) {
                startApp();
            } else if (retries < 30) {
                setTimeout(() => attemptMount(retries + 1), 200);
            }
        }

        attemptMount(0);
        setTimeout(() => attemptMount(0), 1200);
    })(hostWin, hostDoc, hostWin);

    // ── 4. 仿照奶数据库：在 SillyTavern 扩展菜单 (#extensionsMenu) 注入唤起项 ───
    function registerExtensionsMenuButton(retries = 0) {
        const menu = hostDoc.getElementById('extensionsMenu');
        if (!menu) {
            if (retries < 25) {
                setTimeout(() => registerExtensionsMenuButton(retries + 1), 1000);
            }
            return;
        }
        const ITEM_ID = 'cpf-extensions-menu-item';
        if (hostDoc.getElementById(ITEM_ID)) return;

        const container = hostDoc.createElement('div');
        container.className = 'extension_container interactable';
        container.id = ITEM_ID;
        container.tabIndex = 0;

        const item = hostDoc.createElement('div');
        item.className = 'list-group-item flex-container flexGap5 interactable';
        item.title = '打开 Continuity Porter 老角色搬运悬浮台';
        item.style.cursor = 'pointer';
        item.innerHTML = '<div class="fa-fw fa-solid fa-book-bookmark extensionsMenuExtensionButton" style="color:#38bdf8;"></div><span>老角色搬运 (Continuity)</span>';

        item.onclick = (ev) => {
            ev.stopPropagation();
            const exMenuBtn = hostDoc.getElementById('extensionsMenuButton');
            if (exMenuBtn && menu.style.display !== 'none') {
                exMenuBtn.click();
            }
            try {
                if (hostWin.CPF?.openPanel) hostWin.CPF.openPanel();
                else if (typeof hostWin.__CPF_FORCE_OPEN__ === 'function') hostWin.__CPF_FORCE_OPEN__();
                else console.warn('[CPF] 菜单点击：CPF 尚未就绪');
            } catch (e) {
                console.warn('[CPF] 菜单打开失败', e);
            }
        };

        container.appendChild(item);
        menu.appendChild(container);
        console.log('[ContinuityPorter] 菜单入口已注册到 #extensionsMenu');
    }
    registerExtensionsMenuButton();

    // ── 5. 注册酒馆助手脚本按钮回调 ──────────────────────────────────
    try {
        if (typeof getButtonEvent === 'function' && typeof eventOn === 'function') {
            const evt = getButtonEvent('老角色搬运');
            if (evt) {
                eventOn(evt, () => {
                    if (hostWin.CPF?.togglePanel) hostWin.CPF.togglePanel();
                });
            }
        }
    } catch {}
})();
`;

// 生成酒馆助手严格标准 JSON 格式 (符合 TavernHelper 1.18+ RFC4122 UUID 规范与 button schema)
const scriptJson = {
    type: 'script',
    enabled: true,
    name: 'Continuity Porter · 老角色搬运',
    id: '2d84a19f-3cde-4e48-83e3-c46e4d36d598',
    content: userscriptContent,
    info: '跨角色卡的真·连续性迁移。立传（萃取老卡记忆）+ 托生（写入新卡世界书）+ 4套高颜值美化主题悬浮台。已全面优化移动端与酒馆1.18兼容。',
    button: {
        enabled: true,
        buttons: [
            {
                name: '老角色搬运',
                visible: true,
            },
        ],
    },
    data: {},
    export_with: {
        data: true,
        button: true,
    },
};

fs.writeFileSync(outputPath, JSON.stringify(scriptJson, null, 2), 'utf8');
fs.writeFileSync(userJsPath, userscriptContent, 'utf8');

const sizeKb = (fs.statSync(outputPath).size / 1024).toFixed(1);
const userJsSizeKb = (fs.statSync(userJsPath).size / 1024).toFixed(1);
console.log(`[Bundle] 成功生成酒馆助手脚本 -> ${outputPath} (${sizeKb} KB)`);
console.log(`[Bundle] 成功生成通用油猴脚本 -> ${userJsPath} (${userJsSizeKb} KB)`);
