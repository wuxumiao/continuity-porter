// ==UserScript==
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
        styleEl.textContent = "/* ==========================================================================\n   Continuity Porter · 悬浮层视觉核心 (floating.css · 高定美化版)\n   \n   包含 4 大精调主题（黑曜科技 / 幻紫魅影 / 暖阳琥珀 / 极光冰晶）：\n   · 采用毛玻璃拟态（Backdrop-Filter Acrylic）与现代流光边缘\n   · 选项卡（Tabs）分段导航与紧凑卡片排版\n   · 拟物轻动效与无障碍降级\n   · 严格作用域隔离（.cpf-scope / --cpf-*）绝不污染 SillyTavern 全局样式\n   ========================================================================== */\n\n/* --------------------------------------------------------------------------\n   0. 主题设计系统 (Design Tokens)\n   -------------------------------------------------------------------------- */\n\n.cpf-scope,\n.cpf-panel {\n    /* 基础通用尺寸与动效 */\n    --cpf-ball-size: 54px;\n    --cpf-panel-w: clamp(390px, 36vw, 440px);\n    --cpf-panel-w-min: calc(100vw - 28px);\n    --cpf-panel-h-max: min(82vh, 740px);\n    --cpf-strip-h: 46px;\n\n    --cpf-r-xs: 4px;\n    --cpf-r-sm: 8px;\n    --cpf-r-md: 12px;\n    --cpf-r-lg: 16px;\n    --cpf-r-pill: 999px;\n\n    --cpf-t-fast: 120ms;\n    --cpf-t-base: 220ms;\n    --cpf-t-slow: 360ms;\n    --cpf-ease: cubic-bezier(0.16, 1, 0.3, 1);\n    --cpf-ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1);\n\n    --cpf-mono: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', 'SFMono-Regular', Consolas, Menlo, monospace;\n    --cpf-sans: 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Segoe UI', system-ui, -apple-system, sans-serif;\n\n    font-family: var(--cpf-sans);\n    -webkit-font-smoothing: antialiased;\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 1：黑曜科技 (Obsidian Cyber) —— 默认推荐\n   深邃碳晶底板 + 电光青蓝与翡翠流光 + 极客 HUD 终端\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope,\n.cpf-scope[data-theme=\"obsidian\"],\n.cpf-panel[data-theme=\"obsidian\"] {\n    --cpf-bg-base: #0c1017;\n    --cpf-bg-panel: rgba(13, 17, 24, 0.92);\n    --cpf-bg-card: rgba(22, 29, 42, 0.65);\n    --cpf-bg-card-hover: rgba(30, 41, 60, 0.85);\n    --cpf-bg-input: rgba(16, 22, 33, 0.9);\n    --cpf-bg-input-focus: rgba(20, 28, 44, 0.98);\n    --cpf-bg-log: #080b10;\n\n    --cpf-line: rgba(56, 189, 248, 0.16);\n    --cpf-line-strong: rgba(56, 189, 248, 0.35);\n    --cpf-line-soft: rgba(255, 255, 255, 0.06);\n\n    --cpf-accent: #00f0ff;\n    --cpf-accent-glow: rgba(0, 240, 255, 0.35);\n    --cpf-primary: #0284c7;\n    --cpf-primary-hi: #38bdf8;\n    --cpf-primary-glow: rgba(56, 189, 248, 0.3);\n    --cpf-primary-grad: linear-gradient(135deg, #0284c7 0%, #0ea5e9 50%, #38bdf8 100%);\n\n    --cpf-ok: #10b981;\n    --cpf-ok-glow: rgba(16, 185, 129, 0.35);\n    --cpf-warn: #f59e0b;\n    --cpf-err: #ef4444;\n\n    --cpf-text: #f0f6fc;\n    --cpf-text-dim: #94a3b8;\n    --cpf-text-mute: #64748b;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #1e293b 0%, #0f172a 60%, #020617 100%);\n    --cpf-ball-accent: #00f0ff;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 255, 255, 0.1) inset,\n        0 24px 60px -12px rgba(0, 0, 0, 0.85),\n        0 8px 24px -6px rgba(0, 240, 255, 0.12);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.22) inset,\n        0 4px 12px var(--cpf-primary-glow);\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 2：幻紫魅影 (Tokyo Violet)\n   夜行霓虹深紫 + 赛博品红粉紫 + 梦幻极光弥散\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope[data-theme=\"violet\"],\n.cpf-panel[data-theme=\"violet\"] {\n    --cpf-bg-base: #0f0919;\n    --cpf-bg-panel: rgba(16, 9, 28, 0.93);\n    --cpf-bg-card: rgba(30, 16, 52, 0.65);\n    --cpf-bg-card-hover: rgba(44, 24, 76, 0.85);\n    --cpf-bg-input: rgba(22, 12, 38, 0.9);\n    --cpf-bg-input-focus: rgba(32, 18, 56, 0.98);\n    --cpf-bg-log: #0a0512;\n\n    --cpf-line: rgba(168, 85, 247, 0.22);\n    --cpf-line-strong: rgba(168, 85, 247, 0.45);\n    --cpf-line-soft: rgba(255, 255, 255, 0.06);\n\n    --cpf-accent: #ec4899;\n    --cpf-accent-glow: rgba(236, 72, 153, 0.35);\n    --cpf-primary: #9333ea;\n    --cpf-primary-hi: #c084fc;\n    --cpf-primary-glow: rgba(168, 85, 247, 0.35);\n    --cpf-primary-grad: linear-gradient(135deg, #9333ea 0%, #a855f7 50%, #ec4899 100%);\n\n    --cpf-ok: #34d399;\n    --cpf-ok-glow: rgba(52, 211, 153, 0.35);\n    --cpf-warn: #fbbf24;\n    --cpf-err: #f43f5e;\n\n    --cpf-text: #fdf4ff;\n    --cpf-text-dim: #d8b4fe;\n    --cpf-text-mute: #9382ab;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #3b1d62 0%, #1c0f33 60%, #0b0416 100%);\n    --cpf-ball-accent: #ec4899;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 255, 255, 0.12) inset,\n        0 24px 60px -12px rgba(8, 2, 16, 0.9),\n        0 8px 24px -6px rgba(168, 85, 247, 0.18);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.25) inset,\n        0 4px 14px var(--cpf-primary-glow);\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 3：暖阳琥珀 (Warm Amber)\n   旧电台古董档案 + 暖金流光 + 沉稳温润书斋质感\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope[data-theme=\"amber\"],\n.cpf-panel[data-theme=\"amber\"] {\n    --cpf-bg-base: #17130e;\n    --cpf-bg-panel: rgba(24, 20, 16, 0.95);\n    --cpf-bg-card: rgba(38, 31, 24, 0.7);\n    --cpf-bg-card-hover: rgba(52, 42, 32, 0.88);\n    --cpf-bg-input: rgba(28, 22, 17, 0.92);\n    --cpf-bg-input-focus: rgba(38, 30, 22, 0.98);\n    --cpf-bg-log: #110e0a;\n\n    --cpf-line: rgba(245, 158, 11, 0.2);\n    --cpf-line-strong: rgba(245, 158, 11, 0.45);\n    --cpf-line-soft: rgba(245, 158, 11, 0.08);\n\n    --cpf-accent: #f59e0b;\n    --cpf-accent-glow: rgba(245, 158, 11, 0.35);\n    --cpf-primary: #d97706;\n    --cpf-primary-hi: #fbbf24;\n    --cpf-primary-glow: rgba(245, 158, 11, 0.35);\n    --cpf-primary-grad: linear-gradient(135deg, #b45309 0%, #d97706 50%, #f59e0b 100%);\n\n    --cpf-ok: #10b981;\n    --cpf-ok-glow: rgba(16, 185, 129, 0.35);\n    --cpf-warn: #f59e0b;\n    --cpf-err: #ef4444;\n\n    --cpf-text: #fef3c7;\n    --cpf-text-dim: #d4c3a3;\n    --cpf-text-mute: #99876e;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #452e18 0%, #24180c 60%, #110b05 100%);\n    --cpf-ball-accent: #f59e0b;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 245, 220, 0.12) inset,\n        0 24px 60px -12px rgba(10, 7, 4, 0.92),\n        0 8px 24px -6px rgba(245, 158, 11, 0.15);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.25) inset,\n        0 4px 12px var(--cpf-primary-glow);\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 4：极光冰晶 (Nordic Frost)\n   北欧冰霜磨砂毛玻璃 + 通透天蓝 + 清新高对比度\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope[data-theme=\"frost\"],\n.cpf-panel[data-theme=\"frost\"] {\n    --cpf-bg-base: #0b1118;\n    --cpf-bg-panel: rgba(15, 23, 42, 0.88);\n    --cpf-bg-card: rgba(30, 41, 59, 0.65);\n    --cpf-bg-card-hover: rgba(45, 60, 85, 0.85);\n    --cpf-bg-input: rgba(15, 23, 42, 0.9);\n    --cpf-bg-input-focus: rgba(22, 33, 58, 0.98);\n    --cpf-bg-log: #070d14;\n\n    --cpf-line: rgba(255, 255, 255, 0.15);\n    --cpf-line-strong: rgba(56, 189, 248, 0.4);\n    --cpf-line-soft: rgba(255, 255, 255, 0.07);\n\n    --cpf-accent: #38bdf8;\n    --cpf-accent-glow: rgba(56, 189, 248, 0.35);\n    --cpf-primary: #0284c7;\n    --cpf-primary-hi: #38bdf8;\n    --cpf-primary-glow: rgba(56, 189, 248, 0.3);\n    --cpf-primary-grad: linear-gradient(135deg, #0369a1 0%, #0284c7 50%, #38bdf8 100%);\n\n    --cpf-ok: #2dd4bf;\n    --cpf-ok-glow: rgba(45, 212, 191, 0.35);\n    --cpf-warn: #fbbf24;\n    --cpf-err: #f43f5e;\n\n    --cpf-text: #f8fafc;\n    --cpf-text-dim: #cbd5e1;\n    --cpf-text-mute: #8195af;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #1e3a5f 0%, #0f2038 60%, #06101c 100%);\n    --cpf-ball-accent: #38bdf8;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 255, 255, 0.2) inset,\n        0 24px 60px -12px rgba(2, 6, 23, 0.85),\n        0 8px 24px -6px rgba(56, 189, 248, 0.15);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.3) inset,\n        0 4px 12px var(--cpf-primary-glow);\n}\n\n/* --------------------------------------------------------------------------\n   1. 悬浮球 #cpf-ball\n   -------------------------------------------------------------------------- */\n\n.cpf-ball {\n    position: fixed;\n    right: 28px;\n    bottom: 96px;\n    z-index: 999999 !important;\n\n    width: var(--cpf-ball-size);\n    height: var(--cpf-ball-size);\n    border-radius: 50%;\n    border: 1px solid var(--cpf-line-strong);\n    padding: 0;\n    margin: 0;\n    display: grid;\n    place-items: center;\n\n    cursor: grab;\n    touch-action: none;\n    user-select: none;\n    -webkit-user-select: none;\n    -webkit-tap-highlight-color: transparent;\n\n    color: var(--cpf-text-inv);\n    background: var(--cpf-ball-grad);\n    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5), 0 0 0 1px var(--cpf-line);\n    outline: none;\n\n    backdrop-filter: blur(12px);\n    transition:\n        transform var(--cpf-t-fast) var(--cpf-ease),\n        box-shadow var(--cpf-t-base) var(--cpf-ease),\n        border-color var(--cpf-t-base) var(--cpf-ease);\n    will-change: transform;\n}\n\n/* 呼吸外光晕 */\n.cpf-ball::before {\n    content: '';\n    position: absolute;\n    inset: -8px;\n    border-radius: 50%;\n    pointer-events: none;\n    background: radial-gradient(circle, var(--cpf-ball-accent) 0%, transparent 70%);\n    opacity: 0.28;\n    filter: blur(6px);\n    animation: cpf-breathe 4.2s var(--cpf-ease) infinite;\n}\n\n/* 旋转外轨环 */\n.cpf-ball .cpf-ball-rings {\n    position: absolute;\n    inset: -4px;\n    border-radius: 50%;\n    pointer-events: none;\n    border: 1.5px solid transparent;\n    border-top-color: var(--cpf-ball-accent);\n    border-right-color: var(--cpf-ball-accent);\n    opacity: 0.65;\n    animation: cpf-sweep 8s linear infinite;\n}\n\n.cpf-ball-icon {\n    position: relative;\n    z-index: 1;\n    width: 26px;\n    height: 26px;\n    display: block;\n    pointer-events: none;\n    color: var(--cpf-text);\n    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.6));\n    transition: transform var(--cpf-t-base) var(--cpf-ease);\n}\n\n/* 悬浮球右上角数字胶囊 Badge */\n.cpf-ball-badge {\n    position: absolute;\n    top: -3px;\n    right: -3px;\n    z-index: 2;\n    pointer-events: none;\n    display: none;\n    align-items: center;\n    justify-content: center;\n    min-width: 19px;\n    height: 19px;\n    padding: 0 5px;\n    border-radius: var(--cpf-r-pill);\n    font-family: var(--cpf-mono);\n    font-size: 10px;\n    font-weight: 700;\n    line-height: 1;\n    color: #fff;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4), 0 0 0 1.5px var(--cpf-bg-base);\n}\n\n.cpf-ball-badge.cpf-show {\n    display: flex;\n}\n\n.cpf-ball:hover {\n    transform: scale(1.06);\n    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.6), 0 0 16px var(--cpf-accent-glow);\n    border-color: var(--cpf-ball-accent);\n}\n\n.cpf-ball:hover .cpf-ball-icon {\n    transform: rotate(25deg);\n}\n\n.cpf-ball:active {\n    cursor: grabbing;\n    transform: scale(0.96);\n}\n\n.cpf-ball.cpf-dragging {\n    cursor: grabbing;\n    transform: scale(0.92);\n    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.7);\n}\n\n.cpf-ball.cpf-active {\n    border-color: var(--cpf-ball-accent);\n    box-shadow: 0 0 0 2px var(--cpf-ball-accent), 0 8px 24px rgba(0, 0, 0, 0.6);\n}\n\n.cpf-ball.cpf-busy .cpf-ball-icon {\n    animation: cpf-icon-pulse 1.2s var(--cpf-ease) infinite;\n    color: var(--cpf-accent);\n}\n\n/* --------------------------------------------------------------------------\n   2. 悬浮窗根容器 #cpf-panel\n   -------------------------------------------------------------------------- */\n\n.cpf-panel {\n    position: fixed;\n    right: 28px;\n    bottom: calc(96px + var(--cpf-ball-size) + 14px);\n    z-index: 999998 !important;\n\n    width: var(--cpf-panel-w);\n    max-width: var(--cpf-panel-w-min);\n    max-height: var(--cpf-panel-h-max);\n\n    display: none;\n    flex-direction: column;\n    overflow: hidden;\n    box-sizing: border-box;\n\n    font-family: var(--cpf-sans);\n    font-size: 13px;\n    line-height: 1.5;\n    color: var(--cpf-text);\n\n    background-color: var(--cpf-bg-panel);\n    backdrop-filter: blur(20px) saturate(160%);\n    -webkit-backdrop-filter: blur(20px) saturate(160%);\n    border-radius: var(--cpf-r-lg);\n    box-shadow: var(--cpf-shadow-panel);\n\n    transform-origin: 100% 100%;\n    transform: translate3d(0, 14px, 0) scale(0.96);\n    opacity: 0;\n    transition:\n        opacity var(--cpf-t-base) var(--cpf-ease),\n        transform var(--cpf-t-base) var(--cpf-ease);\n}\n\n.cpf-panel.cpf-open {\n    display: flex;\n    opacity: 1;\n    transform: translate3d(0, 0, 0) scale(1);\n}\n\n.cpf-panel.cpf-dragging {\n    transition: none;\n    box-shadow: 0 28px 70px -14px rgba(0, 0, 0, 0.9), 0 0 0 1px var(--cpf-line-strong);\n}\n\n.cpf-panel *,\n.cpf-panel *::before,\n.cpf-panel *::after {\n    box-sizing: border-box;\n}\n\n/* --------------------------------------------------------------------------\n   3. 头部 #cpf-header 与 主题切换菜单\n   -------------------------------------------------------------------------- */\n\n.cpf-header {\n    flex: 0 0 auto;\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    height: 46px;\n    padding: 0 12px 0 14px;\n\n    cursor: grab;\n    background: linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0) 100%);\n    border-bottom: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-lg) var(--cpf-r-lg) 0 0;\n}\n\n.cpf-header-left {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    min-width: 0;\n}\n\n.cpf-status-dot {\n    width: 8px;\n    height: 8px;\n    border-radius: 50%;\n    background: var(--cpf-ok);\n    box-shadow: 0 0 8px var(--cpf-ok-glow);\n    animation: cpf-rec-blink 3s steps(1, end) infinite;\n}\n\n.cpf-title {\n    font-size: 12px;\n    font-weight: 700;\n    letter-spacing: 0.08em;\n    text-transform: uppercase;\n    color: var(--cpf-text);\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\n\n.cpf-badge {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    height: 18px;\n    padding: 0 7px;\n    border-radius: var(--cpf-r-pill);\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    font-weight: 600;\n    line-height: 1;\n    color: var(--cpf-primary-hi);\n    background: rgba(56, 189, 248, 0.12);\n    border: 1px solid var(--cpf-line);\n}\n\n.cpf-header-right {\n    display: flex;\n    align-items: center;\n    gap: 6px;\n}\n\n/* 头部操作小按钮 */\n.cpf-hbtn {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    height: 26px;\n    padding: 0 8px;\n    cursor: pointer;\n    color: var(--cpf-text-dim);\n    background: rgba(255, 255, 255, 0.04);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-hbtn:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.1);\n    border-color: var(--cpf-line-strong);\n}\n\n.cpf-hbtn:active {\n    transform: scale(0.94);\n}\n\n.cpf-hbtn-theme {\n    gap: 5px;\n    font-size: 11.5px;\n    font-weight: 600;\n    padding: 0 8px;\n}\n\n.cpf-hbtn-theme .cpf-theme-icon {\n    font-size: 13px;\n}\n\n.cpf-minimize,\n.cpf-close {\n    width: 26px;\n    padding: 0;\n}\n\n.cpf-close:hover {\n    color: #fff;\n    background: var(--cpf-err);\n    border-color: var(--cpf-err);\n}\n\n/* 主题选择浮动菜单 */\n.cpf-theme-menu {\n    position: absolute;\n    top: calc(100% + 6px);\n    right: 12px;\n    z-index: 100;\n    width: 220px;\n    display: none;\n    flex-direction: column;\n    gap: 4px;\n    padding: 6px;\n    background: var(--cpf-bg-panel);\n    backdrop-filter: blur(24px) saturate(180%);\n    -webkit-backdrop-filter: blur(24px) saturate(180%);\n    border: 1px solid var(--cpf-line-strong);\n    border-radius: var(--cpf-r-md);\n    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.7);\n}\n\n.cpf-theme-menu.cpf-show {\n    display: flex;\n    animation: cpf-menu-enter var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-theme-opt {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    padding: 7px 9px;\n    border-radius: var(--cpf-r-sm);\n    cursor: pointer;\n    transition: background var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-theme-opt:hover {\n    background: var(--cpf-bg-card-hover);\n}\n\n.cpf-theme-opt.cpf-active {\n    background: var(--cpf-bg-card-hover);\n    border: 1px solid var(--cpf-line-strong);\n}\n\n.cpf-theme-opt-icon {\n    font-size: 18px;\n}\n\n.cpf-theme-opt-info {\n    flex: 1 1 auto;\n    min-width: 0;\n}\n\n.cpf-theme-opt-name {\n    font-size: 12px;\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-theme-opt-desc {\n    font-size: 10px;\n    color: var(--cpf-text-mute);\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\n\n/* --------------------------------------------------------------------------\n   4. 分段导航条 #cpf-nav\n   -------------------------------------------------------------------------- */\n\n.cpf-nav {\n    flex: 0 0 auto;\n    display: grid;\n    grid-template-columns: repeat(5, 1fr);\n    gap: 3px;\n    padding: 6px 10px;\n    background: rgba(0, 0, 0, 0.15);\n    border-bottom: 1px solid var(--cpf-line-soft);\n}\n\n.cpf-nav-btn {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: 4px;\n    height: 30px;\n    padding: 0 4px;\n    font-family: var(--cpf-sans);\n    font-size: 11.5px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n    background: transparent;\n    border: 1px solid transparent;\n    border-radius: var(--cpf-r-sm);\n    cursor: pointer;\n    white-space: nowrap;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-nav-btn:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.05);\n}\n\n.cpf-nav-btn.cpf-active {\n    color: var(--cpf-text-inv);\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-line-strong);\n    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);\n}\n\n.cpf-nav-icon {\n    font-size: 13px;\n}\n\n/* --------------------------------------------------------------------------\n   5. 主体容器 #cpf-body 与 选项卡显隐控制\n   -------------------------------------------------------------------------- */\n\n.cpf-body {\n    flex: 1 1 auto;\n    min-height: 0;\n    overflow-y: auto;\n    overflow-x: hidden;\n    padding: 12px 14px 14px;\n    overscroll-behavior: contain;\n    scrollbar-width: thin;\n    scrollbar-color: var(--cpf-line-strong) transparent;\n}\n\n.cpf-body::-webkit-scrollbar {\n    width: 6px;\n}\n\n.cpf-body::-webkit-scrollbar-thumb {\n    background: var(--cpf-line-strong);\n    border-radius: var(--cpf-r-pill);\n}\n\n/* 选项卡内容过滤：非激活分区平滑隐藏 */\n.cpf-body.cpf-tab-source .cpf-section:not(.cpf-section-source),\n.cpf-body.cpf-tab-lib .cpf-section:not(.cpf-section-lib),\n.cpf-body.cpf-tab-write .cpf-section:not(.cpf-section-write),\n.cpf-body.cpf-tab-out .cpf-section:not(.cpf-section-out) {\n    display: none !important;\n}\n\n/* 平铺模式全部展示 */\n.cpf-body.cpf-tab-all .cpf-section {\n    display: block !important;\n    margin-bottom: 20px;\n}\n\n/* --------------------------------------------------------------------------\n   6. 业务分区与卡片 .cpf-section\n   -------------------------------------------------------------------------- */\n\n.cpf-section {\n    margin: 0;\n}\n\n.cpf-section-title {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    margin: 0 0 10px;\n    padding-bottom: 6px;\n    font-size: 11.5px;\n    font-weight: 700;\n    letter-spacing: 0.06em;\n    color: var(--cpf-text-dim);\n    border-bottom: 1px dashed var(--cpf-line);\n}\n\n.cpf-section-title::before {\n    content: attr(data-step);\n    display: inline-grid;\n    place-items: center;\n    width: 18px;\n    height: 18px;\n    border-radius: var(--cpf-r-xs);\n    font-family: var(--cpf-mono);\n    font-size: 10px;\n    font-weight: 700;\n    color: #fff;\n    background: var(--cpf-primary-grad);\n}\n\n/* 行式字段排版 */\n.cpf-field {\n    display: flex;\n    flex-direction: column;\n    gap: 5px;\n    margin-bottom: 10px;\n}\n\n.cpf-field-grid {\n    display: grid;\n    grid-template-columns: 1fr 1fr;\n    gap: 10px;\n    margin-bottom: 10px;\n}\n\n.cpf-label {\n    font-size: 12px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n}\n\n.cpf-input-group {\n    display: flex;\n    gap: 6px;\n}\n\n/* 表单输入框与下拉选择框 */\n.cpf-input,\n.cpf-select {\n    width: 100%;\n    height: 32px;\n    padding: 0 10px;\n    margin: 0;\n    font-family: var(--cpf-sans);\n    font-size: 12.5px;\n    line-height: 30px;\n    color: var(--cpf-text);\n    background-color: var(--cpf-bg-input);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    appearance: none;\n    -webkit-appearance: none;\n    outline: none;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-input:hover,\n.cpf-select:hover {\n    border-color: var(--cpf-line-strong);\n}\n\n.cpf-input:focus,\n.cpf-select:focus {\n    background-color: var(--cpf-bg-input-focus);\n    border-color: var(--cpf-primary-hi);\n    box-shadow: 0 0 0 3px var(--cpf-primary-glow);\n}\n\n.cpf-input-num {\n    font-family: var(--cpf-mono);\n}\n\n.cpf-select {\n    padding-right: 28px;\n    background-image:\n        linear-gradient(45deg, transparent 50%, var(--cpf-text-dim) 50%),\n        linear-gradient(135deg, var(--cpf-text-dim) 50%, transparent 50%);\n    background-position:\n        calc(100% - 15px) calc(50% - 1px),\n        calc(100% - 10px) calc(50% - 1px);\n    background-size: 5px 5px, 5px 5px;\n    background-repeat: no-repeat;\n    cursor: pointer;\n}\n\n.cpf-select option {\n    background-color: var(--cpf-bg-base);\n    color: var(--cpf-text);\n}\n\n/* 拟物滑动开关 (iOS/Fluent Style Switch) */\n.cpf-switch {\n    display: inline-flex;\n    align-items: center;\n    gap: 8px;\n    cursor: pointer;\n    user-select: none;\n}\n\n.cpf-switch .cpf-checkbox {\n    position: absolute;\n    opacity: 0;\n    width: 0;\n    height: 0;\n}\n\n.cpf-slider {\n    position: relative;\n    display: inline-block;\n    width: 34px;\n    height: 18px;\n    background-color: rgba(255, 255, 255, 0.12);\n    border-radius: var(--cpf-r-pill);\n    border: 1px solid var(--cpf-line);\n    transition: all var(--cpf-t-base) var(--cpf-ease);\n}\n\n.cpf-slider::before {\n    content: '';\n    position: absolute;\n    height: 14px;\n    width: 14px;\n    left: 1px;\n    bottom: 1px;\n    background-color: #fff;\n    border-radius: 50%;\n    transition: transform var(--cpf-t-base) var(--cpf-ease-bounce);\n    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);\n}\n\n.cpf-switch .cpf-checkbox:checked + .cpf-slider {\n    background: var(--cpf-primary-grad);\n    border-color: var(--cpf-primary-hi);\n}\n\n.cpf-switch .cpf-checkbox:checked + .cpf-slider::before {\n    transform: translateX(16px);\n}\n\n.cpf-switch-label {\n    font-size: 12px;\n    color: var(--cpf-text-dim);\n}\n\n/* --------------------------------------------------------------------------\n   6.5 多模块自选卡片与 API 配置面板\n   -------------------------------------------------------------------------- */\n\n.cpf-modules {\n    display: flex;\n    flex-direction: column;\n    gap: 8px;\n    margin: 8px 0;\n}\n\n.cpf-module-card {\n    display: flex;\n    flex-direction: column;\n    gap: 8px;\n    padding: 10px 12px;\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-module-card:hover {\n    border-color: var(--cpf-line-strong);\n    background: var(--cpf-bg-card-hover);\n}\n\n.cpf-module-head {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n}\n\n.cpf-bold {\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-old-banner {\n    padding: 8px 10px;\n    margin-bottom: 10px;\n    border-radius: var(--cpf-r-sm);\n    font-size: 11.5px;\n    line-height: 1.45;\n    color: var(--cpf-text);\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line-strong);\n    word-break: break-word;\n}\n\n.cpf-old-banner-ok {\n    border-color: rgba(16, 185, 129, 0.35);\n    background: linear-gradient(90deg, rgba(16, 185, 129, 0.1) 0%, var(--cpf-bg-card) 100%);\n}\n\n.cpf-old-banner-warn {\n    border-color: rgba(245, 158, 11, 0.4);\n    background: linear-gradient(90deg, rgba(245, 158, 11, 0.12) 0%, var(--cpf-bg-card) 100%);\n    color: var(--cpf-warn);\n}\n\n.cpf-mini-hint {\n    font-size: 11px;\n    line-height: 1.4;\n    color: var(--cpf-text-mute);\n    margin: 2px 0 4px;\n}\n\n.cpf-badge-status {\n    display: inline-flex;\n    align-items: center;\n    gap: 4px;\n    padding: 2px 7px;\n    border-radius: var(--cpf-r-pill);\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    font-weight: 600;\n    line-height: 1;\n}\n\n.cpf-badge-ok {\n    color: var(--cpf-ok);\n    background: rgba(16, 185, 129, 0.12);\n    border: 1px solid rgba(16, 185, 129, 0.35);\n}\n\n.cpf-badge-muted {\n    color: var(--cpf-text-mute);\n    background: rgba(255, 255, 255, 0.05);\n    border: 1px solid var(--cpf-line);\n}\n\n.cpf-custom-api-box {\n    margin-top: 6px;\n    padding: 10px;\n    background: rgba(0, 0, 0, 0.2);\n    border: 1px dashed var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n}\n\n/* 契合新世界观适配卡片 */\n.cpf-adapt-card {\n    border-color: rgba(56, 189, 248, 0.28);\n    background: linear-gradient(180deg, rgba(56, 189, 248, 0.05) 0%, var(--cpf-bg-card) 100%);\n}\n\n.cpf-adapt-sub {\n    margin-top: 4px;\n}\n\n.cpf-mode-pills {\n    display: flex;\n    gap: 4px;\n    background: rgba(0, 0, 0, 0.25);\n    padding: 3px;\n    border-radius: var(--cpf-r-sm);\n    border: 1px solid var(--cpf-line);\n}\n\n.cpf-mode-pill {\n    flex: 1 1 0;\n    height: 26px;\n    padding: 0 6px;\n    font-size: 11px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n    background: transparent;\n    border: none;\n    border-radius: var(--cpf-r-xs);\n    cursor: pointer;\n    white-space: nowrap;\n    text-align: center;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-mode-pill:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.06);\n}\n\n.cpf-mode-pill.cpf-active {\n    color: var(--cpf-text-inv);\n    background: var(--cpf-bg-card-hover);\n    border: 1px solid var(--cpf-line-strong);\n    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);\n}\n\n/* 抽奖 Gacha 界面 */\n.cpf-gacha-box {\n    display: flex;\n    flex-direction: column;\n    gap: 6px;\n    padding: 8px 10px;\n    background: rgba(0, 0, 0, 0.22);\n    border: 1px dashed var(--cpf-line-strong);\n    border-radius: var(--cpf-r-sm);\n}\n\n.cpf-gacha-top {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n}\n\n.cpf-dice-btn {\n    height: 26px;\n    padding: 0 10px;\n    font-size: 11.5px;\n    font-weight: 700;\n    color: #fff;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 2px 8px var(--cpf-primary-glow);\n    border: none;\n}\n\n.cpf-dice-anim {\n    animation: cpf-dice-shake 0.4s ease;\n}\n\n.cpf-gacha-tip {\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-gacha-card {\n    padding: 8px 10px;\n    border-radius: var(--cpf-r-xs);\n    background: var(--cpf-bg-input);\n    border: 1px solid var(--cpf-line);\n    font-size: 11.5px;\n    line-height: 1.5;\n    color: var(--cpf-text);\n    transition: all var(--cpf-t-base) var(--cpf-ease);\n}\n\n.cpf-gacha-spin {\n    animation: cpf-card-pop 0.35s var(--cpf-ease);\n    border-color: var(--cpf-accent);\n    box-shadow: 0 0 12px var(--cpf-accent-glow);\n}\n\n@keyframes cpf-dice-shake {\n    0%, 100% { transform: rotate(0deg) scale(1); }\n    25% { transform: rotate(-25deg) scale(1.15); }\n    75% { transform: rotate(25deg) scale(1.15); }\n}\n\n@keyframes cpf-card-pop {\n    0% { transform: scale(0.96); opacity: 0.7; }\n    50% { transform: scale(1.02); }\n    100% { transform: scale(1); opacity: 1; }\n}\n\n/* 一键转移 Hero 按钮 */\n.cpf-btn-hero {\n    font-size: 13.5px;\n    letter-spacing: 0.03em;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 4px 16px var(--cpf-primary-glow), 0 1px 0 rgba(255, 255, 255, 0.3) inset;\n    position: relative;\n    overflow: hidden;\n}\n\n.cpf-btn-hero::after {\n    content: '';\n    position: absolute;\n    top: 0;\n    left: -100%;\n    width: 60%;\n    height: 100%;\n    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.25), transparent);\n    transform: skewX(-20deg);\n    transition: left 0.6s ease;\n}\n\n.cpf-btn-hero:hover::after {\n    left: 150%;\n}\n\n.cpf-btn-hero:hover:not(:disabled) {\n    box-shadow: 0 6px 22px var(--cpf-primary-glow), 0 0 12px var(--cpf-accent-glow);\n    transform: translateY(-1px);\n}\n\n/* --------------------------------------------------------------------------\n   7. 按钮体系 .cpf-btn\n   -------------------------------------------------------------------------- */\n\n.cpf-btn {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: 6px;\n    height: 32px;\n    padding: 0 14px;\n    font-family: var(--cpf-sans);\n    font-size: 12.5px;\n    font-weight: 600;\n    line-height: 1;\n    white-space: nowrap;\n    cursor: pointer;\n    border-radius: var(--cpf-r-sm);\n    border: 1px solid transparent;\n    outline: none;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-btn:active {\n    transform: scale(0.98);\n}\n\n.cpf-btn:disabled {\n    cursor: not-allowed;\n    opacity: 0.5;\n    filter: grayscale(0.5);\n    transform: none;\n}\n\n.cpf-btn-primary {\n    color: #fff;\n    background: var(--cpf-primary-grad);\n    box-shadow: var(--cpf-shadow-btn);\n}\n\n.cpf-btn-primary:hover:not(:disabled) {\n    filter: brightness(1.1);\n    box-shadow: 0 4px 16px var(--cpf-primary-glow);\n}\n\n.cpf-btn-ghost {\n    color: var(--cpf-text);\n    background: var(--cpf-bg-card);\n    border-color: var(--cpf-line);\n}\n\n.cpf-btn-ghost:hover:not(:disabled) {\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-line-strong);\n}\n\n.cpf-btn-danger {\n    color: #fff;\n    background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%);\n    box-shadow: 0 2px 8px rgba(239, 68, 68, 0.35);\n}\n\n.cpf-btn-danger:hover:not(:disabled) {\n    filter: brightness(1.12);\n    box-shadow: 0 4px 14px rgba(239, 68, 68, 0.5);\n}\n\n.cpf-btn-square {\n    width: 32px;\n    padding: 0;\n}\n\n.cpf-btn-block {\n    width: 100%;\n    height: 36px;\n    font-size: 13.5px;\n}\n\n.cpf-btn-mini {\n    height: 20px;\n    padding: 0 6px;\n    font-size: 10.5px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n    background: rgba(255, 255, 255, 0.05);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-xs);\n    cursor: pointer;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-btn-mini:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.12);\n}\n\n.cpf-actions {\n    display: flex;\n    flex-wrap: wrap;\n    gap: 8px;\n    margin-top: 10px;\n}\n\n/* --------------------------------------------------------------------------\n   8. 档案库列表 #cpf-profile-list\n   -------------------------------------------------------------------------- */\n\n.cpf-profile-list {\n    display: flex;\n    flex-direction: column;\n    gap: 8px;\n    max-height: 240px;\n    overflow-y: auto;\n    padding: 2px;\n}\n\n.cpf-profile-row {\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 8px;\n    padding: 10px 12px;\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    cursor: pointer;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-profile-row:hover {\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-line-strong);\n    transform: translateY(-1px);\n}\n\n.cpf-profile-row.cpf-selected,\n.cpf-profile-row.cpf-active {\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-primary-hi);\n    box-shadow: 0 0 0 1px var(--cpf-primary-hi), 0 4px 12px var(--cpf-primary-glow);\n}\n\n.cpf-profile-main {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    min-width: 0;\n}\n\n.cpf-profile-name {\n    font-size: 13px;\n    font-weight: 600;\n    color: var(--cpf-text);\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\n\n.cpf-profile-meta {\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n    white-space: nowrap;\n}\n\n.cpf-profile-ops {\n    display: flex;\n    gap: 4px;\n}\n\n/* --------------------------------------------------------------------------\n   9. 预览编辑区 #cpf-preview\n   -------------------------------------------------------------------------- */\n\n.cpf-preview {\n    max-height: 300px;\n    overflow-y: auto;\n    padding: 10px;\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-md);\n}\n\n.cpf-preview-head {\n    margin-bottom: 12px;\n    padding-bottom: 8px;\n    border-bottom: 1px solid var(--cpf-line-soft);\n}\n\n.cpf-preview-title {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    margin-bottom: 4px;\n}\n\n.cpf-preview-name {\n    font-size: 14px;\n    font-weight: 700;\n    color: var(--cpf-text);\n}\n\n.cpf-preview-sub {\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-preview-secs {\n    display: flex;\n    flex-direction: column;\n    gap: 10px;\n}\n\n.cpf-preview-sec {\n    background: var(--cpf-bg-input);\n    border: 1px solid var(--cpf-line-soft);\n    border-radius: var(--cpf-r-sm);\n    padding: 8px;\n    transition: border-color var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-preview-sec.cpf-dirty {\n    border-color: var(--cpf-warn);\n}\n\n.cpf-section-head {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    margin-bottom: 6px;\n    font-size: 11px;\n}\n\n.cpf-section-left,\n.cpf-section-right {\n    display: flex;\n    align-items: center;\n    gap: 6px;\n}\n\n.cpf-section-tag {\n    font-family: var(--cpf-mono);\n    font-size: 9px;\n    font-weight: 700;\n    padding: 1px 4px;\n    border-radius: var(--cpf-r-xs);\n    background: rgba(255, 255, 255, 0.08);\n    color: var(--cpf-text-dim);\n}\n\n.cpf-section-label {\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-section-keys {\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-section-count {\n    font-family: var(--cpf-mono);\n    font-size: 10px;\n    color: var(--cpf-primary-hi);\n    padding: 1px 5px;\n    background: rgba(56, 189, 248, 0.1);\n    border-radius: var(--cpf-r-pill);\n}\n\n.cpf-preview-body {\n    width: 100%;\n    font-family: var(--cpf-mono);\n    font-size: 11.5px;\n    line-height: 1.6;\n    color: var(--cpf-text);\n    background: transparent;\n    border: none;\n    outline: none;\n    resize: vertical;\n    white-space: pre-wrap;\n    word-break: break-word;\n}\n\n/* --------------------------------------------------------------------------\n   10. 进度条 #cpf-progress\n   -------------------------------------------------------------------------- */\n\n.cpf-progress {\n    position: relative;\n    width: 100%;\n    height: 6px;\n    margin-bottom: 6px;\n    overflow: hidden;\n    border-radius: var(--cpf-r-pill);\n    background: rgba(255, 255, 255, 0.08);\n}\n\n.cpf-progress-fill {\n    width: 0%;\n    height: 100%;\n    border-radius: inherit;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 0 10px var(--cpf-primary-glow);\n    transition: width var(--cpf-t-slow) var(--cpf-ease);\n}\n\n.cpf-progress.cpf-running .cpf-progress-fill::after {\n    content: '';\n    position: absolute;\n    inset: 0;\n    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.6) 50%, transparent 100%);\n    animation: cpf-progress-sweep 1.2s linear infinite;\n}\n\n.cpf-progress-text {\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-dim);\n    min-height: 16px;\n    margin-bottom: 10px;\n}\n\n/* --------------------------------------------------------------------------\n   11. 终端调试日志 #cpf-log\n   -------------------------------------------------------------------------- */\n\n.cpf-out-tabs {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    margin: 8px 0 4px;\n}\n\n.cpf-out-tab-title {\n    font-size: 11px;\n    font-weight: 700;\n    letter-spacing: 0.04em;\n    color: var(--cpf-text-dim);\n}\n\n.cpf-log {\n    max-height: 150px;\n    overflow-y: auto;\n    padding: 8px 10px;\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    line-height: 1.6;\n    color: #cbd5e1;\n    background: var(--cpf-bg-log);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    white-space: pre-wrap;\n    word-break: break-all;\n}\n\n.cpf-log-line {\n    display: flex;\n    gap: 8px;\n    padding: 1px 0;\n}\n\n.cpf-log-time {\n    color: var(--cpf-text-mute);\n    flex: 0 0 auto;\n}\n\n.cpf-log-ok {\n    color: var(--cpf-ok);\n}\n\n.cpf-log-warn {\n    color: var(--cpf-warn);\n}\n\n.cpf-log-err {\n    color: var(--cpf-err);\n}\n\n.cpf-log-info {\n    color: var(--cpf-primary-hi);\n}\n\n/* --------------------------------------------------------------------------\n   12. 底部常驻栏 #cpf-footer\n   -------------------------------------------------------------------------- */\n\n.cpf-footer {\n    flex: 0 0 auto;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    height: 32px;\n    padding: 0 14px;\n    background: rgba(0, 0, 0, 0.2);\n    border-top: 1px solid var(--cpf-line-soft);\n    border-radius: 0 0 var(--cpf-r-lg) var(--cpf-r-lg);\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-footer-status {\n    display: flex;\n    align-items: center;\n    gap: 6px;\n}\n\n.cpf-status-light {\n    width: 6px;\n    height: 6px;\n    border-radius: 50%;\n    background: var(--cpf-ok);\n    box-shadow: 0 0 6px var(--cpf-ok-glow);\n}\n\n.cpf-status.cpf-status-busy ~ .cpf-status-light,\n.cpf-status-busy {\n    color: var(--cpf-warn);\n}\n\n.cpf-footer-meta {\n    display: flex;\n    align-items: center;\n    gap: 10px;\n}\n\n.cpf-hotkey-hint {\n    padding: 1px 5px;\n    background: rgba(255, 255, 255, 0.08);\n    border-radius: var(--cpf-r-xs);\n    color: var(--cpf-text-dim);\n}\n\n/* --------------------------------------------------------------------------\n   13. 标签与小徽章 .cpf-chip\n   -------------------------------------------------------------------------- */\n\n.cpf-chip {\n    display: inline-flex;\n    align-items: center;\n    gap: 4px;\n    height: 18px;\n    padding: 0 6px;\n    border-radius: var(--cpf-r-xs);\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    line-height: 18px;\n    color: var(--cpf-text-dim);\n    background: rgba(255, 255, 255, 0.06);\n    border: 1px solid var(--cpf-line-soft);\n}\n\n.cpf-chip-accent {\n    color: var(--cpf-primary-hi);\n    background: rgba(56, 189, 248, 0.12);\n    border-color: var(--cpf-line);\n}\n\n.cpf-chip-ok {\n    color: var(--cpf-ok);\n    background: rgba(16, 185, 129, 0.12);\n    border-color: rgba(16, 185, 129, 0.3);\n}\n\n/* --------------------------------------------------------------------------\n   14. 空态提示 .cpf-empty\n   -------------------------------------------------------------------------- */\n\n.cpf-empty {\n    display: flex;\n    flex-direction: column;\n    align-items: center;\n    justify-content: center;\n    gap: 6px;\n    padding: 24px 16px;\n    text-align: center;\n    border: 1px dashed var(--cpf-line);\n    border-radius: var(--cpf-r-md);\n    background: rgba(0, 0, 0, 0.12);\n}\n\n.cpf-empty-icon {\n    font-size: 24px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-empty-title {\n    font-size: 13px;\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-empty-text {\n    font-size: 11.5px;\n    color: var(--cpf-text-mute);\n}\n\n/* --------------------------------------------------------------------------\n   15. 最小化窄条状态 .cpf-minimized\n   -------------------------------------------------------------------------- */\n\n.cpf-panel.cpf-minimized {\n    display: flex;\n    width: min(var(--cpf-panel-w), var(--cpf-panel-w-min));\n    max-height: var(--cpf-strip-h);\n    opacity: 1;\n    transform: translate3d(0, 0, 0) scale(1);\n    overflow: hidden;\n    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6), 0 0 0 1px var(--cpf-line-strong);\n}\n\n.cpf-panel.cpf-minimized .cpf-nav,\n.cpf-panel.cpf-minimized .cpf-body,\n.cpf-panel.cpf-minimized .cpf-footer {\n    display: none !important;\n}\n\n.cpf-panel.cpf-minimized .cpf-header {\n    height: var(--cpf-strip-h);\n    border-bottom: none;\n    border-radius: var(--cpf-r-lg);\n    cursor: pointer;\n}\n\n/* --------------------------------------------------------------------------\n   16. 桥接与隐藏元素\n   -------------------------------------------------------------------------- */\n\n.cpf-bridge {\n    position: absolute;\n    width: 1px;\n    height: 1px;\n    padding: 0;\n    margin: -1px;\n    overflow: hidden;\n    clip: rect(0, 0, 0, 0);\n    border: 0;\n}\n\n.cpf-hidden {\n    display: none !important;\n}\n\n/* --------------------------------------------------------------------------\n   17. 动效关键帧\n   -------------------------------------------------------------------------- */\n\n@keyframes cpf-breathe {\n    0%, 100% {\n        opacity: 0.2;\n        transform: scale(0.96);\n    }\n    50% {\n        opacity: 0.45;\n        transform: scale(1.06);\n    }\n}\n\n@keyframes cpf-sweep {\n    from {\n        transform: rotate(0deg);\n    }\n    to {\n        transform: rotate(360deg);\n    }\n}\n\n@keyframes cpf-rec-blink {\n    0%, 60% {\n        opacity: 1;\n    }\n    61%, 100% {\n        opacity: 0.3;\n    }\n}\n\n@keyframes cpf-icon-pulse {\n    0%, 100% {\n        transform: scale(1);\n    }\n    50% {\n        transform: scale(1.15);\n    }\n}\n\n@keyframes cpf-progress-sweep {\n    from {\n        transform: translate3d(-100%, 0, 0);\n    }\n    to {\n        transform: translate3d(100%, 0, 0);\n    }\n}\n\n@keyframes cpf-menu-enter {\n    from {\n        opacity: 0;\n        transform: translateY(-6px) scale(0.98);\n    }\n    to {\n        opacity: 1;\n        transform: translateY(0) scale(1);\n    }\n}\n\n/* --------------------------------------------------------------------------\n   18. 移动端与小屏适配\n   -------------------------------------------------------------------------- */\n\n@media (max-width: 600px) {\n    /* 注意：这里**绝对不要**再给 .cpf-panel 加定位/尺寸的 !important。\n       面板现在挂在 #cpf-overlay 全屏遮罩里，由 JS 内联样式统一控制。\n       之前这里的 bottom/top/max-height !important 会把面板顶出屏幕外。 */\n    .cpf-ball {\n        right: 16px !important;\n        bottom: calc(env(safe-area-inset-bottom, 0px) + 120px) !important;\n        width: 50px !important;\n        height: 50px !important;\n        z-index: 2147483005 !important;\n    }\n\n    .cpf-nav-label {\n        font-size: 10.5px;\n    }\n}\n\n@media (prefers-reduced-motion: reduce) {\n    .cpf-ball,\n    .cpf-ball::before,\n    .cpf-ball .cpf-ball-rings,\n    .cpf-ball-icon,\n    .cpf-panel,\n    .cpf-btn,\n    .cpf-progress-fill {\n        animation: none !important;\n        transition-duration: 1ms !important;\n    }\n}\n\n/* --------------------------------------------------------------------------\n   19. 模态对话框（顶层渲染，免疫祖先 transform / overflow）\n   -------------------------------------------------------------------------- */\n\n.cpf-dialog {\n    padding: 0;\n    border: 0;\n    background: transparent;\n    color: inherit;\n    max-width: 96vw;\n    max-height: 92vh;\n    overflow: visible;\n    margin: auto;\n}\n\n.cpf-dialog::backdrop {\n    background: rgba(0, 0, 0, 0.62);\n    backdrop-filter: blur(2px);\n    -webkit-backdrop-filter: blur(2px);\n}\n\n.cpf-dialog .cpf-panel {\n    position: relative;\n    margin: 0;\n    box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.85);\n}\n";
        hostDoc.head.appendChild(styleEl);
    }
    globalThis.__CPF_CSS__ = "/* ==========================================================================\n   Continuity Porter · 悬浮层视觉核心 (floating.css · 高定美化版)\n   \n   包含 4 大精调主题（黑曜科技 / 幻紫魅影 / 暖阳琥珀 / 极光冰晶）：\n   · 采用毛玻璃拟态（Backdrop-Filter Acrylic）与现代流光边缘\n   · 选项卡（Tabs）分段导航与紧凑卡片排版\n   · 拟物轻动效与无障碍降级\n   · 严格作用域隔离（.cpf-scope / --cpf-*）绝不污染 SillyTavern 全局样式\n   ========================================================================== */\n\n/* --------------------------------------------------------------------------\n   0. 主题设计系统 (Design Tokens)\n   -------------------------------------------------------------------------- */\n\n.cpf-scope,\n.cpf-panel {\n    /* 基础通用尺寸与动效 */\n    --cpf-ball-size: 54px;\n    --cpf-panel-w: clamp(390px, 36vw, 440px);\n    --cpf-panel-w-min: calc(100vw - 28px);\n    --cpf-panel-h-max: min(82vh, 740px);\n    --cpf-strip-h: 46px;\n\n    --cpf-r-xs: 4px;\n    --cpf-r-sm: 8px;\n    --cpf-r-md: 12px;\n    --cpf-r-lg: 16px;\n    --cpf-r-pill: 999px;\n\n    --cpf-t-fast: 120ms;\n    --cpf-t-base: 220ms;\n    --cpf-t-slow: 360ms;\n    --cpf-ease: cubic-bezier(0.16, 1, 0.3, 1);\n    --cpf-ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1);\n\n    --cpf-mono: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', 'SFMono-Regular', Consolas, Menlo, monospace;\n    --cpf-sans: 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Segoe UI', system-ui, -apple-system, sans-serif;\n\n    font-family: var(--cpf-sans);\n    -webkit-font-smoothing: antialiased;\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 1：黑曜科技 (Obsidian Cyber) —— 默认推荐\n   深邃碳晶底板 + 电光青蓝与翡翠流光 + 极客 HUD 终端\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope,\n.cpf-scope[data-theme=\"obsidian\"],\n.cpf-panel[data-theme=\"obsidian\"] {\n    --cpf-bg-base: #0c1017;\n    --cpf-bg-panel: rgba(13, 17, 24, 0.92);\n    --cpf-bg-card: rgba(22, 29, 42, 0.65);\n    --cpf-bg-card-hover: rgba(30, 41, 60, 0.85);\n    --cpf-bg-input: rgba(16, 22, 33, 0.9);\n    --cpf-bg-input-focus: rgba(20, 28, 44, 0.98);\n    --cpf-bg-log: #080b10;\n\n    --cpf-line: rgba(56, 189, 248, 0.16);\n    --cpf-line-strong: rgba(56, 189, 248, 0.35);\n    --cpf-line-soft: rgba(255, 255, 255, 0.06);\n\n    --cpf-accent: #00f0ff;\n    --cpf-accent-glow: rgba(0, 240, 255, 0.35);\n    --cpf-primary: #0284c7;\n    --cpf-primary-hi: #38bdf8;\n    --cpf-primary-glow: rgba(56, 189, 248, 0.3);\n    --cpf-primary-grad: linear-gradient(135deg, #0284c7 0%, #0ea5e9 50%, #38bdf8 100%);\n\n    --cpf-ok: #10b981;\n    --cpf-ok-glow: rgba(16, 185, 129, 0.35);\n    --cpf-warn: #f59e0b;\n    --cpf-err: #ef4444;\n\n    --cpf-text: #f0f6fc;\n    --cpf-text-dim: #94a3b8;\n    --cpf-text-mute: #64748b;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #1e293b 0%, #0f172a 60%, #020617 100%);\n    --cpf-ball-accent: #00f0ff;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 255, 255, 0.1) inset,\n        0 24px 60px -12px rgba(0, 0, 0, 0.85),\n        0 8px 24px -6px rgba(0, 240, 255, 0.12);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.22) inset,\n        0 4px 12px var(--cpf-primary-glow);\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 2：幻紫魅影 (Tokyo Violet)\n   夜行霓虹深紫 + 赛博品红粉紫 + 梦幻极光弥散\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope[data-theme=\"violet\"],\n.cpf-panel[data-theme=\"violet\"] {\n    --cpf-bg-base: #0f0919;\n    --cpf-bg-panel: rgba(16, 9, 28, 0.93);\n    --cpf-bg-card: rgba(30, 16, 52, 0.65);\n    --cpf-bg-card-hover: rgba(44, 24, 76, 0.85);\n    --cpf-bg-input: rgba(22, 12, 38, 0.9);\n    --cpf-bg-input-focus: rgba(32, 18, 56, 0.98);\n    --cpf-bg-log: #0a0512;\n\n    --cpf-line: rgba(168, 85, 247, 0.22);\n    --cpf-line-strong: rgba(168, 85, 247, 0.45);\n    --cpf-line-soft: rgba(255, 255, 255, 0.06);\n\n    --cpf-accent: #ec4899;\n    --cpf-accent-glow: rgba(236, 72, 153, 0.35);\n    --cpf-primary: #9333ea;\n    --cpf-primary-hi: #c084fc;\n    --cpf-primary-glow: rgba(168, 85, 247, 0.35);\n    --cpf-primary-grad: linear-gradient(135deg, #9333ea 0%, #a855f7 50%, #ec4899 100%);\n\n    --cpf-ok: #34d399;\n    --cpf-ok-glow: rgba(52, 211, 153, 0.35);\n    --cpf-warn: #fbbf24;\n    --cpf-err: #f43f5e;\n\n    --cpf-text: #fdf4ff;\n    --cpf-text-dim: #d8b4fe;\n    --cpf-text-mute: #9382ab;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #3b1d62 0%, #1c0f33 60%, #0b0416 100%);\n    --cpf-ball-accent: #ec4899;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 255, 255, 0.12) inset,\n        0 24px 60px -12px rgba(8, 2, 16, 0.9),\n        0 8px 24px -6px rgba(168, 85, 247, 0.18);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.25) inset,\n        0 4px 14px var(--cpf-primary-glow);\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 3：暖阳琥珀 (Warm Amber)\n   旧电台古董档案 + 暖金流光 + 沉稳温润书斋质感\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope[data-theme=\"amber\"],\n.cpf-panel[data-theme=\"amber\"] {\n    --cpf-bg-base: #17130e;\n    --cpf-bg-panel: rgba(24, 20, 16, 0.95);\n    --cpf-bg-card: rgba(38, 31, 24, 0.7);\n    --cpf-bg-card-hover: rgba(52, 42, 32, 0.88);\n    --cpf-bg-input: rgba(28, 22, 17, 0.92);\n    --cpf-bg-input-focus: rgba(38, 30, 22, 0.98);\n    --cpf-bg-log: #110e0a;\n\n    --cpf-line: rgba(245, 158, 11, 0.2);\n    --cpf-line-strong: rgba(245, 158, 11, 0.45);\n    --cpf-line-soft: rgba(245, 158, 11, 0.08);\n\n    --cpf-accent: #f59e0b;\n    --cpf-accent-glow: rgba(245, 158, 11, 0.35);\n    --cpf-primary: #d97706;\n    --cpf-primary-hi: #fbbf24;\n    --cpf-primary-glow: rgba(245, 158, 11, 0.35);\n    --cpf-primary-grad: linear-gradient(135deg, #b45309 0%, #d97706 50%, #f59e0b 100%);\n\n    --cpf-ok: #10b981;\n    --cpf-ok-glow: rgba(16, 185, 129, 0.35);\n    --cpf-warn: #f59e0b;\n    --cpf-err: #ef4444;\n\n    --cpf-text: #fef3c7;\n    --cpf-text-dim: #d4c3a3;\n    --cpf-text-mute: #99876e;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #452e18 0%, #24180c 60%, #110b05 100%);\n    --cpf-ball-accent: #f59e0b;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 245, 220, 0.12) inset,\n        0 24px 60px -12px rgba(10, 7, 4, 0.92),\n        0 8px 24px -6px rgba(245, 158, 11, 0.15);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.25) inset,\n        0 4px 12px var(--cpf-primary-glow);\n}\n\n/* ─────────────────────────────────────────────────────────────\n   主题 4：极光冰晶 (Nordic Frost)\n   北欧冰霜磨砂毛玻璃 + 通透天蓝 + 清新高对比度\n   ───────────────────────────────────────────────────────────── */\n.cpf-scope[data-theme=\"frost\"],\n.cpf-panel[data-theme=\"frost\"] {\n    --cpf-bg-base: #0b1118;\n    --cpf-bg-panel: rgba(15, 23, 42, 0.88);\n    --cpf-bg-card: rgba(30, 41, 59, 0.65);\n    --cpf-bg-card-hover: rgba(45, 60, 85, 0.85);\n    --cpf-bg-input: rgba(15, 23, 42, 0.9);\n    --cpf-bg-input-focus: rgba(22, 33, 58, 0.98);\n    --cpf-bg-log: #070d14;\n\n    --cpf-line: rgba(255, 255, 255, 0.15);\n    --cpf-line-strong: rgba(56, 189, 248, 0.4);\n    --cpf-line-soft: rgba(255, 255, 255, 0.07);\n\n    --cpf-accent: #38bdf8;\n    --cpf-accent-glow: rgba(56, 189, 248, 0.35);\n    --cpf-primary: #0284c7;\n    --cpf-primary-hi: #38bdf8;\n    --cpf-primary-glow: rgba(56, 189, 248, 0.3);\n    --cpf-primary-grad: linear-gradient(135deg, #0369a1 0%, #0284c7 50%, #38bdf8 100%);\n\n    --cpf-ok: #2dd4bf;\n    --cpf-ok-glow: rgba(45, 212, 191, 0.35);\n    --cpf-warn: #fbbf24;\n    --cpf-err: #f43f5e;\n\n    --cpf-text: #f8fafc;\n    --cpf-text-dim: #cbd5e1;\n    --cpf-text-mute: #8195af;\n    --cpf-text-inv: #ffffff;\n\n    --cpf-ball-grad: radial-gradient(circle at 35% 30%, #1e3a5f 0%, #0f2038 60%, #06101c 100%);\n    --cpf-ball-accent: #38bdf8;\n\n    --cpf-shadow-panel:\n        0 0 0 1px var(--cpf-line),\n        0 1px 0 rgba(255, 255, 255, 0.2) inset,\n        0 24px 60px -12px rgba(2, 6, 23, 0.85),\n        0 8px 24px -6px rgba(56, 189, 248, 0.15);\n\n    --cpf-shadow-btn:\n        0 1px 0 rgba(255, 255, 255, 0.3) inset,\n        0 4px 12px var(--cpf-primary-glow);\n}\n\n/* --------------------------------------------------------------------------\n   1. 悬浮球 #cpf-ball\n   -------------------------------------------------------------------------- */\n\n.cpf-ball {\n    position: fixed;\n    right: 28px;\n    bottom: 96px;\n    z-index: 999999 !important;\n\n    width: var(--cpf-ball-size);\n    height: var(--cpf-ball-size);\n    border-radius: 50%;\n    border: 1px solid var(--cpf-line-strong);\n    padding: 0;\n    margin: 0;\n    display: grid;\n    place-items: center;\n\n    cursor: grab;\n    touch-action: none;\n    user-select: none;\n    -webkit-user-select: none;\n    -webkit-tap-highlight-color: transparent;\n\n    color: var(--cpf-text-inv);\n    background: var(--cpf-ball-grad);\n    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5), 0 0 0 1px var(--cpf-line);\n    outline: none;\n\n    backdrop-filter: blur(12px);\n    transition:\n        transform var(--cpf-t-fast) var(--cpf-ease),\n        box-shadow var(--cpf-t-base) var(--cpf-ease),\n        border-color var(--cpf-t-base) var(--cpf-ease);\n    will-change: transform;\n}\n\n/* 呼吸外光晕 */\n.cpf-ball::before {\n    content: '';\n    position: absolute;\n    inset: -8px;\n    border-radius: 50%;\n    pointer-events: none;\n    background: radial-gradient(circle, var(--cpf-ball-accent) 0%, transparent 70%);\n    opacity: 0.28;\n    filter: blur(6px);\n    animation: cpf-breathe 4.2s var(--cpf-ease) infinite;\n}\n\n/* 旋转外轨环 */\n.cpf-ball .cpf-ball-rings {\n    position: absolute;\n    inset: -4px;\n    border-radius: 50%;\n    pointer-events: none;\n    border: 1.5px solid transparent;\n    border-top-color: var(--cpf-ball-accent);\n    border-right-color: var(--cpf-ball-accent);\n    opacity: 0.65;\n    animation: cpf-sweep 8s linear infinite;\n}\n\n.cpf-ball-icon {\n    position: relative;\n    z-index: 1;\n    width: 26px;\n    height: 26px;\n    display: block;\n    pointer-events: none;\n    color: var(--cpf-text);\n    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.6));\n    transition: transform var(--cpf-t-base) var(--cpf-ease);\n}\n\n/* 悬浮球右上角数字胶囊 Badge */\n.cpf-ball-badge {\n    position: absolute;\n    top: -3px;\n    right: -3px;\n    z-index: 2;\n    pointer-events: none;\n    display: none;\n    align-items: center;\n    justify-content: center;\n    min-width: 19px;\n    height: 19px;\n    padding: 0 5px;\n    border-radius: var(--cpf-r-pill);\n    font-family: var(--cpf-mono);\n    font-size: 10px;\n    font-weight: 700;\n    line-height: 1;\n    color: #fff;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4), 0 0 0 1.5px var(--cpf-bg-base);\n}\n\n.cpf-ball-badge.cpf-show {\n    display: flex;\n}\n\n.cpf-ball:hover {\n    transform: scale(1.06);\n    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.6), 0 0 16px var(--cpf-accent-glow);\n    border-color: var(--cpf-ball-accent);\n}\n\n.cpf-ball:hover .cpf-ball-icon {\n    transform: rotate(25deg);\n}\n\n.cpf-ball:active {\n    cursor: grabbing;\n    transform: scale(0.96);\n}\n\n.cpf-ball.cpf-dragging {\n    cursor: grabbing;\n    transform: scale(0.92);\n    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.7);\n}\n\n.cpf-ball.cpf-active {\n    border-color: var(--cpf-ball-accent);\n    box-shadow: 0 0 0 2px var(--cpf-ball-accent), 0 8px 24px rgba(0, 0, 0, 0.6);\n}\n\n.cpf-ball.cpf-busy .cpf-ball-icon {\n    animation: cpf-icon-pulse 1.2s var(--cpf-ease) infinite;\n    color: var(--cpf-accent);\n}\n\n/* --------------------------------------------------------------------------\n   2. 悬浮窗根容器 #cpf-panel\n   -------------------------------------------------------------------------- */\n\n.cpf-panel {\n    position: fixed;\n    right: 28px;\n    bottom: calc(96px + var(--cpf-ball-size) + 14px);\n    z-index: 999998 !important;\n\n    width: var(--cpf-panel-w);\n    max-width: var(--cpf-panel-w-min);\n    max-height: var(--cpf-panel-h-max);\n\n    display: none;\n    flex-direction: column;\n    overflow: hidden;\n    box-sizing: border-box;\n\n    font-family: var(--cpf-sans);\n    font-size: 13px;\n    line-height: 1.5;\n    color: var(--cpf-text);\n\n    background-color: var(--cpf-bg-panel);\n    backdrop-filter: blur(20px) saturate(160%);\n    -webkit-backdrop-filter: blur(20px) saturate(160%);\n    border-radius: var(--cpf-r-lg);\n    box-shadow: var(--cpf-shadow-panel);\n\n    transform-origin: 100% 100%;\n    transform: translate3d(0, 14px, 0) scale(0.96);\n    opacity: 0;\n    transition:\n        opacity var(--cpf-t-base) var(--cpf-ease),\n        transform var(--cpf-t-base) var(--cpf-ease);\n}\n\n.cpf-panel.cpf-open {\n    display: flex;\n    opacity: 1;\n    transform: translate3d(0, 0, 0) scale(1);\n}\n\n.cpf-panel.cpf-dragging {\n    transition: none;\n    box-shadow: 0 28px 70px -14px rgba(0, 0, 0, 0.9), 0 0 0 1px var(--cpf-line-strong);\n}\n\n.cpf-panel *,\n.cpf-panel *::before,\n.cpf-panel *::after {\n    box-sizing: border-box;\n}\n\n/* --------------------------------------------------------------------------\n   3. 头部 #cpf-header 与 主题切换菜单\n   -------------------------------------------------------------------------- */\n\n.cpf-header {\n    flex: 0 0 auto;\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    height: 46px;\n    padding: 0 12px 0 14px;\n\n    cursor: grab;\n    background: linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0) 100%);\n    border-bottom: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-lg) var(--cpf-r-lg) 0 0;\n}\n\n.cpf-header-left {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    min-width: 0;\n}\n\n.cpf-status-dot {\n    width: 8px;\n    height: 8px;\n    border-radius: 50%;\n    background: var(--cpf-ok);\n    box-shadow: 0 0 8px var(--cpf-ok-glow);\n    animation: cpf-rec-blink 3s steps(1, end) infinite;\n}\n\n.cpf-title {\n    font-size: 12px;\n    font-weight: 700;\n    letter-spacing: 0.08em;\n    text-transform: uppercase;\n    color: var(--cpf-text);\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\n\n.cpf-badge {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    height: 18px;\n    padding: 0 7px;\n    border-radius: var(--cpf-r-pill);\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    font-weight: 600;\n    line-height: 1;\n    color: var(--cpf-primary-hi);\n    background: rgba(56, 189, 248, 0.12);\n    border: 1px solid var(--cpf-line);\n}\n\n.cpf-header-right {\n    display: flex;\n    align-items: center;\n    gap: 6px;\n}\n\n/* 头部操作小按钮 */\n.cpf-hbtn {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    height: 26px;\n    padding: 0 8px;\n    cursor: pointer;\n    color: var(--cpf-text-dim);\n    background: rgba(255, 255, 255, 0.04);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-hbtn:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.1);\n    border-color: var(--cpf-line-strong);\n}\n\n.cpf-hbtn:active {\n    transform: scale(0.94);\n}\n\n.cpf-hbtn-theme {\n    gap: 5px;\n    font-size: 11.5px;\n    font-weight: 600;\n    padding: 0 8px;\n}\n\n.cpf-hbtn-theme .cpf-theme-icon {\n    font-size: 13px;\n}\n\n.cpf-minimize,\n.cpf-close {\n    width: 26px;\n    padding: 0;\n}\n\n.cpf-close:hover {\n    color: #fff;\n    background: var(--cpf-err);\n    border-color: var(--cpf-err);\n}\n\n/* 主题选择浮动菜单 */\n.cpf-theme-menu {\n    position: absolute;\n    top: calc(100% + 6px);\n    right: 12px;\n    z-index: 100;\n    width: 220px;\n    display: none;\n    flex-direction: column;\n    gap: 4px;\n    padding: 6px;\n    background: var(--cpf-bg-panel);\n    backdrop-filter: blur(24px) saturate(180%);\n    -webkit-backdrop-filter: blur(24px) saturate(180%);\n    border: 1px solid var(--cpf-line-strong);\n    border-radius: var(--cpf-r-md);\n    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.7);\n}\n\n.cpf-theme-menu.cpf-show {\n    display: flex;\n    animation: cpf-menu-enter var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-theme-opt {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    padding: 7px 9px;\n    border-radius: var(--cpf-r-sm);\n    cursor: pointer;\n    transition: background var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-theme-opt:hover {\n    background: var(--cpf-bg-card-hover);\n}\n\n.cpf-theme-opt.cpf-active {\n    background: var(--cpf-bg-card-hover);\n    border: 1px solid var(--cpf-line-strong);\n}\n\n.cpf-theme-opt-icon {\n    font-size: 18px;\n}\n\n.cpf-theme-opt-info {\n    flex: 1 1 auto;\n    min-width: 0;\n}\n\n.cpf-theme-opt-name {\n    font-size: 12px;\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-theme-opt-desc {\n    font-size: 10px;\n    color: var(--cpf-text-mute);\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\n\n/* --------------------------------------------------------------------------\n   4. 分段导航条 #cpf-nav\n   -------------------------------------------------------------------------- */\n\n.cpf-nav {\n    flex: 0 0 auto;\n    display: grid;\n    grid-template-columns: repeat(5, 1fr);\n    gap: 3px;\n    padding: 6px 10px;\n    background: rgba(0, 0, 0, 0.15);\n    border-bottom: 1px solid var(--cpf-line-soft);\n}\n\n.cpf-nav-btn {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: 4px;\n    height: 30px;\n    padding: 0 4px;\n    font-family: var(--cpf-sans);\n    font-size: 11.5px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n    background: transparent;\n    border: 1px solid transparent;\n    border-radius: var(--cpf-r-sm);\n    cursor: pointer;\n    white-space: nowrap;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-nav-btn:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.05);\n}\n\n.cpf-nav-btn.cpf-active {\n    color: var(--cpf-text-inv);\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-line-strong);\n    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);\n}\n\n.cpf-nav-icon {\n    font-size: 13px;\n}\n\n/* --------------------------------------------------------------------------\n   5. 主体容器 #cpf-body 与 选项卡显隐控制\n   -------------------------------------------------------------------------- */\n\n.cpf-body {\n    flex: 1 1 auto;\n    min-height: 0;\n    overflow-y: auto;\n    overflow-x: hidden;\n    padding: 12px 14px 14px;\n    overscroll-behavior: contain;\n    scrollbar-width: thin;\n    scrollbar-color: var(--cpf-line-strong) transparent;\n}\n\n.cpf-body::-webkit-scrollbar {\n    width: 6px;\n}\n\n.cpf-body::-webkit-scrollbar-thumb {\n    background: var(--cpf-line-strong);\n    border-radius: var(--cpf-r-pill);\n}\n\n/* 选项卡内容过滤：非激活分区平滑隐藏 */\n.cpf-body.cpf-tab-source .cpf-section:not(.cpf-section-source),\n.cpf-body.cpf-tab-lib .cpf-section:not(.cpf-section-lib),\n.cpf-body.cpf-tab-write .cpf-section:not(.cpf-section-write),\n.cpf-body.cpf-tab-out .cpf-section:not(.cpf-section-out) {\n    display: none !important;\n}\n\n/* 平铺模式全部展示 */\n.cpf-body.cpf-tab-all .cpf-section {\n    display: block !important;\n    margin-bottom: 20px;\n}\n\n/* --------------------------------------------------------------------------\n   6. 业务分区与卡片 .cpf-section\n   -------------------------------------------------------------------------- */\n\n.cpf-section {\n    margin: 0;\n}\n\n.cpf-section-title {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    margin: 0 0 10px;\n    padding-bottom: 6px;\n    font-size: 11.5px;\n    font-weight: 700;\n    letter-spacing: 0.06em;\n    color: var(--cpf-text-dim);\n    border-bottom: 1px dashed var(--cpf-line);\n}\n\n.cpf-section-title::before {\n    content: attr(data-step);\n    display: inline-grid;\n    place-items: center;\n    width: 18px;\n    height: 18px;\n    border-radius: var(--cpf-r-xs);\n    font-family: var(--cpf-mono);\n    font-size: 10px;\n    font-weight: 700;\n    color: #fff;\n    background: var(--cpf-primary-grad);\n}\n\n/* 行式字段排版 */\n.cpf-field {\n    display: flex;\n    flex-direction: column;\n    gap: 5px;\n    margin-bottom: 10px;\n}\n\n.cpf-field-grid {\n    display: grid;\n    grid-template-columns: 1fr 1fr;\n    gap: 10px;\n    margin-bottom: 10px;\n}\n\n.cpf-label {\n    font-size: 12px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n}\n\n.cpf-input-group {\n    display: flex;\n    gap: 6px;\n}\n\n/* 表单输入框与下拉选择框 */\n.cpf-input,\n.cpf-select {\n    width: 100%;\n    height: 32px;\n    padding: 0 10px;\n    margin: 0;\n    font-family: var(--cpf-sans);\n    font-size: 12.5px;\n    line-height: 30px;\n    color: var(--cpf-text);\n    background-color: var(--cpf-bg-input);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    appearance: none;\n    -webkit-appearance: none;\n    outline: none;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-input:hover,\n.cpf-select:hover {\n    border-color: var(--cpf-line-strong);\n}\n\n.cpf-input:focus,\n.cpf-select:focus {\n    background-color: var(--cpf-bg-input-focus);\n    border-color: var(--cpf-primary-hi);\n    box-shadow: 0 0 0 3px var(--cpf-primary-glow);\n}\n\n.cpf-input-num {\n    font-family: var(--cpf-mono);\n}\n\n.cpf-select {\n    padding-right: 28px;\n    background-image:\n        linear-gradient(45deg, transparent 50%, var(--cpf-text-dim) 50%),\n        linear-gradient(135deg, var(--cpf-text-dim) 50%, transparent 50%);\n    background-position:\n        calc(100% - 15px) calc(50% - 1px),\n        calc(100% - 10px) calc(50% - 1px);\n    background-size: 5px 5px, 5px 5px;\n    background-repeat: no-repeat;\n    cursor: pointer;\n}\n\n.cpf-select option {\n    background-color: var(--cpf-bg-base);\n    color: var(--cpf-text);\n}\n\n/* 拟物滑动开关 (iOS/Fluent Style Switch) */\n.cpf-switch {\n    display: inline-flex;\n    align-items: center;\n    gap: 8px;\n    cursor: pointer;\n    user-select: none;\n}\n\n.cpf-switch .cpf-checkbox {\n    position: absolute;\n    opacity: 0;\n    width: 0;\n    height: 0;\n}\n\n.cpf-slider {\n    position: relative;\n    display: inline-block;\n    width: 34px;\n    height: 18px;\n    background-color: rgba(255, 255, 255, 0.12);\n    border-radius: var(--cpf-r-pill);\n    border: 1px solid var(--cpf-line);\n    transition: all var(--cpf-t-base) var(--cpf-ease);\n}\n\n.cpf-slider::before {\n    content: '';\n    position: absolute;\n    height: 14px;\n    width: 14px;\n    left: 1px;\n    bottom: 1px;\n    background-color: #fff;\n    border-radius: 50%;\n    transition: transform var(--cpf-t-base) var(--cpf-ease-bounce);\n    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);\n}\n\n.cpf-switch .cpf-checkbox:checked + .cpf-slider {\n    background: var(--cpf-primary-grad);\n    border-color: var(--cpf-primary-hi);\n}\n\n.cpf-switch .cpf-checkbox:checked + .cpf-slider::before {\n    transform: translateX(16px);\n}\n\n.cpf-switch-label {\n    font-size: 12px;\n    color: var(--cpf-text-dim);\n}\n\n/* --------------------------------------------------------------------------\n   6.5 多模块自选卡片与 API 配置面板\n   -------------------------------------------------------------------------- */\n\n.cpf-modules {\n    display: flex;\n    flex-direction: column;\n    gap: 8px;\n    margin: 8px 0;\n}\n\n.cpf-module-card {\n    display: flex;\n    flex-direction: column;\n    gap: 8px;\n    padding: 10px 12px;\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-module-card:hover {\n    border-color: var(--cpf-line-strong);\n    background: var(--cpf-bg-card-hover);\n}\n\n.cpf-module-head {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n}\n\n.cpf-bold {\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-old-banner {\n    padding: 8px 10px;\n    margin-bottom: 10px;\n    border-radius: var(--cpf-r-sm);\n    font-size: 11.5px;\n    line-height: 1.45;\n    color: var(--cpf-text);\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line-strong);\n    word-break: break-word;\n}\n\n.cpf-old-banner-ok {\n    border-color: rgba(16, 185, 129, 0.35);\n    background: linear-gradient(90deg, rgba(16, 185, 129, 0.1) 0%, var(--cpf-bg-card) 100%);\n}\n\n.cpf-old-banner-warn {\n    border-color: rgba(245, 158, 11, 0.4);\n    background: linear-gradient(90deg, rgba(245, 158, 11, 0.12) 0%, var(--cpf-bg-card) 100%);\n    color: var(--cpf-warn);\n}\n\n.cpf-mini-hint {\n    font-size: 11px;\n    line-height: 1.4;\n    color: var(--cpf-text-mute);\n    margin: 2px 0 4px;\n}\n\n.cpf-badge-status {\n    display: inline-flex;\n    align-items: center;\n    gap: 4px;\n    padding: 2px 7px;\n    border-radius: var(--cpf-r-pill);\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    font-weight: 600;\n    line-height: 1;\n}\n\n.cpf-badge-ok {\n    color: var(--cpf-ok);\n    background: rgba(16, 185, 129, 0.12);\n    border: 1px solid rgba(16, 185, 129, 0.35);\n}\n\n.cpf-badge-muted {\n    color: var(--cpf-text-mute);\n    background: rgba(255, 255, 255, 0.05);\n    border: 1px solid var(--cpf-line);\n}\n\n.cpf-custom-api-box {\n    margin-top: 6px;\n    padding: 10px;\n    background: rgba(0, 0, 0, 0.2);\n    border: 1px dashed var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n}\n\n/* 契合新世界观适配卡片 */\n.cpf-adapt-card {\n    border-color: rgba(56, 189, 248, 0.28);\n    background: linear-gradient(180deg, rgba(56, 189, 248, 0.05) 0%, var(--cpf-bg-card) 100%);\n}\n\n.cpf-adapt-sub {\n    margin-top: 4px;\n}\n\n.cpf-mode-pills {\n    display: flex;\n    gap: 4px;\n    background: rgba(0, 0, 0, 0.25);\n    padding: 3px;\n    border-radius: var(--cpf-r-sm);\n    border: 1px solid var(--cpf-line);\n}\n\n.cpf-mode-pill {\n    flex: 1 1 0;\n    height: 26px;\n    padding: 0 6px;\n    font-size: 11px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n    background: transparent;\n    border: none;\n    border-radius: var(--cpf-r-xs);\n    cursor: pointer;\n    white-space: nowrap;\n    text-align: center;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-mode-pill:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.06);\n}\n\n.cpf-mode-pill.cpf-active {\n    color: var(--cpf-text-inv);\n    background: var(--cpf-bg-card-hover);\n    border: 1px solid var(--cpf-line-strong);\n    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);\n}\n\n/* 抽奖 Gacha 界面 */\n.cpf-gacha-box {\n    display: flex;\n    flex-direction: column;\n    gap: 6px;\n    padding: 8px 10px;\n    background: rgba(0, 0, 0, 0.22);\n    border: 1px dashed var(--cpf-line-strong);\n    border-radius: var(--cpf-r-sm);\n}\n\n.cpf-gacha-top {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n}\n\n.cpf-dice-btn {\n    height: 26px;\n    padding: 0 10px;\n    font-size: 11.5px;\n    font-weight: 700;\n    color: #fff;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 2px 8px var(--cpf-primary-glow);\n    border: none;\n}\n\n.cpf-dice-anim {\n    animation: cpf-dice-shake 0.4s ease;\n}\n\n.cpf-gacha-tip {\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-gacha-card {\n    padding: 8px 10px;\n    border-radius: var(--cpf-r-xs);\n    background: var(--cpf-bg-input);\n    border: 1px solid var(--cpf-line);\n    font-size: 11.5px;\n    line-height: 1.5;\n    color: var(--cpf-text);\n    transition: all var(--cpf-t-base) var(--cpf-ease);\n}\n\n.cpf-gacha-spin {\n    animation: cpf-card-pop 0.35s var(--cpf-ease);\n    border-color: var(--cpf-accent);\n    box-shadow: 0 0 12px var(--cpf-accent-glow);\n}\n\n@keyframes cpf-dice-shake {\n    0%, 100% { transform: rotate(0deg) scale(1); }\n    25% { transform: rotate(-25deg) scale(1.15); }\n    75% { transform: rotate(25deg) scale(1.15); }\n}\n\n@keyframes cpf-card-pop {\n    0% { transform: scale(0.96); opacity: 0.7; }\n    50% { transform: scale(1.02); }\n    100% { transform: scale(1); opacity: 1; }\n}\n\n/* 一键转移 Hero 按钮 */\n.cpf-btn-hero {\n    font-size: 13.5px;\n    letter-spacing: 0.03em;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 4px 16px var(--cpf-primary-glow), 0 1px 0 rgba(255, 255, 255, 0.3) inset;\n    position: relative;\n    overflow: hidden;\n}\n\n.cpf-btn-hero::after {\n    content: '';\n    position: absolute;\n    top: 0;\n    left: -100%;\n    width: 60%;\n    height: 100%;\n    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.25), transparent);\n    transform: skewX(-20deg);\n    transition: left 0.6s ease;\n}\n\n.cpf-btn-hero:hover::after {\n    left: 150%;\n}\n\n.cpf-btn-hero:hover:not(:disabled) {\n    box-shadow: 0 6px 22px var(--cpf-primary-glow), 0 0 12px var(--cpf-accent-glow);\n    transform: translateY(-1px);\n}\n\n/* --------------------------------------------------------------------------\n   7. 按钮体系 .cpf-btn\n   -------------------------------------------------------------------------- */\n\n.cpf-btn {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: 6px;\n    height: 32px;\n    padding: 0 14px;\n    font-family: var(--cpf-sans);\n    font-size: 12.5px;\n    font-weight: 600;\n    line-height: 1;\n    white-space: nowrap;\n    cursor: pointer;\n    border-radius: var(--cpf-r-sm);\n    border: 1px solid transparent;\n    outline: none;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-btn:active {\n    transform: scale(0.98);\n}\n\n.cpf-btn:disabled {\n    cursor: not-allowed;\n    opacity: 0.5;\n    filter: grayscale(0.5);\n    transform: none;\n}\n\n.cpf-btn-primary {\n    color: #fff;\n    background: var(--cpf-primary-grad);\n    box-shadow: var(--cpf-shadow-btn);\n}\n\n.cpf-btn-primary:hover:not(:disabled) {\n    filter: brightness(1.1);\n    box-shadow: 0 4px 16px var(--cpf-primary-glow);\n}\n\n.cpf-btn-ghost {\n    color: var(--cpf-text);\n    background: var(--cpf-bg-card);\n    border-color: var(--cpf-line);\n}\n\n.cpf-btn-ghost:hover:not(:disabled) {\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-line-strong);\n}\n\n.cpf-btn-danger {\n    color: #fff;\n    background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%);\n    box-shadow: 0 2px 8px rgba(239, 68, 68, 0.35);\n}\n\n.cpf-btn-danger:hover:not(:disabled) {\n    filter: brightness(1.12);\n    box-shadow: 0 4px 14px rgba(239, 68, 68, 0.5);\n}\n\n.cpf-btn-square {\n    width: 32px;\n    padding: 0;\n}\n\n.cpf-btn-block {\n    width: 100%;\n    height: 36px;\n    font-size: 13.5px;\n}\n\n.cpf-btn-mini {\n    height: 20px;\n    padding: 0 6px;\n    font-size: 10.5px;\n    font-weight: 600;\n    color: var(--cpf-text-dim);\n    background: rgba(255, 255, 255, 0.05);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-xs);\n    cursor: pointer;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-btn-mini:hover {\n    color: var(--cpf-text);\n    background: rgba(255, 255, 255, 0.12);\n}\n\n.cpf-actions {\n    display: flex;\n    flex-wrap: wrap;\n    gap: 8px;\n    margin-top: 10px;\n}\n\n/* --------------------------------------------------------------------------\n   8. 档案库列表 #cpf-profile-list\n   -------------------------------------------------------------------------- */\n\n.cpf-profile-list {\n    display: flex;\n    flex-direction: column;\n    gap: 8px;\n    max-height: 240px;\n    overflow-y: auto;\n    padding: 2px;\n}\n\n.cpf-profile-row {\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 8px;\n    padding: 10px 12px;\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    cursor: pointer;\n    transition: all var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-profile-row:hover {\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-line-strong);\n    transform: translateY(-1px);\n}\n\n.cpf-profile-row.cpf-selected,\n.cpf-profile-row.cpf-active {\n    background: var(--cpf-bg-card-hover);\n    border-color: var(--cpf-primary-hi);\n    box-shadow: 0 0 0 1px var(--cpf-primary-hi), 0 4px 12px var(--cpf-primary-glow);\n}\n\n.cpf-profile-main {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    min-width: 0;\n}\n\n.cpf-profile-name {\n    font-size: 13px;\n    font-weight: 600;\n    color: var(--cpf-text);\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\n\n.cpf-profile-meta {\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n    white-space: nowrap;\n}\n\n.cpf-profile-ops {\n    display: flex;\n    gap: 4px;\n}\n\n/* --------------------------------------------------------------------------\n   9. 预览编辑区 #cpf-preview\n   -------------------------------------------------------------------------- */\n\n.cpf-preview {\n    max-height: 300px;\n    overflow-y: auto;\n    padding: 10px;\n    background: var(--cpf-bg-card);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-md);\n}\n\n.cpf-preview-head {\n    margin-bottom: 12px;\n    padding-bottom: 8px;\n    border-bottom: 1px solid var(--cpf-line-soft);\n}\n\n.cpf-preview-title {\n    display: flex;\n    align-items: center;\n    gap: 8px;\n    margin-bottom: 4px;\n}\n\n.cpf-preview-name {\n    font-size: 14px;\n    font-weight: 700;\n    color: var(--cpf-text);\n}\n\n.cpf-preview-sub {\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-preview-secs {\n    display: flex;\n    flex-direction: column;\n    gap: 10px;\n}\n\n.cpf-preview-sec {\n    background: var(--cpf-bg-input);\n    border: 1px solid var(--cpf-line-soft);\n    border-radius: var(--cpf-r-sm);\n    padding: 8px;\n    transition: border-color var(--cpf-t-fast) var(--cpf-ease);\n}\n\n.cpf-preview-sec.cpf-dirty {\n    border-color: var(--cpf-warn);\n}\n\n.cpf-section-head {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    margin-bottom: 6px;\n    font-size: 11px;\n}\n\n.cpf-section-left,\n.cpf-section-right {\n    display: flex;\n    align-items: center;\n    gap: 6px;\n}\n\n.cpf-section-tag {\n    font-family: var(--cpf-mono);\n    font-size: 9px;\n    font-weight: 700;\n    padding: 1px 4px;\n    border-radius: var(--cpf-r-xs);\n    background: rgba(255, 255, 255, 0.08);\n    color: var(--cpf-text-dim);\n}\n\n.cpf-section-label {\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-section-keys {\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-section-count {\n    font-family: var(--cpf-mono);\n    font-size: 10px;\n    color: var(--cpf-primary-hi);\n    padding: 1px 5px;\n    background: rgba(56, 189, 248, 0.1);\n    border-radius: var(--cpf-r-pill);\n}\n\n.cpf-preview-body {\n    width: 100%;\n    font-family: var(--cpf-mono);\n    font-size: 11.5px;\n    line-height: 1.6;\n    color: var(--cpf-text);\n    background: transparent;\n    border: none;\n    outline: none;\n    resize: vertical;\n    white-space: pre-wrap;\n    word-break: break-word;\n}\n\n/* --------------------------------------------------------------------------\n   10. 进度条 #cpf-progress\n   -------------------------------------------------------------------------- */\n\n.cpf-progress {\n    position: relative;\n    width: 100%;\n    height: 6px;\n    margin-bottom: 6px;\n    overflow: hidden;\n    border-radius: var(--cpf-r-pill);\n    background: rgba(255, 255, 255, 0.08);\n}\n\n.cpf-progress-fill {\n    width: 0%;\n    height: 100%;\n    border-radius: inherit;\n    background: var(--cpf-primary-grad);\n    box-shadow: 0 0 10px var(--cpf-primary-glow);\n    transition: width var(--cpf-t-slow) var(--cpf-ease);\n}\n\n.cpf-progress.cpf-running .cpf-progress-fill::after {\n    content: '';\n    position: absolute;\n    inset: 0;\n    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.6) 50%, transparent 100%);\n    animation: cpf-progress-sweep 1.2s linear infinite;\n}\n\n.cpf-progress-text {\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-dim);\n    min-height: 16px;\n    margin-bottom: 10px;\n}\n\n/* --------------------------------------------------------------------------\n   11. 终端调试日志 #cpf-log\n   -------------------------------------------------------------------------- */\n\n.cpf-out-tabs {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    margin: 8px 0 4px;\n}\n\n.cpf-out-tab-title {\n    font-size: 11px;\n    font-weight: 700;\n    letter-spacing: 0.04em;\n    color: var(--cpf-text-dim);\n}\n\n.cpf-log {\n    max-height: 150px;\n    overflow-y: auto;\n    padding: 8px 10px;\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    line-height: 1.6;\n    color: #cbd5e1;\n    background: var(--cpf-bg-log);\n    border: 1px solid var(--cpf-line);\n    border-radius: var(--cpf-r-sm);\n    white-space: pre-wrap;\n    word-break: break-all;\n}\n\n.cpf-log-line {\n    display: flex;\n    gap: 8px;\n    padding: 1px 0;\n}\n\n.cpf-log-time {\n    color: var(--cpf-text-mute);\n    flex: 0 0 auto;\n}\n\n.cpf-log-ok {\n    color: var(--cpf-ok);\n}\n\n.cpf-log-warn {\n    color: var(--cpf-warn);\n}\n\n.cpf-log-err {\n    color: var(--cpf-err);\n}\n\n.cpf-log-info {\n    color: var(--cpf-primary-hi);\n}\n\n/* --------------------------------------------------------------------------\n   12. 底部常驻栏 #cpf-footer\n   -------------------------------------------------------------------------- */\n\n.cpf-footer {\n    flex: 0 0 auto;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    height: 32px;\n    padding: 0 14px;\n    background: rgba(0, 0, 0, 0.2);\n    border-top: 1px solid var(--cpf-line-soft);\n    border-radius: 0 0 var(--cpf-r-lg) var(--cpf-r-lg);\n    font-family: var(--cpf-mono);\n    font-size: 11px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-footer-status {\n    display: flex;\n    align-items: center;\n    gap: 6px;\n}\n\n.cpf-status-light {\n    width: 6px;\n    height: 6px;\n    border-radius: 50%;\n    background: var(--cpf-ok);\n    box-shadow: 0 0 6px var(--cpf-ok-glow);\n}\n\n.cpf-status.cpf-status-busy ~ .cpf-status-light,\n.cpf-status-busy {\n    color: var(--cpf-warn);\n}\n\n.cpf-footer-meta {\n    display: flex;\n    align-items: center;\n    gap: 10px;\n}\n\n.cpf-hotkey-hint {\n    padding: 1px 5px;\n    background: rgba(255, 255, 255, 0.08);\n    border-radius: var(--cpf-r-xs);\n    color: var(--cpf-text-dim);\n}\n\n/* --------------------------------------------------------------------------\n   13. 标签与小徽章 .cpf-chip\n   -------------------------------------------------------------------------- */\n\n.cpf-chip {\n    display: inline-flex;\n    align-items: center;\n    gap: 4px;\n    height: 18px;\n    padding: 0 6px;\n    border-radius: var(--cpf-r-xs);\n    font-family: var(--cpf-mono);\n    font-size: 10.5px;\n    line-height: 18px;\n    color: var(--cpf-text-dim);\n    background: rgba(255, 255, 255, 0.06);\n    border: 1px solid var(--cpf-line-soft);\n}\n\n.cpf-chip-accent {\n    color: var(--cpf-primary-hi);\n    background: rgba(56, 189, 248, 0.12);\n    border-color: var(--cpf-line);\n}\n\n.cpf-chip-ok {\n    color: var(--cpf-ok);\n    background: rgba(16, 185, 129, 0.12);\n    border-color: rgba(16, 185, 129, 0.3);\n}\n\n/* --------------------------------------------------------------------------\n   14. 空态提示 .cpf-empty\n   -------------------------------------------------------------------------- */\n\n.cpf-empty {\n    display: flex;\n    flex-direction: column;\n    align-items: center;\n    justify-content: center;\n    gap: 6px;\n    padding: 24px 16px;\n    text-align: center;\n    border: 1px dashed var(--cpf-line);\n    border-radius: var(--cpf-r-md);\n    background: rgba(0, 0, 0, 0.12);\n}\n\n.cpf-empty-icon {\n    font-size: 24px;\n    color: var(--cpf-text-mute);\n}\n\n.cpf-empty-title {\n    font-size: 13px;\n    font-weight: 600;\n    color: var(--cpf-text);\n}\n\n.cpf-empty-text {\n    font-size: 11.5px;\n    color: var(--cpf-text-mute);\n}\n\n/* --------------------------------------------------------------------------\n   15. 最小化窄条状态 .cpf-minimized\n   -------------------------------------------------------------------------- */\n\n.cpf-panel.cpf-minimized {\n    display: flex;\n    width: min(var(--cpf-panel-w), var(--cpf-panel-w-min));\n    max-height: var(--cpf-strip-h);\n    opacity: 1;\n    transform: translate3d(0, 0, 0) scale(1);\n    overflow: hidden;\n    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6), 0 0 0 1px var(--cpf-line-strong);\n}\n\n.cpf-panel.cpf-minimized .cpf-nav,\n.cpf-panel.cpf-minimized .cpf-body,\n.cpf-panel.cpf-minimized .cpf-footer {\n    display: none !important;\n}\n\n.cpf-panel.cpf-minimized .cpf-header {\n    height: var(--cpf-strip-h);\n    border-bottom: none;\n    border-radius: var(--cpf-r-lg);\n    cursor: pointer;\n}\n\n/* --------------------------------------------------------------------------\n   16. 桥接与隐藏元素\n   -------------------------------------------------------------------------- */\n\n.cpf-bridge {\n    position: absolute;\n    width: 1px;\n    height: 1px;\n    padding: 0;\n    margin: -1px;\n    overflow: hidden;\n    clip: rect(0, 0, 0, 0);\n    border: 0;\n}\n\n.cpf-hidden {\n    display: none !important;\n}\n\n/* --------------------------------------------------------------------------\n   17. 动效关键帧\n   -------------------------------------------------------------------------- */\n\n@keyframes cpf-breathe {\n    0%, 100% {\n        opacity: 0.2;\n        transform: scale(0.96);\n    }\n    50% {\n        opacity: 0.45;\n        transform: scale(1.06);\n    }\n}\n\n@keyframes cpf-sweep {\n    from {\n        transform: rotate(0deg);\n    }\n    to {\n        transform: rotate(360deg);\n    }\n}\n\n@keyframes cpf-rec-blink {\n    0%, 60% {\n        opacity: 1;\n    }\n    61%, 100% {\n        opacity: 0.3;\n    }\n}\n\n@keyframes cpf-icon-pulse {\n    0%, 100% {\n        transform: scale(1);\n    }\n    50% {\n        transform: scale(1.15);\n    }\n}\n\n@keyframes cpf-progress-sweep {\n    from {\n        transform: translate3d(-100%, 0, 0);\n    }\n    to {\n        transform: translate3d(100%, 0, 0);\n    }\n}\n\n@keyframes cpf-menu-enter {\n    from {\n        opacity: 0;\n        transform: translateY(-6px) scale(0.98);\n    }\n    to {\n        opacity: 1;\n        transform: translateY(0) scale(1);\n    }\n}\n\n/* --------------------------------------------------------------------------\n   18. 移动端与小屏适配\n   -------------------------------------------------------------------------- */\n\n@media (max-width: 600px) {\n    /* 注意：这里**绝对不要**再给 .cpf-panel 加定位/尺寸的 !important。\n       面板现在挂在 #cpf-overlay 全屏遮罩里，由 JS 内联样式统一控制。\n       之前这里的 bottom/top/max-height !important 会把面板顶出屏幕外。 */\n    .cpf-ball {\n        right: 16px !important;\n        bottom: calc(env(safe-area-inset-bottom, 0px) + 120px) !important;\n        width: 50px !important;\n        height: 50px !important;\n        z-index: 2147483005 !important;\n    }\n\n    .cpf-nav-label {\n        font-size: 10.5px;\n    }\n}\n\n@media (prefers-reduced-motion: reduce) {\n    .cpf-ball,\n    .cpf-ball::before,\n    .cpf-ball .cpf-ball-rings,\n    .cpf-ball-icon,\n    .cpf-panel,\n    .cpf-btn,\n    .cpf-progress-fill {\n        animation: none !important;\n        transition-duration: 1ms !important;\n    }\n}\n\n/* --------------------------------------------------------------------------\n   19. 模态对话框（顶层渲染，免疫祖先 transform / overflow）\n   -------------------------------------------------------------------------- */\n\n.cpf-dialog {\n    padding: 0;\n    border: 0;\n    background: transparent;\n    color: inherit;\n    max-width: 96vw;\n    max-height: 92vh;\n    overflow: visible;\n    margin: auto;\n}\n\n.cpf-dialog::backdrop {\n    background: rgba(0, 0, 0, 0.62);\n    backdrop-filter: blur(2px);\n    -webkit-backdrop-filter: blur(2px);\n}\n\n.cpf-dialog .cpf-panel {\n    position: relative;\n    margin: 0;\n    box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.85);\n}\n";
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
const THEMES = [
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
        link.href = new URL('./floating.css', '').href;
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

function initFloating() {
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

async function init() {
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
        const fn = window.CPF?.initFloating || globalThis.CPF?.initFloating;
        if (typeof fn === 'function') {
            await fn();
        }
        dbg('悬浮层已加载 (酒馆助手/Userscript模式)');
    } catch (e) {
        floatingLoaded = false;
        console.error('[ContinuityPorter] 悬浮层加载失败', e);
    }
}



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
