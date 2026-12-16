import {
    escuchar, estado, guardarPedido, cancelarPedido, ahora, separarProteina,
    proximoCumple, fechasPosibles, diasEntre, diaSemana, idSolicitud, solicitarCumple, cancelarSolicitud,
    VENTANA_CUMPLE, AVISO_CUMPLE,
} from './datos.js?v=11';
import { asegurarConsentimiento } from './consentimiento.js?v=11';

(function () {
    const { esc, ordenados, resumen, fechaCorta, DIAS, ORDEN_SEMANA } = window.Listado;
    const $ = id => document.getElementById(id);
    const guardado = {
        get() { try { return localStorage.getItem('almuerzo_persona') || ''; } catch { return ''; } },
        set(v) { try { localStorage.setItem('almuerzo_persona', v); } catch {} },
    };

    let E = null;
    let firmaForm = '';
    let firmaPersonas = '';
    let firmaSemana = '';
    let firmaCumple = '';
    let editandoCumple = false;
    let persona = guardado.get();

    // Aviso flotante (siempre visible, aunque la página esté desplazada)
    function alerta(texto, tipo, detalle) {
        $('alerta').hidden = true;
        window.Toast.show(texto, tipo, detalle || '');
    }

    const opcion = (tipo, name, valor, texto, marcado) =>
        `<label class="choice"><input type="${tipo}" name="${name}" value="${esc(valor)}" ${marcado ? 'checked' : ''}><span>${esc(texto)}</span></label>`;

    function render() {
        const m = E.menu;
        const cumpleHoy = !!(E.pedidos[persona] && E.pedidos[persona].tipo === 'cumple');
        const mio = cumpleHoy ? null : E.pedidos[persona];
        const nombreDia = DIAS[E.dia];

        // Cabecera: el día se detecta solo
        $('hero-fecha').textContent = `Hoy es ${nombreDia} · ${fechaCorta(E.fecha)}`;
        $('hero-titulo').textContent = E.finDeSemana ? 'Hoy no hay pedidos de almuerzo' : `Sopas del ${nombreDia.toLowerCase()}`;
        $('hero-sopas').innerHTML = E.finDeSemana ? 'Los pedidos son de lunes a viernes. ¡Buen fin de semana!' : E.sopasHoy.length
            ? E.sopasHoy.map(s => `<strong>${esc(s)}</strong>`).join(' · ')
            : 'Hoy no hay sopas configuradas.';
        const est = $('hero-estado');
        est.className = 'badge ' + (E.abierto ? 'badge-success' : 'badge-danger');
        est.textContent = E.finDeSemana ? 'Fin de semana' : E.abierto ? 'Pedidos abiertos' + (m.horaCierre ? ' hasta ' + m.horaCierre : '') : 'Pedidos cerrados';

        // Semana
        const fs = JSON.stringify([m.sopasPorDia, E.dia]);
        if (fs !== firmaSemana) {
            firmaSemana = fs;
            $('semana').innerHTML = ORDEN_SEMANA.map(d => `
                <div class="day-card ${d === E.dia ? 'hoy' : ''}">
                    <div class="day-name">${DIAS[d]}${d === E.dia ? '<span class="day-tag">HOY</span>' : ''}</div>
                    <div class="day-soups">${(m.sopasPorDia[d] || []).map(esc).join(', ') || '—'}</div>
                </div>`).join('');
        }

        // Nombres
        const sel = $('persona');
        const fp = JSON.stringify(E.personas);
        if (fp !== firmaPersonas) {
            firmaPersonas = fp;
            sel.length = 1;
            E.personas.forEach(p => sel.add(new Option(p, p)));
        }
        for (const o of sel.options) if (o.value) o.textContent = o.value + (E.pedidos[o.value] ? '  ✓' : '');
        if (!E.personas.includes(persona)) persona = '';
        sel.value = persona;

        // Formulario (solo se rearma si cambió el menú o la persona, para no borrar lo que se está marcando)
        const ff = JSON.stringify([m, E.sopasHoy, persona, mio && mio.hora]);
        if (ff !== firmaForm) { firmaForm = ff; llenarFormulario(m, mio); }

        $('fs-todo').disabled = !E.abierto || cumpleHoy;
        $('btn-guardar').disabled = !E.abierto || cumpleHoy;
        $('btn-guardar').hidden = cumpleHoy;
        $('nota-cumple-hoy').hidden = !cumpleHoy;
        $('btn-guardar').textContent = mio ? 'Actualizar mi almuerzo' : 'Registrar almuerzo';
        $('btn-cancelar').hidden = !(mio && E.abierto);

        renderCumple();

        // Pedidos de hoy
        const lista = ordenados(E.pedidos, E.personas);
        $('contador').textContent = lista.length + ' / ' + E.personas.length;
        $('lista').innerHTML = lista.map(([n, d]) =>
            `<li class="${n === persona ? 'me' : ''}"><strong>${esc(n)}</strong><span>${esc(resumen(d))}</span></li>`).join('');
        $('lista-vacia').hidden = lista.length > 0;
    }

    const NOTA_TERMINO = { '1/2': 'Término medio', '3/4': 'Tres cuartos', '4/4': 'Bien asada' };

    function llenarFormulario(m, mio) {
        const tipo = mio ? mio.tipo : 'plato';
        document.querySelector(`input[name=tipo][value=${tipo}]`).checked = true;
        mostrarTipo();

        const plato = mio && mio.tipo === 'plato';
        const [base, termino] = separarProteina(plato ? mio.proteina : '', m);
        $('proteinas').innerHTML = m.proteinas.map(p => opcion('radio', 'proteina', p, p, base === p)).join('');
        $('terminos').innerHTML = m.terminos.map(t =>
            `<label class="choice"><input type="radio" name="termino" value="${esc(t)}" ${termino === t ? 'checked' : ''}><span>${esc(t)}${NOTA_TERMINO[t] ? `<small>${NOTA_TERMINO[t]}</small>` : ''}</span></label>`).join('');
        mostrarTermino();

        // Complemento: por defecto viene "Completo"; cada quien puede cambiarlo
        $('complementos').innerHTML = m.complementos.map(c =>
            opcion('checkbox', 'comp', c, c, plato ? mio.complementos.includes(c) : (m.completo || []).includes(c))).join('');
        $('completo-txt').textContent = (m.completo || []).length ? 'Completo = ' + m.completo.join(' + ') : '';
        $('btn-completo').hidden = !(m.completo || []).length;
        const pipa = mio && mio.tipo === 'plato' ? mio.sopa : '';
        $('pipas').innerHTML = opcion('radio', 'pipa', '', 'Sin sopa', !pipa) +
            E.sopasHoy.map(s => opcion('radio', 'pipa', s, 'Pipa de ' + s.toLowerCase(), pipa === s)).join('');
        const taza = mio && mio.tipo === 'taza' ? mio.sopa : '';
        $('tazas').innerHTML = E.sopasHoy.map(s => opcion('radio', 'taza', s, 'Taza de ' + s.toLowerCase(), taza === s)).join('');
        const conAcomp = !(mio && mio.tipo === 'taza' && mio.acomp === '');
        document.querySelector(`input[name=acomp][value="${conAcomp ? 'complementos' : ''}"]`).checked = true;
        const beb = mio ? mio.bebida : null;
        $('bebidas').innerHTML = m.bebidas.map(b => opcion('radio', 'bebida', b, b, beb === b)).join('') +
            opcion('radio', 'bebida', '', 'Sin bebida', beb === '');
    }

    // ================= Almuerzo de cumpleaños =================
    const fechaLarga = iso => `${DIAS[diaSemana(iso)]} ${fechaCorta(iso)}`;

    function datosCumple() {
        const mmdd = E.cumples.fechas[persona];
        if (!persona || !mmdd) return null;
        const excepcion = !!E.cumples.excepciones[persona];
        let cumple = proximoCumple(mmdd, E.fecha);
        if (!cumple) return null;
        // Con excepción se toma el último cumpleaños que ya pasó
        if (excepcion && diasEntre(E.fecha, cumple) > 0) cumple = (Number(cumple.slice(0, 4)) - 1) + cumple.slice(4);
        // Hoy solo se puede elegir si los pedidos del día siguen abiertos
        const fechasP = fechasPosibles(cumple, excepcion, E.fecha).filter(f => f !== E.fecha || E.abierto);
        const sol = E.solicitudes[idSolicitud(fechasP[0] || cumple, persona)] || E.solicitudes[idSolicitud(cumple, persona)] || null;
        return { cumple, sol, excepcion, faltan: diasEntre(E.fecha, cumple), fechas: fechasP };
    }

    function renderCumple() {
        const c = datosCumple();
        const card = $('cumple-card');
        // El botón se muestra desde 30 días antes; si ya hay solicitud, siempre se ve su estado
        if (!c || (!c.sol && !c.excepcion && c.faltan > AVISO_CUMPLE)) { card.hidden = true; editandoCumple = false; return; }
        card.hidden = false;
        const { sol } = c;
        const antes = c.faltan > 0 && !c.excepcion;          // todavía no es su cumpleaños
        const puede = !antes && c.fechas.length > 0;
        let html = `Tu cumpleaños es el <strong>${esc(fechaLarga(c.cumple))}</strong>. `;
        let badge = '';
        if (!sol) {
            html += c.excepcion && puede
                ? `Administración te habilitó para pedirlo fuera del plazo, hasta el <strong>${esc(fechaLarga(c.fechas[c.fechas.length - 1]))}</strong>.`
                : antes
                ? `Desde ese día y hasta ${VENTANA_CUMPLE} días después podrás pedir tu almuerzo de cumpleaños.`
                : puede
                    ? `Puedes pedirlo hasta el <strong>${esc(fechaLarga(c.fechas[c.fechas.length - 1]))}</strong>; administración lo aprueba.`
                    : 'Ya pasaron los ' + VENTANA_CUMPLE + ' días para pedirlo. Comunícate con administración.';
        } else {
            const menu = esc(window.Listado.resumen(Object.assign({}, sol, { tipo: 'plato' })));
            html += `Almuerzo para el <strong>${esc(fechaLarga(sol.fecha))}</strong>: ${menu}.`;
            if (sol.estado === 'pendiente') badge = '<span class="badge badge-warning">Pendiente de aprobación</span>';
            if (sol.estado === 'aprobada') badge = '<span class="badge badge-success">Aprobado 🎉</span>';
            if (sol.estado === 'rechazada') {
                badge = '<span class="badge badge-danger">Rechazado</span>';
                if (sol.motivo) html += ` <br><em>Motivo: ${esc(sol.motivo)}</em>`;
                if (!puede) html += ' <br>Ya pasó el plazo para volver a solicitarlo.';
            }
        }
        $('cumple-badge').innerHTML = badge;
        $('cumple-texto').innerHTML = html;

        const editable = puede && (!sol || sol.estado !== 'aprobada');
        $('btn-cumple-abrir').hidden = editandoCumple || !editable;
        $('btn-cumple-abrir').textContent = !sol ? '🎂 Solicitar almuerzo de cumpleaños'
            : sol.estado === 'rechazada' ? 'Volver a solicitar' : 'Cambiar mi solicitud';
        $('btn-cumple-cancelar').hidden = !(sol && sol.estado === 'pendiente');
        if (!editable) editandoCumple = false;
        $('form-cumple').hidden = !editandoCumple;

        const firma = JSON.stringify([E.menu.cumple, E.menu.sopasPorDia, c, persona]);
        if (firma !== firmaCumple) { firmaCumple = firma; llenarCumple(c); }
    }

    function llenarCumple(c) {
        const mc = E.menu.cumple;
        const sol = c.sol;
        const [base, termino] = separarProteina(sol ? sol.proteina : '', mc);
        $('c-fecha').innerHTML = c.fechas.map(f =>
            `<option value="${f}" ${sol && sol.fecha === f ? 'selected' : ''}>${esc(fechaLarga(f))}${f === c.cumple ? ' (tu cumpleaños)' : ''}${f === E.fecha ? ' (hoy)' : ''}</option>`).join('');
        $('c-proteinas').innerHTML = mc.proteinas.map(p => opcion('radio', 'c-proteina', p, p, base === p)).join('');
        $('c-terminos').innerHTML = E.menu.terminos.map(t =>
            `<label class="choice"><input type="radio" name="c-termino" value="${esc(t)}" ${termino === t ? 'checked' : ''}><span>${esc(t)}${NOTA_TERMINO[t] ? `<small>${NOTA_TERMINO[t]}</small>` : ''}</span></label>`).join('');
        $('c-complementos').innerHTML = mc.complementos.map(x => opcion('checkbox', 'c-comp', x, x, !!(sol && (sol.complementos || []).includes(x)))).join('');
        $('c-bebidas').innerHTML = mc.bebidas.map(b => opcion('radio', 'c-bebida', b, b, sol ? sol.bebida === b : false)).join('');
        llenarPipasCumple(sol ? sol.sopa : '');
        mostrarTerminoCumple();
    }

    // Las sopas dependen del día elegido para el almuerzo
    function llenarPipasCumple(marcada) {
        const f = $('c-fecha').value;
        const sopas = f ? (E.menu.sopasPorDia[diaSemana(f)] || []) : [];
        $('c-pipas').innerHTML = opcion('radio', 'c-pipa', '', 'Sin sopa', !marcada || !sopas.includes(marcada)) +
            sopas.map(x => opcion('radio', 'c-pipa', x, 'Pipa de ' + x.toLowerCase(), marcada === x)).join('');
    }

    function mostrarTerminoCumple() {
        const sel = document.querySelector('input[name=c-proteina]:checked');
        const conT = !!(sel && E.menu.cumple.conTermino.includes(sel.value));
        $('c-fs-termino').hidden = !conT;
    }

    $('c-proteinas').addEventListener('change', mostrarTerminoCumple);
    $('c-fecha').addEventListener('change', () => llenarPipasCumple(valor('c-pipa')));
    $('btn-cumple-abrir').addEventListener('click', () => { editandoCumple = true; renderCumple(); $('form-cumple').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('btn-cumple-cerrar').addEventListener('click', () => { editandoCumple = false; firmaCumple = ''; renderCumple(); });

    $('form-cumple').addEventListener('submit', async e => {
        e.preventDefault();
        const c = datosCumple();
        if (!c) return;
        if (!(await asegurarConsentimiento(persona))) return;
        const fecha = $('c-fecha').value;
        if (!c.fechas.includes(fecha)) return alerta('Elige una fecha válida para tu almuerzo.', 'danger');
        let proteina = valor('c-proteina');
        if (!proteina) return alerta('Elige la proteína de tu almuerzo de cumpleaños.', 'danger');
        if (E.menu.cumple.conTermino.includes(proteina)) {
            const t = valor('c-termino');
            if (!t) return alerta('Elige el término de la carne.', 'danger');
            proteina += ' ' + t;
        }
        const bebida = valor('c-bebida');
        if (!bebida) return alerta('Elige la limonada.', 'danger');
        const complementos = E.menu.cumple.complementos.filter(x => [...document.querySelectorAll('input[name=c-comp]:checked')].some(i => i.value === x));
        const btn = e.submitter; if (btn) btn.disabled = true;
        try {
            // Si cambió de año la fecha (cumpleaños a fin/inicio de año) se borra la solicitud anterior
            if (c.sol && c.sol.id !== idSolicitud(fecha, persona) && c.sol.estado === 'pendiente') await cancelarSolicitud(c.sol.id);
            await solicitarCumple({ persona, fecha, proteina, complementos, sopa: valor('c-pipa') || '', bebida });
            editandoCumple = false; firmaCumple = '';
            alerta('¡Tu solicitud de cumpleaños quedó enviada! 🎂', 'success', 'Queda pendiente hasta que administración la apruebe.');
        } catch (err) {
            console.error(err);
            alerta(err && err.code === 'permission-denied'
                ? `No se pudo enviar: se pide desde el día del cumpleaños hasta ${VENTANA_CUMPLE} días después, una sola vez al año.`
                : 'No hay conexión. Intenta de nuevo.', 'danger');
        } finally { if (btn) btn.disabled = false; }
    });

    $('btn-cumple-cancelar').addEventListener('click', async () => {
        const c = datosCumple();
        if (!c || !c.sol || !confirm('¿Cancelar tu solicitud de almuerzo de cumpleaños?')) return;
        try { await cancelarSolicitud(c.sol.id); editandoCumple = false; alerta('Se canceló tu solicitud de cumpleaños.', 'success'); }
        catch { alerta('No se pudo cancelar. Intenta de nuevo.', 'danger'); }
    });

    function mostrarTermino() {
        const sel = document.querySelector('input[name=proteina]:checked');
        const conT = !!(sel && E.menu.conTermino.includes(sel.value));
        $('fs-termino').hidden = !conT;
        if (conT) $('termino-de').textContent = sel.value.toLowerCase();
    }

    function marcarComplementos(lista) {
        document.querySelectorAll('input[name=comp]').forEach(i => { i.checked = lista.includes(i.value); });
    }

    function mostrarTipo() {
        const taza = document.querySelector('input[name=tipo]:checked').value === 'taza';
        $('sec-plato').hidden = taza;
        $('sec-taza').hidden = !taza;
    }

    // Valida y guarda en Firestore; la vista se actualiza sola con el cambio en vivo
    async function enviar(accion, body, boton) {
        boton.disabled = true;
        try {
            const e = estado();
            if (!e.personas.includes(body.persona)) throw new Error('Selecciona tu nombre de la lista.');
            if (!e.abierto) throw new Error('Los pedidos de hoy están cerrados.');
            const ya = !!e.pedidos[body.persona];
            if (accion === 'cancelar') {
                if (!ya) throw new Error('No tenías almuerzo registrado.');
                await cancelarPedido(body.persona);
                alerta('Se canceló el almuerzo de ' + body.persona + '.', 'success');
            } else {
                const m = e.menu;
                const sopa = e.sopasHoy.includes(body.sopa) ? body.sopa : '';
                const bebida = m.bebidas.includes(body.bebida) ? body.bebida : '';
                let p;
                if (body.tipo === 'taza') {
                    if (!sopa) throw new Error('Elige la sopa de la taza.');
                    p = { tipo: 'taza', sopa, acomp: body.acomp ? 'complementos' : '', bebida };
                } else {
                    const [base, termino] = separarProteina(body.proteina, m);
                    if (!m.proteinas.includes(base)) throw new Error('Elige la proteína.');
                    if (m.conTermino.includes(base) && !m.terminos.includes(termino)) throw new Error('Elige el término de la ' + base.toLowerCase() + '.');
                    p = { tipo: 'plato', proteina: body.proteina, complementos: m.complementos.filter(c => body.complementos.includes(c)), sopa, bebida };
                }
                p.hora = ahora();
                await guardarPedido(body.persona, p);
                firmaForm = '';
                alerta(ya ? 'Se actualizó tu almuerzo.' : '¡Tu almuerzo quedó registrado!', 'success', body.persona + ': ' + resumen(p));
            }
        } catch (err) {
            const msg = err && err.code === 'permission-denied'
                ? 'No se pudo guardar: los pedidos están cerrados o tu nombre no está en la lista.'
                : (err && err.message && !err.code ? err.message : 'No hay conexión. Intenta de nuevo.');
            alerta(msg, 'danger');
        } finally {
            boton.disabled = !(E && E.abierto);
        }
    }

    const valor = name => { const i = document.querySelector(`input[name=${name}]:checked`); return i ? i.value : null; };

    document.querySelectorAll('input[name=tipo]').forEach(i => i.addEventListener('change', mostrarTipo));
    $('proteinas').addEventListener('change', mostrarTermino);
    $('btn-completo').addEventListener('click', () => marcarComplementos(E.menu.completo || []));
    $('btn-ninguno').addEventListener('click', () => marcarComplementos([]));

    $('persona').addEventListener('change', async e => {
        persona = e.target.value;
        firmaForm = '';
        firmaCumple = '';
        editandoCumple = false;
        render();
        // Al elegir el nombre se pide la autorización de datos; si no acepta, se quita la selección
        if (persona && !(await asegurarConsentimiento(persona))) { persona = ''; firmaForm = ''; firmaCumple = ''; render(); }
        guardado.set(persona);
    });

    $('form-pedido').addEventListener('submit', async e => {
        e.preventDefault();
        if (!persona) return alerta('Selecciona tu nombre de la lista.', 'danger');
        if (!(await asegurarConsentimiento(persona))) return;
        const tipo = valor('tipo');
        const body = { persona, tipo, bebida: valor('bebida') || '' };
        if (tipo === 'taza') {
            body.sopa = valor('taza');
            if (!body.sopa) return alerta('Elige la sopa de la taza.', 'danger');
            body.acomp = valor('acomp') || '';
        } else {
            body.proteina = valor('proteina');
            if (!body.proteina) return alerta('Elige la proteína.', 'danger');
            if (E.menu.conTermino.includes(body.proteina)) {
                const t = valor('termino');
                if (!t) return alerta('Elige el término de la ' + body.proteina.toLowerCase() + '.', 'danger');
                body.proteina += ' ' + t;
            }
            body.complementos = [...document.querySelectorAll('input[name=comp]:checked')].map(i => i.value);
            body.sopa = valor('pipa') || '';
        }
        enviar('guardar', body, $('btn-guardar'));
    });

    $('btn-cancelar').addEventListener('click', e => {
        if (confirm('¿Cancelar tu almuerzo de hoy?')) enviar('cancelar', { persona }, e.target);
    });

    escuchar(st => { E = st; render(); window.Celebracion.revisar(E); }, () => alerta('No hay conexión con la base de datos.', 'danger'));
})();
