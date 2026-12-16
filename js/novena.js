import { escuchar, sortearNovena, NOVENA } from './datos.js?v=11';
import { asegurarConsentimiento } from './consentimiento.js?v=11';

(function () {
    const $ = id => document.getElementById(id);
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const limpio = n => String(n).replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim();
    const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const diaTexto = iso => { const [y, m, d] = iso.split('-').map(Number); const f = new Date(Date.UTC(y, m - 1, d)); return `${DIAS[f.getUTCDay()]} ${d} de diciembre`; };
    const COLORES = ['#c77624', '#1f9b52', '#c43d3d', '#346fe5', '#e7a83f', '#8e4e16', '#2f7d6b'];
    const guardado = {
        get() { try { return localStorage.getItem('almuerzo_persona') || ''; } catch { return ''; } },
        set(v) { try { localStorage.setItem('almuerzo_persona', v); } catch {} },
    };

    let E = null;
    const OTRO = '__otro';
    let persona = guardado.get();
    let modoOtro = false;
    let firmaPersonas = '';
    let girando = false;
    let angulo = 0; // grados, sentido horario

    // ---------- Ruleta ----------
    const cv = $('ruleta');
    const ctx = cv.getContext('2d');
    const N = NOVENA.length;
    const SEG = 360 / N;

    function dibujar() {
        const W = cv.width, R = W / 2 - 8, c = W / 2;
        ctx.clearRect(0, 0, W, W);
        const conteo = (E && E.novena.conteo) || {};
        NOVENA.forEach((g, i) => {
            const a0 = (-90 + i * SEG) * Math.PI / 180, a1 = (-90 + (i + 1) * SEG) * Math.PI / 180;
            const lleno = (conteo[g.grupo] || 0) >= g.cupo;
            ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, R, a0, a1); ctx.closePath();
            ctx.fillStyle = lleno ? '#cfc6bd' : COLORES[i];
            ctx.fill();
            ctx.strokeStyle = '#fffdfa'; ctx.lineWidth = 4; ctx.stroke();
            // Texto
            const am = (a0 + a1) / 2;
            ctx.save();
            ctx.translate(c + Math.cos(am) * R * 0.66, c + Math.sin(am) * R * 0.66);
            ctx.rotate(am + Math.PI / 2);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.font = 'bold 54px Arial';
            ctx.fillText(String(g.grupo), 0, 8);
            ctx.font = 'bold 19px Arial';
            ctx.fillText(lleno ? 'LLENO' : `Dic ${Number(g.fecha.slice(8))}`, 0, 36);
            ctx.restore();
        });
        // Borde con luces
        ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.lineWidth = 8; ctx.strokeStyle = '#8e4e16'; ctx.stroke();
        for (let k = 0; k < 28; k++) {
            const a = k * Math.PI * 2 / 28;
            ctx.beginPath(); ctx.arc(c + Math.cos(a) * R, c + Math.sin(a) * R, 5, 0, Math.PI * 2);
            ctx.fillStyle = k % 2 ? '#ffd7b2' : '#fff3b0'; ctx.fill();
        }
    }

    function girarHasta(grupo) {
        return new Promise(res => {
            const i = NOVENA.findIndex(g => g.grupo === grupo);
            const jitter = (Math.random() - 0.5) * SEG * 0.6;
            const destino = ((-(i + 0.5) * SEG + jitter) % 360 + 360) % 360;
            const actual = ((angulo % 360) + 360) % 360;
            const total = angulo + 360 * 7 + ((destino - actual + 360) % 360);
            const desde = angulo, dur = 6000, t0 = performance.now();
            let ultimoSeg = Math.floor(desde / SEG);
            cv.parentElement.classList.add('girando');
            const paso = t => {
                const p = Math.min(1, (t - t0) / dur);
                const e = 1 - Math.pow(1 - p, 4); // frena suave al final
                angulo = desde + (total - desde) * e;
                cv.style.transform = `rotate(${angulo}deg)`;
                const s = Math.floor(angulo / SEG);
                if (s !== ultimoSeg) { ultimoSeg = s; window.Musica.tic(); }
                if (p < 1) requestAnimationFrame(paso);
                else { cv.parentElement.classList.remove('girando'); res(); }
            };
            requestAnimationFrame(paso);
        });
    }

    // ---------- Pantalla ----------
    function render() {
        // Nombres
        const sel = $('persona');
        const asig = E.novena.asignaciones || {};
        // Lista de almuerzo + quienes se anotaron escribiendo su nombre
        const extras = Object.keys(asig).filter(p => !E.personas.includes(p)).sort((a, b) => a.localeCompare(b, 'es'));
        const todos = E.personas.concat(extras);
        const fp = JSON.stringify(todos);
        if (fp !== firmaPersonas) {
            firmaPersonas = fp;
            sel.length = 1;
            todos.forEach(p => sel.add(new Option(p, p)));
            sel.add(new Option('✍️ No aparezco en la lista…', OTRO));
        }
        for (const o of sel.options) if (o.value && o.value !== OTRO) o.textContent = o.value + (asig[o.value] ? `  ✓ grupo ${asig[o.value]}` : '');
        if (!modoOtro && !todos.includes(persona)) persona = '';
        sel.value = modoOtro ? OTRO : persona;
        $('otro-caja').hidden = !modoOtro;

        const ya = persona && asig[persona];
        const libres = NOVENA.reduce((n, g) => n + Math.max(0, g.cupo - ((E.novena.conteo || {})[g.grupo] || 0)), 0);
        $('btn-girar').disabled = girando || !persona || persona.length < 2 || !!ya || !libres;
        $('novena-estado').innerHTML = !persona ? (modoOtro ? 'Escribe tu nombre para girar.' : 'Selecciona tu nombre para girar.')
            : ya ? `Ya giraste: quedaste en el <strong>grupo ${ya}</strong> · ${esc(diaTexto(NOVENA[ya - 1].fecha))}.`
            : !libres ? 'Ya no quedan cupos en ningún grupo.' : '¡Listo! Gira la ruleta.';

        // Tablero
        const porGrupo = {};
        NOVENA.forEach(g => { porGrupo[g.grupo] = []; });
        E.personas.forEach(p => { if (asig[p]) porGrupo[asig[p]].push(p); });
        Object.keys(asig).forEach(p => { if (!E.personas.includes(p) && porGrupo[asig[p]]) porGrupo[asig[p]].push(p); });
        $('tablero').innerHTML = NOVENA.map((g, i) => {
            const m = porGrupo[g.grupo];
            return `<article class="tablero-grupo ${persona && asig[persona] === g.grupo ? 'mio' : ''}" style="--color:${COLORES[i]}">
                <header><span class="tablero-num">${g.grupo}</span>
                    <div><strong>Grupo ${g.grupo}</strong><small>${esc(diaTexto(g.fecha))}</small></div>
                    <span class="badge ${m.length >= g.cupo ? 'badge-success' : ''}">${m.length}/${g.cupo}</span></header>
                <ul>${m.length ? m.map(n => `<li class="${n === persona ? 'yo' : ''}">${esc(limpio(n))}</li>`).join('') : '<li class="vacio">Aún nadie</li>'}</ul>
            </article>`;
        }).join('');
        const total = Object.keys(asig).length;
        const cupos = NOVENA.reduce((n, g) => n + g.cupo, 0);
        $('novena-contador').textContent = `${total} / ${cupos} cupos`;
        const faltan = E.personas.filter(p => !asig[p]);
        $('sin-girar').innerHTML = faltan.length ? '<strong>Faltan por girar:</strong> ' + esc(faltan.map(limpio).join(', ')) : '¡Todos ya tienen grupo! 🎉';
        dibujar();
    }

    function mostrarResultado(nombre, grupo) {
        const g = NOVENA[grupo - 1];
        $('res-nombre').textContent = limpio(nombre);
        $('res-numero').textContent = grupo;
        $('res-numero').style.background = COLORES[grupo - 1];
        $('res-titulo').textContent = `¡Te tocó el grupo ${grupo}!`;
        $('res-dia').innerHTML = `Tu compartir es el <strong>${esc(diaTexto(g.fecha))}</strong>.`;
        $('resultado').hidden = false;
        window.Musica.fanfarria();
        window.Celebracion.fiesta(5000);
        $('res-cerrar').focus();
    }

    $('res-cerrar').addEventListener('click', () => { $('resultado').hidden = true; });
    $('resultado').addEventListener('click', e => { if (e.target === $('resultado')) $('resultado').hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') $('resultado').hidden = true; });

    $('persona').addEventListener('change', e => {
        if (e.target.value === OTRO) { modoOtro = true; persona = limpio($('persona-otro').value); render(); $('persona-otro').focus(); return; }
        modoOtro = false; persona = e.target.value; guardado.set(persona); render();
    });
    $('persona-otro').addEventListener('input', e => {
        persona = limpio(e.target.value).slice(0, 60);
        // Si escribió un nombre que ya está en la lista, lo selecciona
        const igual = E && E.personas.concat(Object.keys(E.novena.asignaciones || {})).find(p => limpio(p).toLowerCase() === persona.toLowerCase());
        if (igual) persona = igual;
        render();
    });

    $('btn-girar').addEventListener('click', async () => {
        if (girando || !persona) return;
        if (!(await asegurarConsentimiento(persona))) return;
        girando = true; render();
        window.Musica.iniciar();
        const quien = persona;
        try {
            const grupo = await sortearNovena(quien); // el grupo se decide y se guarda antes de girar
            await girarHasta(grupo);
            if (modoOtro) { modoOtro = false; $('persona-otro').value = ''; guardado.set(quien); }
            mostrarResultado(quien, grupo);
            window.Toast.show(`${limpio(quien)} quedó en el grupo ${grupo}.`, 'success', diaTexto(NOVENA[grupo - 1].fecha));
        } catch (err) {
            console.error(err);
            const c = err && err.code;
            window.Toast.show(c === 'novena/ya' ? `Ya giraste: estás en el grupo ${err.grupo}.`
                : c === 'novena/lleno' ? 'Ya no quedan cupos en ningún grupo.'
                : c === 'permission-denied' ? 'No se pudo guardar el sorteo. Avísale a administración.'
                : 'No hay conexión. Intenta de nuevo.', 'danger');
        } finally { girando = false; render(); }
    });

    // ---------- Música ----------
    const btnM = $('btn-musica');
    btnM.addEventListener('click', () => { const st = window.Musica.estado(); if (!st.sonando && !st.silencio) window.Musica.iniciar(); else window.Musica.alternar(); });
    window.Musica.alCambiar(({ sonando, silencio }) => {
        btnM.textContent = silencio ? '🔇 Noche de paz (apagada)' : sonando ? '🔊 Noche de paz' : '▶ Noche de paz';
        $('musica-ayuda').hidden = sonando || silencio;
    });
    // Los navegadores no dejan sonar música sin un toque del usuario: arranca con el primero
    const primerToque = e => { if (e && e.target && e.target.closest && e.target.closest('#btn-musica')) return; window.Musica.iniciar(); document.removeEventListener('pointerdown', primerToque); document.removeEventListener('keydown', primerToque); };
    document.addEventListener('pointerdown', primerToque);
    document.addEventListener('keydown', primerToque);

    dibujar();
    escuchar(st => { E = st; render(); }, () => window.Toast.show('No hay conexión con la base de datos.', 'danger'));
})();
