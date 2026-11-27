import { escuchar, estado, guardarPedido, cancelarPedido, ahora, separarProteina } from './datos.js';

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
    let persona = guardado.get();

    function alerta(texto, tipo) {
        const a = $('alerta');
        a.className = `alert alert-${tipo}`;
        a.textContent = texto;
        a.hidden = false;
        clearTimeout(alerta.t);
        alerta.t = setTimeout(() => { a.hidden = true; }, 5000);
    }

    const opcion = (tipo, name, valor, texto, marcado) =>
        `<label class="choice"><input type="${tipo}" name="${name}" value="${esc(valor)}" ${marcado ? 'checked' : ''}><span>${esc(texto)}</span></label>`;

    function render() {
        const m = E.menu;
        const mio = E.pedidos[persona];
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

        $('fs-todo').disabled = !E.abierto;
        $('btn-guardar').disabled = !E.abierto;
        $('btn-guardar').textContent = mio ? 'Actualizar mi almuerzo' : 'Registrar almuerzo';
        $('btn-cancelar').hidden = !(mio && E.abierto);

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
                alerta(ya ? 'Listo, se actualizó tu almuerzo.' : '¡Listo! Tu almuerzo quedó registrado.', 'success');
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

    $('persona').addEventListener('change', e => {
        persona = e.target.value;
        guardado.set(persona);
        firmaForm = '';
        render();
    });

    $('form-pedido').addEventListener('submit', e => {
        e.preventDefault();
        if (!persona) return alerta('Selecciona tu nombre de la lista.', 'danger');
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

    escuchar(st => { E = st; render(); }, () => alerta('No hay conexión con la base de datos.', 'danger'));
})();
