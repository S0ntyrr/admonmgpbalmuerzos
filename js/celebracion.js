// Anuncio de cumpleaños: banner + confeti y fuegos artificiales (canvas, sin librerías).
// Se llama con el estado de la app: Celebracion.revisar(E)
(function (root) {
    const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const COLORES = ['#c77624', '#f2b46b', '#ffd7b2', '#1f9b52', '#346fe5', '#e7a83f', '#c43d3d', '#ffffff'];
    const reducido = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const limpio = n => String(n).replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim();
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fechaUTC = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
    const mas = (iso, n) => { const d = fechaUTC(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    let firma = '';
    let animando = false;

    // Quién cumple hoy. Los viernes también se anuncian los del sábado y el domingo.
    function cumpleaneros(E) {
        const hoyMD = E.fecha.slice(5);
        const dow = fechaUTC(E.fecha).getUTCDay();
        const extra = dow === 5 ? [mas(E.fecha, 1), mas(E.fecha, 2)] : [];
        const out = [];
        for (const p of E.personas) {
            const md = (E.cumples && E.cumples.fechas || {})[p];
            if (!md) continue;
            if (md === hoyMD) out.push({ nombre: p, cuando: 'hoy' });
            else {
                const f = extra.find(x => x.slice(5) === md);
                if (f) out.push({ nombre: p, cuando: 'el ' + DIAS[fechaUTC(f).getUTCDay()] });
            }
        }
        return out;
    }

    function banner(lista) {
        let b = document.getElementById('cumple-banner');
        if (!lista.length) { if (b) b.remove(); return null; }
        if (!b) {
            b = document.createElement('section');
            b.id = 'cumple-banner';
            b.className = 'cumple-banner';
            const main = document.querySelector('main.container:not([hidden])') || document.querySelector('main');
            main.insertBefore(b, main.firstChild);
        }
        const hoy = lista.filter(x => x.cuando === 'hoy');
        const finde = lista.filter(x => x.cuando !== 'hoy');
        const nombres = arr => arr.map(x => `<strong>${esc(limpio(x.nombre))}</strong>`).join(arr.length > 2 ? ', ' : ' y ');
        let titulo = '';
        if (hoy.length) titulo = `¡Feliz cumpleaños, ${nombres(hoy)}!`;
        else titulo = `¡Este fin de semana cumple${finde.length > 1 ? 'n' : ''} años ${nombres(finde)}!`;
        const sub = hoy.length && finde.length
            ? `Y este fin de semana: ${finde.map(x => esc(limpio(x.nombre)) + ' (' + x.cuando + ')').join(', ')}.`
            : 'Todo el equipo de administración le desea un excelente día. 🎉';
        b.innerHTML = `<div class="cumple-banner-emoji" aria-hidden="true">🎂</div>
            <div class="cumple-banner-texto"><span class="eyebrow">Cumpleaños</span><h2>${titulo}</h2><p>${sub}</p></div>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-celebrar">🎉 Celebrar</button>`;
        b.querySelector('#btn-celebrar').addEventListener('click', () => fiesta());
        return b;
    }

    function fiesta(duracion = 6500) {
        if (animando) return;
        animando = true;
        const cv = document.createElement('canvas');
        cv.className = 'cumple-canvas';
        document.body.appendChild(cv);
        const ctx = cv.getContext('2d');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const ajustar = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
        ajustar();
        addEventListener('resize', ajustar);
        const W = () => innerWidth, H = () => innerHeight;
        const rnd = (a, b) => a + Math.random() * (b - a);
        const piezas = [];
        const chispas = [];

        // Confeti que cae desde arriba y dos cañones laterales
        const confeti = (x, y, vx, vy) => piezas.push({
            x, y, vx, vy, w: rnd(6, 11), h: rnd(8, 16), rot: rnd(0, Math.PI), vr: rnd(-0.25, 0.25),
            color: COLORES[(Math.random() * COLORES.length) | 0], vida: 1, forma: Math.random() < 0.25 ? 'circulo' : 'papel',
        });
        for (let i = 0; i < 140; i++) confeti(rnd(0, W()), rnd(-H(), -10), rnd(-1, 1), rnd(1.5, 4));
        for (let i = 0; i < 70; i++) { confeti(0, H() * 0.7, rnd(4, 11), rnd(-14, -6)); confeti(W(), H() * 0.7, rnd(-11, -4), rnd(-14, -6)); }

        // Fuegos artificiales: un cohete sube y explota en chispas
        const cohetes = [];
        const lanzar = () => cohetes.push({ x: rnd(W() * 0.15, W() * 0.85), y: H(), vy: rnd(-12, -9), meta: rnd(H() * 0.15, H() * 0.45), color: COLORES[(Math.random() * 7) | 0] });
        const explotar = c => {
            const n = 60;
            for (let i = 0; i < n; i++) {
                const a = (Math.PI * 2 * i) / n, v = rnd(2, 6);
                chispas.push({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 1, color: Math.random() < 0.3 ? '#ffffff' : c.color });
            }
        };
        const inicio = performance.now();
        let ultimoCohete = 0;

        function cuadro(t) {
            const pasado = t - inicio;
            ctx.clearRect(0, 0, W(), H());
            if (pasado < duracion - 1500 && t - ultimoCohete > 550) { lanzar(); ultimoCohete = t; }
            for (let i = cohetes.length - 1; i >= 0; i--) {
                const c = cohetes[i];
                c.y += c.vy; c.vy *= 0.985;
                ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, Math.PI * 2); ctx.fill();
                if (c.y <= c.meta || c.vy > -2) { explotar(c); cohetes.splice(i, 1); }
            }
            for (let i = chispas.length - 1; i >= 0; i--) {
                const s = chispas[i];
                s.x += s.vx; s.y += s.vy; s.vy += 0.06; s.vx *= 0.98; s.vy *= 0.98; s.vida -= 0.014;
                if (s.vida <= 0) { chispas.splice(i, 1); continue; }
                ctx.globalAlpha = s.vida; ctx.fillStyle = s.color;
                ctx.beginPath(); ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2); ctx.fill();
            }
            const desvanecer = pasado > duracion - 1200 ? Math.max(0, (duracion - pasado) / 1200) : 1;
            for (let i = piezas.length - 1; i >= 0; i--) {
                const p = piezas[i];
                p.x += p.vx; p.y += p.vy; p.vy = Math.min(p.vy + 0.18, 5); p.vx *= 0.99; p.rot += p.vr;
                if (p.y > H() + 20) { piezas.splice(i, 1); continue; }
                ctx.globalAlpha = desvanecer;
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
                if (p.forma === 'circulo') { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
                else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 2);
                ctx.restore();
            }
            ctx.globalAlpha = 1;
            if (pasado < duracion || chispas.length) requestAnimationFrame(cuadro);
            else { removeEventListener('resize', ajustar); cv.remove(); animando = false; }
        }
        requestAnimationFrame(cuadro);
    }

    function revisar(E) {
        if (!E || !E.cumples || E.finDeSemana) { banner([]); return; }
        const lista = cumpleaneros(E);
        const f = JSON.stringify([E.fecha, lista]);
        if (f === firma) return;
        firma = f;
        const b = banner(lista);
        if (!b) return;
        // La fiesta se reproduce sola una vez al día en cada navegador; luego, con el botón "Celebrar"
        const clave = 'cumple_visto_' + E.fecha + '_' + lista.map(x => x.nombre).join('|');
        let visto = false;
        try { visto = localStorage.getItem(clave) === '1'; localStorage.setItem(clave, '1'); } catch {}
        if (!visto && !reducido()) setTimeout(() => fiesta(), 400);
    }

    root.Celebracion = { revisar, fiesta };
})(window);
