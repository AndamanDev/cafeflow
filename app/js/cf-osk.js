/**
 * CafeFlow — แป้นพิมพ์ลอยบนจอ (On-Screen Keyboard)
 *
 * ใช้กับเครื่องจอสัมผัสที่ไม่มีคีย์บอร์ดจริง (Edge โหมดคีออสก์ไม่เด้งแป้นพิมพ์ของ Windows ให้)
 *   CFOsk.attach([inputEl, ...], { onEnter(el) {...} })
 *
 * - แผงลอย ลากย้ายได้ที่แถบหัว · จำตำแหน่งล่าสุดไว้ในเครื่อง
 * - เปิดเองเมื่อแตะช่องกรอกบนจอสัมผัส (pointer: coarse) · ปุ่ม toggle() ใช้เปิด/ปิดเองได้ทุกเครื่อง
 * - กดปุ่มแล้วโฟกัสไม่หลุดจากช่องกรอก (preventDefault ตอน pointerdown)
 * - ภาษาอังกฤษ + ตัวเลข + สัญลักษณ์ (ชื่อผู้ใช้/รหัสผ่านเป็นตัวอังกฤษ)
 */
const CFOsk = (() => {
    const POS_KEY = 'cf.osk.pos';
    const LAYOUTS = {
        lower: [
            ['1','2','3','4','5','6','7','8','9','0','{bksp}'],
            ['q','w','e','r','t','y','u','i','o','p'],
            ['a','s','d','f','g','h','j','k','l','{enter}'],
            ['{shift}','z','x','c','v','b','n','m','.','-','_'],
            ['{sym}','{left}','{space}','{right}','{close}'],
        ],
        sym: [
            ['1','2','3','4','5','6','7','8','9','0','{bksp}'],
            ['!','@','#','$','%','^','&','*','(',')'],
            ['+','=','/','\\','?',':',';','\'','"','{enter}'],
            ['~','`','<','>','[',']','{','}','|',',','.'],
            ['{abc}','{left}','{space}','{right}','{close}'],
        ],
    };
    const LABEL = {
        '{bksp}': '⌫', '{enter}': 'Enter', '{shift}': '⇧', '{space}': ' ',
        '{sym}': '?123', '{abc}': 'ABC', '{left}': '◀', '{right}': '▶', '{close}': 'ซ่อน',
    };

    let panel = null, keysEl = null, target = null, layer = 'lower', shift = false;
    let opts = {}, inputs = [];

    const isTouch = () => window.matchMedia && matchMedia('(pointer: coarse)').matches;

    function build() {
        panel = document.createElement('div');
        panel.className = 'cf-osk';
        panel.hidden = true;
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', 'แป้นพิมพ์บนจอ');
        panel.innerHTML = '<div class="cf-osk-bar"><span class="cf-osk-grip">⋮⋮ ลากเพื่อย้าย</span>'
            + '<button type="button" class="cf-osk-x" aria-label="ปิดแป้นพิมพ์">✕</button></div>'
            + '<div class="cf-osk-keys"></div>';
        keysEl = panel.querySelector('.cf-osk-keys');
        document.body.appendChild(panel);

        // แตะที่แผงต้องไม่ดึงโฟกัสออกจากช่องกรอก
        panel.addEventListener('pointerdown', (e) => e.preventDefault());
        panel.querySelector('.cf-osk-x').addEventListener('click', hide);
        keysEl.addEventListener('click', (e) => {
            const k = e.target.closest('[data-k]');
            if (k) press(k.dataset.k);
        });
        makeDraggable(panel.querySelector('.cf-osk-bar'));
        window.addEventListener('resize', () => { if (!panel.hidden) clamp(); });
        render();
    }

    function render() {
        keysEl.innerHTML = LAYOUTS[layer].map(row => '<div class="cf-osk-row">' + row.map(k => {
            const special = k.length > 1 && k.startsWith('{');
            let text = special ? LABEL[k] : (shift ? k.toUpperCase() : k);
            const cls = ['cf-osk-key'];
            if (special) cls.push('is-fn', 'k-' + k.slice(1, -1));
            if (k === '{shift}' && shift) cls.push('is-on');
            const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
            const val = k.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
            return `<button type="button" class="${cls.join(' ')}" data-k="${val}" tabindex="-1">${esc}</button>`;
        }).join('') + '</div>').join('');
    }

    function insert(text) {
        if (!target) return;
        const el = target;
        const v = el.value;
        const s = el.selectionStart ?? v.length, e = el.selectionEnd ?? v.length;
        el.value = v.slice(0, s) + text + v.slice(e);
        el.setSelectionRange(s + text.length, s + text.length);
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function press(k) {
        if (!target) target = inputs[0] || null;
        if (target && document.activeElement !== target) target.focus();
        const el = target;
        switch (k) {
            case '{bksp}': {
                if (!el) return;
                const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
                if (s !== e) { el.setSelectionRange(s, e); insert(''); }
                else if (s > 0) { el.setSelectionRange(s - 1, s); insert(''); }
                return;
            }
            case '{space}': insert(' '); return;
            case '{shift}': shift = !shift; render(); return;
            case '{sym}':   layer = 'sym'; shift = false; render(); return;
            case '{abc}':   layer = 'lower'; render(); return;
            case '{close}': hide(); return;
            case '{left}':
            case '{right}': {
                if (!el) return;
                const p = (el.selectionStart ?? 0) + (k === '{left}' ? -1 : 1);
                const c = Math.max(0, Math.min(el.value.length, p));
                el.setSelectionRange(c, c);
                return;
            }
            case '{enter}':
                if (opts.onEnter) opts.onEnter(el);
                return;
            default:
                insert(shift ? k.toUpperCase() : k);
                if (shift) { shift = false; render(); }   // shift ครั้งเดียว เหมือนแป้นมือถือ
        }
    }

    /* ── ตำแหน่ง + ลาก ── */
    function loadPos() {
        try { return JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch { return null; }
    }
    function savePos() {
        try { localStorage.setItem(POS_KEY, JSON.stringify({ x: panel.offsetLeft, y: panel.offsetTop })); } catch {}
    }
    function place() {
        const p = loadPos();
        if (p) { panel.style.left = p.x + 'px'; panel.style.top = p.y + 'px'; }
        else {   // ค่าเริ่มต้น: กึ่งกลางล่างจอ
            panel.style.left = Math.max(8, (innerWidth - panel.offsetWidth) / 2) + 'px';
            panel.style.top = Math.max(8, document.documentElement.clientHeight - panel.offsetHeight - 12) + 'px';
        }
        clamp();
    }
    function clamp() {
        const x = Math.min(Math.max(0, panel.offsetLeft), Math.max(0, innerWidth - panel.offsetWidth));
        const y = Math.min(Math.max(0, panel.offsetTop), Math.max(0, document.documentElement.clientHeight - panel.offsetHeight));
        panel.style.left = x + 'px'; panel.style.top = y + 'px';
    }
    function makeDraggable(handle) {
        let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
        handle.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button')) return;
            dragging = true; sx = e.clientX; sy = e.clientY;
            ox = panel.offsetLeft; oy = panel.offsetTop;
            handle.setPointerCapture(e.pointerId);
            panel.classList.add('is-dragging');
        });
        handle.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            panel.style.left = (ox + e.clientX - sx) + 'px';
            panel.style.top = (oy + e.clientY - sy) + 'px';
            clamp();
        });
        const end = () => {
            if (!dragging) return;
            dragging = false; panel.classList.remove('is-dragging'); savePos();
        };
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
    }

    /* ── API ── */
    function show(el) {
        if (!panel) build();
        if (el) target = el;
        const wasHidden = panel.hidden;
        panel.hidden = false;
        document.body.classList.add('cf-osk-open');
        if (wasHidden) place();
        document.dispatchEvent(new CustomEvent('cf-osk', { detail: { open: true } }));
    }
    function hide() {
        if (!panel || panel.hidden) return;
        panel.hidden = true;
        document.body.classList.remove('cf-osk-open');
        shift = false; layer = 'lower'; render();
        document.dispatchEvent(new CustomEvent('cf-osk', { detail: { open: false } }));
    }
    function toggle() {
        if (panel && !panel.hidden) { hide(); return; }
        const el = inputs.includes(document.activeElement) ? document.activeElement : (target || inputs[0]);
        show(el);
        if (el) el.focus();
    }
    function attach(list, options = {}) {
        inputs = list.filter(Boolean);
        opts = options;
        inputs.forEach(el => {
            el.addEventListener('focus', () => {
                target = el;
                if (isTouch()) show(el);
            });
            // ช่องที่โฟกัสอยู่แล้ว (เช่น autofocus) แตะซ้ำไม่เกิด focus — ดักการแตะด้วย
            el.addEventListener('pointerup', (e) => {
                if (e.pointerType === 'touch' || e.pointerType === 'pen') { target = el; show(el); }
            });
        });
    }

    return { attach, show, hide, toggle, isOpen: () => !!panel && !panel.hidden };
})();

window.CFOsk = CFOsk;
