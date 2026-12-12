/**
 * test-dom.mjs —— 极简 DOM 垫片 + 悬浮层点击开合回归测试
 *
 * 目的：在没有浏览器的情况下，真实跑一遍 floating.js 的 mount 与点击流程，
 * 验证「点悬浮球 → 面板真的变成可见」这条链路不再断。
 *
 * 用法： node test-dom.mjs
 */

/* ── 极简 DOM 实现 ─────────────────────────────────────── */

function matches(node, sel) {
    if (!sel || !node) return false;
    let s = sel.trim();
    // 去掉伪类与属性选择器后缀
    s = s.replace(/:(checked|focus|hover|first-child|last-child)/g, '');
    s = s.replace(/\[[^\]]*\]/g, '');
    if (!s) return false;

    if (s.includes(',')) return s.split(',').some((one) => matches(node, one));

    const idPart = (s.match(/#([A-Za-z0-9_-]+)/) || [])[1];
    const classParts = [...s.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
    const tagPart = (s.match(/^([A-Za-z][A-Za-z0-9-]*)/) || [])[1];

    if (idPart && node.id !== idPart) return false;
    if (tagPart && node.tagName !== tagPart.toUpperCase()) return false;
    for (const c of classParts) if (!node.classList.contains(c)) return false;
    return !!(idPart || tagPart || classParts.length);
}

class El {
    constructor(tag) {
        this.tagName = String(tag || 'div').toUpperCase();
        this.id = '';
        this.children = [];
        this.parentNode = null;
        this.isConnected = false;
        this.style = {};
        this.attrs = Object.create(null);
        this._class = new Set();
        this.listeners = Object.create(null);
        this.textContent = '';
        this.value = '';
        this.checked = false;
        this.disabled = false;
        this.tabIndex = 0;
        this.scrollTop = 0;
        this.scrollHeight = 0;
        this.onclick = null;
        this.dataset = {};
        this.type = '';
        this.title = '';
        this.placeholder = '';
        this.rows = 0;
    }

    get classList() {
        const s = this._class;
        return {
            add: (...c) => c.forEach((x) => x && s.add(x)),
            remove: (...c) => c.forEach((x) => s.delete(x)),
            contains: (c) => s.has(c),
            toggle: (c, force) => {
                const on = force === undefined ? !s.has(c) : !!force;
                if (on) s.add(c);
                else s.delete(c);
                return on;
            },
        };
    }

    get className() {
        return [...this._class].join(' ');
    }

    set className(v) {
        this._class = new Set(String(v || '').split(/\s+/).filter(Boolean));
    }

    setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === 'id') this.id = String(v);
        else if (k === 'class') this.className = v;
        else if (k === 'value') this.value = String(v);
        else if (k === 'checked') this.checked = true;
        else if (k === 'disabled') this.disabled = true;
        else if (k === 'style') {
            for (const decl of String(v).split(';')) {
                const i = decl.indexOf(':');
                if (i < 0) continue;
                const prop = decl.slice(0, i).trim();
                const val = decl.slice(i + 1).trim();
                if (prop) this.style[prop.replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = val;
            }
        }
    }

    getAttribute(k) {
        return k in this.attrs ? this.attrs[k] : null;
    }

    removeAttribute(k) {
        delete this.attrs[k];
    }

    hasAttribute(k) {
        return k in this.attrs;
    }

    append(...kids) {
        for (const k of kids) {
            if (k === null || k === undefined || k === false) continue;
            if (typeof k === 'string' || typeof k === 'number') {
                this.textContent += String(k);
                continue;
            }
            k.parentNode = this;
            k.isConnected = true;
            this.children.push(k);
        }
    }

    appendChild(k) {
        this.append(k);
        return k;
    }

    remove() {
        if (this.parentNode) {
            const i = this.parentNode.children.indexOf(this);
            if (i >= 0) this.parentNode.children.splice(i, 1);
        }
        this.parentNode = null;
        this.isConnected = false;
    }

    addEventListener(type, fn) {
        (this.listeners[type] ||= []).push(fn);
    }

    removeEventListener(type, fn) {
        const arr = this.listeners[type] || [];
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
    }

    dispatchEvent(ev) {
        ev.target = ev.target || this;
        ev.currentTarget = this;
        ev.preventDefault = ev.preventDefault || (() => {});
        ev.stopPropagation = ev.stopPropagation || (() => {});
        for (const fn of [...(this.listeners[ev.type] || [])]) fn(ev);
        if (ev.type === 'click' && typeof this.onclick === 'function') this.onclick(ev);
        return true;
    }

    getBoundingClientRect() {
        return { left: 300, top: 600, width: 54, height: 54, right: 354, bottom: 654 };
    }

    get offsetWidth() {
        return 400;
    }

    get offsetHeight() {
        return 540;
    }

    get childElementCount() {
        return this.children.length;
    }

    get firstElementChild() {
        return this.children[0] ?? null;
    }

    get isContentEditable() {
        return false;
    }

    focus() {}

    // dialog 模态支持（真实浏览器行为的最简模拟）
    showModal() {
        this.open = true;
    }

    close() {
        this.open = false;
    }

    scrollIntoView() {}

    closest(sel) {
        let n = this;
        while (n) {
            if (n instanceof El && matches(n, sel)) return n;
            n = n.parentNode;
        }
        return null;
    }

    contains(other) {
        let n = other;
        while (n) {
            if (n === this) return true;
            n = n.parentNode;
        }
        return false;
    }

    querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
            for (const c of node.children) {
                if (matches(c, sel)) out.push(c);
                walk(c);
            }
        };
        walk(this);
        return out;
    }

    querySelector(sel) {
        return this.querySelectorAll(sel)[0] ?? null;
    }
}

function makeDocument() {
    const doc = new El('#document');
    doc.tagName = 'HTML';
    doc.isConnected = true;
    doc.head = new El('head');
    doc.body = new El('body');
    doc.head.isConnected = true;
    doc.body.isConnected = true;
    doc.head.parentNode = doc;
    doc.body.parentNode = doc;
    doc.documentElement = new El('html');
    doc.readyState = 'complete';
    doc.activeElement = doc.body;
    doc.createElement = (tag) => new El(tag);
    doc.createElementNS = (_ns, tag) => new El(tag);
    doc.createTextNode = (t) => {
        const n = new El('text');
        n.textContent = String(t);
        return n;
    };
    doc.getElementById = (id) => {
        const found = doc.querySelectorAll(`#${id}`);
        return found[0] ?? null;
    };
    doc.querySelectorAll = El.prototype.querySelectorAll.bind(
        { children: [doc.head, doc.body] }
    );
    doc.querySelector = (sel) => doc.querySelectorAll(sel)[0] ?? null;
    return doc;
}

/* ── 安装全局环境 ─────────────────────────────────────── */

const doc = makeDocument();

const store = new Map();
globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
};

globalThis.document = doc;
globalThis.window = globalThis;
globalThis.innerWidth = 390;
globalThis.innerHeight = 844;
globalThis.getComputedStyle = (node) => ({
    display: node.style.display || 'none',
    visibility: node.style.visibility || 'visible',
    opacity: node.style.opacity === undefined ? '1' : String(node.style.opacity),
});
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};

/* ── 跑测试 ───────────────────────────────────────────── */

// 先放一个最小可用的业务对象桩，避免 waitForApi 干等 15 秒
globalThis.ContinuityPorter = {
    settings: { profLibrary: {} },
    PROFILE_SECTIONS: [
        { id: 'identity', label: '身份锚点', hint: '' },
        { id: 'state', label: '截止状态', hint: '' },
    ],
    PROFILE_ORDER: ['identity', 'state'],
    logLine: () => {},
    clearLog: () => {},
    setProgress: () => {},
    toast: () => {},
    saveSettings: () => {},
    readUI: () => {},
};

const { initFloating } = await import('./floating.js');

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
    if (cond) {
        pass += 1;
        console.log(`  ✅ ${name}`);
    } else {
        fail += 1;
        console.log(`  ❌ ${name} ${extra}`);
    }
}

console.log('\n[1] 初始化悬浮层');
await initFloating();
const ball = doc.getElementById('cpf-ball');
const panel = doc.getElementById('cpf-panel');
check('悬浮球已挂载', !!ball);
check('悬浮面板已挂载', !!panel);
check('初始状态面板为 display:none', panel?.style.display === 'none', `实际=${panel?.style.display}`);

console.log('\n[2] 模拟一次点击（click 事件）');
ball.dispatchEvent({ type: 'click' });
check('点击后面板 display:flex', panel.style.display === 'flex', `实际=${panel.style.display}`);
check('面板带 cpf-open 类', panel.classList.contains('cpf-open'));
check('面板 opacity=1', String(panel.style.opacity) === '1', `实际=${panel.style.opacity}`);
check('面板 pointer-events=auto', panel.style.pointerEvents === 'auto');
const overlay = doc.getElementById('cpf-overlay');
const dialog = doc.getElementById('cpf-dialog');
check('面板已打开（dialog.open 或遮罩 flex）',
    dialog?.open === true || overlay?.style.display === 'flex',
    `dialog.open=${dialog?.open} ovl=${overlay?.style.display}`);
check('面板显示样式正确', panel.style.display === 'flex' || panel.style.display === '',
    `实际=${panel.style.display}`);
check('面板位于可视区域内（left/top 有值）',
    !!panel.style.left, `left=${panel.style.left} top=${panel.style.top}`);

console.log('\n[3] 再点一次应当收起');
await new Promise((r) => setTimeout(r, 500)); // 越过 450ms 防抖
ball.dispatchEvent({ type: 'click' });
check('再次点击后 display:none', panel.style.display === 'none', `实际=${panel.style.display}`);

console.log('\n[4] 触摸事件链路（touchstart/touchend 轻点）');
await new Promise((r) => setTimeout(r, 500));
ball.dispatchEvent({ type: 'touchstart', touches: [{ clientX: 320, clientY: 620 }] });
ball.dispatchEvent({ type: 'touchend', touches: [] });
check('轻点后面板打开', panel.style.display === 'flex', `实际=${panel.style.display}`);

console.log('\n[5] 拖动超过阈值不应打开面板');
await new Promise((r) => setTimeout(r, 1000)); // 越过触摸去重窗口
ball.dispatchEvent({ type: 'click' }); // 先收起
await new Promise((r) => setTimeout(r, 500));
ball.dispatchEvent({ type: 'touchstart', touches: [{ clientX: 320, clientY: 620 }] });
ball.dispatchEvent({ type: 'touchmove', touches: [{ clientX: 200, clientY: 400 }] });
ball.dispatchEvent({ type: 'touchend', touches: [] });
check('拖动后面板保持关闭', panel.style.display === 'none', `实际=${panel.style.display}`);

console.log('\n[6] 事件委托兜底：document 上的冒泡 click');
await new Promise((r) => setTimeout(r, 1000));
doc.dispatchEvent({ type: 'click', target: ball });
check('document 委托点击亦能打开', panel.style.display === 'flex', `实际=${panel.style.display}`);

console.log('\n────────────────────────────');
console.log(`结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exitCode = 1;
