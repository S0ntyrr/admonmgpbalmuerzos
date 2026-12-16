import {
    escuchar, alCambiarSesion, pisoDe, entrar, salir as cerrarSesion,
    guardarMenu, abrirPedidos, cambiarPin, guardarPersonas, quitarPedido, borrarPedidosDeHoy,
    guardarCumples, fijarExcepcion, NOVENA, quitarDeNovena, reiniciarNovena, resolverSolicitud, borrarSolicitud, proximoCumple, diaSemana, diasEntre,
    escucharConsentimientos, retirarPersona, VERSION_DATOS,
} from './datos.js?v=11';
import { libroPedido, descargar } from './xlsx.js?v=11';

(function () {
    const { esc, ordenados, celdas, fechaCorta, DIAS, ORDEN_SEMANA, TITULO, ENCABEZADOS } = window.Listado;
    const $ = id => document.getElementById(id);
    let E = null;
    let escuchando = false;
    let piso = '';
    let menuCargado = false;
    let personasEditadas = false;
    let cumplesEditados = false;
    let consentimientos = null; // null = aún cargando o sin permiso
    const fechaLarga = iso => `${DIAS[diaSemana(iso)]} ${fechaCorta(iso)}`;
    const ddmm = mmdd => mmdd.slice(3, 5) + '/' + mmdd.slice(0, 2);
    const horaDe = iso => { try { return new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' }); } catch { return ''; } };

    // Aviso flotante; el de inicio de sesión se muestra también dentro del formulario
    function alerta(id, msg, tipo) {
        window.Toast.show(msg, tipo);
        const a = $(id);
        if (id !== 'alerta-login') { a.hidden = true; return; }
        a.className = `alert alert-${tipo}`;
        a.textContent = msg;
        a.hidden = false;
        clearTimeout(a._t);
        a._t = setTimeout(() => { a.hidden = true; }, 6000);
    }

    async function accion(fn, mensaje) {
        try {
            await fn();
            alerta('alerta', mensaje, 'success');
        } catch (e) {
            console.error(e);
            alerta('alerta', e && e.code === 'permission-denied' ? 'Tu sesión no tiene permiso. Vuelve a entrar.' : 'No se pudo guardar. Revisa la conexión.', 'danger');
            throw e;
        }
    }

    function mostrarPanel() {
        $('vista-login').hidden = true;
        $('vista-panel').hidden = false;
        if (!escuchando) {
            escuchando = true;
            escuchar(st => { E = st; render(); window.Celebracion.revisar(E); });
            escucharConsentimientos(c => { consentimientos = c; if (E) renderDatos(); });
        }
    }
    function mostrarLogin() {
        $('vista-panel').hidden = true;
        $('vista-login').hidden = false;
        $('pin').value = '';
    }
    const lista = v => [...new Set(String(v || '').split(/[,\n]+/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean))];

    function render() {
        const m = E.menu;
        const lista = ordenados(E.pedidos, E.personas);
        const faltan = E.personas.filter(p => !E.pedidos[p]);

        $('fecha').textContent = 'Panel de administración' + (piso ? ' · ' + piso : '') + ' · ' + DIAS[E.dia] + ' ' + fechaCorta(E.fecha);
        $('k-pedidos').textContent = lista.length;
        $('k-faltan').textContent = faltan.length;
        $('k-dia').textContent = DIAS[E.dia];
        $('k-estado').textContent = E.finDeSemana ? 'Fin de semana' : E.abierto ? 'Abierto' : 'Cerrado';
        $('k-estado').style.color = E.abierto ? 'var(--green)' : 'var(--red)';
        $('btn-abrir').hidden = E.finDeSemana;
        $('btn-abrir').textContent = E.cerradoManual ? 'Abrir pedidos' : 'Cerrar pedidos';
        $('sopas-hoy').textContent = 'Sopas de hoy: ' + (E.sopasHoy.join(', ') || '—');

        // Tabla con el formato del Excel
        $('tabla').innerHTML = lista.length ? lista.map(([n, d]) => {
            const c = celdas(d);
            const medio = c.taza !== undefined
                ? `<td colspan="3">${esc(c.taza)}</td>`
                : `<td>${esc(c.proteina)}</td><td>${esc(c.complemento)}</td><td>${esc(c.sopa)}</td>`;
            const accionFila = c.cumple ? '<span title="Almuerzo de cumpleaños aprobado">🎂</span>'
                : `<button class="btn btn-ghost btn-sm" data-quitar="${esc(n)}" title="Quitar pedido">✕</button>`;
            return `<tr class="${c.cumple ? 'fila-cumple' : ''}"><td class="tp-nombre">${esc(n)}${c.cumple ? '<br><small>(CUMPLEAÑOS)</small>' : ''}</td>${medio}<td>${esc(c.bebida)}</td>
                <td class="tp-accion">${accionFila}</td></tr>`;
        }).join('') : '<tr><td colspan="5" class="muted">Aún no hay pedidos.</td><td class="tp-accion"></td></tr>';
        $('btn-reiniciar').hidden = !lista.length;
        $('faltan').innerHTML = faltan.length ? '<strong>Faltan por pedir:</strong> ' + esc(faltan.join(', ')) : '';

        // Formularios: se llenan una vez para no pisar lo que se está escribiendo
        if (!menuCargado) {
            menuCargado = true;
            $('dias').innerHTML = ORDEN_SEMANA.map(d => `
                <label class="day-row ${d === E.dia ? 'hoy' : ''}">
                    <span>${DIAS[d]}${d === E.dia ? ' <em>(hoy)</em>' : ''}</span>
                    <input type="text" data-dia="${d}" value="${esc((m.sopasPorDia[d] || []).join(', '))}">
                </label>`).join('');
            $('proteinas').value = m.proteinas.join(', ');
            $('complementos').value = m.complementos.join(', ');
            $('con-termino').value = (m.conTermino || []).join(', ');
            $('terminos-cfg').value = (m.terminos || []).join(', ');
            $('completo').value = (m.completo || []).join(', ');
            $('bebidas').value = m.bebidas.join(', ');
            $('hora-cierre').value = m.horaCierre || '';
            $('cumple-proteinas').value = m.cumple.proteinas.join(', ');
            $('cumple-con-termino').value = m.cumple.conTermino.join(', ');
            $('cumple-complementos').value = m.cumple.complementos.join(', ');
            $('cumple-bebidas').value = m.cumple.bebidas.join(', ');
        }
        if (!personasEditadas) $('personas').value = E.personas.join('\n');
        renderCumples();
        renderNovena();
        renderDatos();
    }

    // ---------- Protección de datos ----------
    function renderDatos() {
        const tb = $('tabla-datos');
        if (consentimientos === null) { tb.innerHTML = '<tr><td colspan="3" class="muted">Cargando aceptaciones…</td></tr>'; $('datos-total').textContent = ''; return; }
        const ok = p => consentimientos[p] && consentimientos[p].version === VERSION_DATOS;
        const n = E.personas.filter(ok).length;
        $('datos-total').textContent = `${n} / ${E.personas.length} aceptaron`;
        $('datos-total').className = 'badge ' + (n === E.personas.length ? 'badge-success' : 'badge-warning');
        const fechaDe = c => { try { return c.fecha && c.fecha.toDate ? horaDe(c.fecha.toDate().toISOString()) : ''; } catch { return ''; } };
        tb.innerHTML = E.personas.map(p => `<tr><td>${esc(p)}</td>
            <td>${ok(p) ? `<span class="badge badge-success">Aceptó</span> <small class="muted">${esc(fechaDe(consentimientos[p]))}</small>` : '<span class="badge badge-warning">Pendiente</span>'}</td>
            <td><button type="button" class="btn btn-danger btn-sm" data-retirar="${esc(p)}">Retirar</button></td></tr>`).join('')
            || '<tr><td colspan="3" class="muted">No hay personas en la lista.</td></tr>';
    }
    $('tabla-datos').addEventListener('click', e => {
        const b = e.target.closest('[data-retirar]');
        if (!b) return;
        const p = b.dataset.retirar;
        if (!confirm(`¿Retirar a ${p}?\n\nSe borran de forma permanente su nombre de la lista, su cumpleaños, su aceptación de datos, sus solicitudes de cumpleaños, sus pedidos del último año y su lugar en la novena.`)) return;
        b.disabled = true;
        accion(() => retirarPersona(p), `${p} fue retirado y sus datos se borraron.`).catch(() => { b.disabled = false; });
    });

    // ---------- Novena ----------
    const DIAS_N = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const diaN = iso => { const [y, m, d] = iso.split('-').map(Number); return `${DIAS_N[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} dic`; };
    function renderNovena() {
        const asig = (E.novena && E.novena.asignaciones) || {};
        $('novena-total').textContent = `${Object.keys(asig).length} / ${E.personas.length} sorteados`;
        $('btn-novena-reiniciar').hidden = !Object.keys(asig).length;
        $('novena-admin').innerHTML = NOVENA.map(g => {
            const m = Object.keys(asig).filter(p => asig[p] === g.grupo);
            return `<article class="tablero-grupo" style="--color:var(--brand)">
                <header><span class="tablero-num">${g.grupo}</span><div><strong>Grupo ${g.grupo}</strong><small>${esc(diaN(g.fecha))}</small></div>
                <span class="badge">${m.length}/${g.cupo}</span></header>
                <ul>${m.length ? m.map(p => `<li>${esc(p)} <button type="button" class="chip-x" data-novena-quitar="${esc(p)}" title="Quitar del sorteo">✕</button></li>`).join('') : '<li class="vacio">Aún nadie</li>'}</ul>
            </article>`;
        }).join('');
    }

    // ---------- Cumpleaños ----------
    function renderCumples() {
        const sols = Object.values(E.solicitudes);
        const orden = { pendiente: 0, aprobada: 1, rechazada: 2 };
        // Se muestran las pendientes y las de los últimos 30 días (o futuras)
        const visibles = sols.filter(s => s.estado === 'pendiente' || diasEntre(s.fecha, E.fecha) <= 30)
            .sort((a, b) => (orden[a.estado] - orden[b.estado]) || a.fecha.localeCompare(b.fecha));
        const pend = sols.filter(s => s.estado === 'pendiente').length;
        $('k-cumples').textContent = pend;
        $('sol-pendientes').textContent = pend ? pend + ' por aprobar' : 'Sin pendientes';
        $('sol-pendientes').className = 'badge ' + (pend ? 'badge-warning' : 'badge-success');
        const est = { pendiente: '<span class="badge badge-warning">Pendiente</span>', aprobada: '<span class="badge badge-success">Aprobada</span>', rechazada: '<span class="badge badge-danger">Rechazada</span>' };
        $('tabla-sol').innerHTML = visibles.length ? visibles.map(s => {
            const mmdd = E.cumples.fechas[s.persona] || '';
            const anticip = '';
            const menu = window.Listado.resumen(Object.assign({}, s, { tipo: 'plato' }));
            const acciones = s.estado === 'pendiente'
                ? `<div class="actions-row"><button class="btn btn-primary btn-sm" data-aprobar="${esc(s.id)}">Aprobar</button>
                   <input type="text" class="motivo" data-motivo="${esc(s.id)}" placeholder="Motivo (si rechazas)">
                   <button class="btn btn-danger btn-sm" data-rechazar="${esc(s.id)}">Rechazar</button></div>`
                : `<small>${s.estado === 'aprobada' ? 'Aprobó' : 'Rechazó'} ${esc(s.resueltaPor || '')} · ${esc(horaDe(s.resuelta))}${s.motivo ? '<br>Motivo: ' + esc(s.motivo) : ''}</small>
                   <button class="btn btn-ghost btn-sm" data-borrar-sol="${esc(s.id)}" title="Borrar del historial">✕</button>`;
            return `<tr><td><strong>${esc(s.persona)}</strong><br><small>Cumple: ${mmdd ? ddmm(mmdd) : '—'}</small></td>
                <td>${esc(fechaLarga(s.fecha))}<br><small>Solicitado ${esc(horaDe(s.creada))}${anticip !== '' ? ` (${anticip} días antes)` : ''}</small></td>
                <td>${esc(menu)}</td><td>${est[s.estado] || ''}</td><td>${acciones}</td></tr>`;
        }).join('') : '<tr><td colspan="5" class="muted">No hay solicitudes de cumpleaños.</td></tr>';

        // Excepciones (permitir solicitar fuera de los 8 días después del cumpleaños)
        const exc = Object.keys(E.cumples.excepciones || {});
        $('excepciones').innerHTML = exc.length ? exc.map(p =>
            `<span class="badge badge-info">${esc(p)} <button type="button" class="chip-x" data-quitar-exc="${esc(p)}" title="Quitar">✕</button></span>`).join(' ') : '<small class="muted">Ninguna.</small>';
        const conFecha = E.personas.filter(p => E.cumples.fechas[p]);
        const sel = $('exc-persona');
        const fp = JSON.stringify(conFecha);
        if (sel.dataset.firma !== fp) {
            sel.dataset.firma = fp;
            sel.innerHTML = '<option value="">— Persona —</option>' + conFecha.map(p => `<option>${esc(p)}</option>`).join('');
        }

        // Lista de fechas
        if (!cumplesEditados) {
            $('cumples').value = E.personas.map(p => E.cumples.fechas[p] ? `${p} – ${ddmm(E.cumples.fechas[p])}` : '').filter(Boolean).join('\n');
        }
        const sinFecha = E.personas.filter(p => !E.cumples.fechas[p]);
        $('sin-cumple').innerHTML = sinFecha.length ? '<strong>Sin fecha de cumpleaños:</strong> ' + esc(sinFecha.join(', ')) : '';
        const prox = conFecha.map(p => [p, proximoCumple(E.cumples.fechas[p], E.fecha)]).filter(([, f]) => f && diasEntre(E.fecha, f) >= 0 && diasEntre(E.fecha, f) <= 30)
            .sort((a, b) => a[1].localeCompare(b[1]));
        $('proximos-cumples').innerHTML = prox.length ? '<strong>Próximos 30 días:</strong> ' + prox.map(([p, f]) => esc(`${p} (${fechaCorta(f).slice(0, 5)})`)).join(', ') : '';
    }

    // ---- Eventos ----
    $('form-login').addEventListener('submit', async e => {
        e.preventDefault();
        const btn = e.submitter; if (btn) btn.disabled = true;
        try {
            await entrar($('piso').value, $('pin').value);
            window.Toast.show('Entraste como ' + $('piso').value + '.', 'success');
        } catch (err) {
            const c = err && err.code || '';
            alerta('alerta-login', /invalid|wrong-password|user-not-found|missing-password/.test(c) ? 'PIN incorrecto.' : (c === 'auth/too-many-requests' ? 'Demasiados intentos. Espera un momento.' : 'Sin conexión.'), 'danger');
        } finally { if (btn) btn.disabled = false; }
    });

    $('btn-salir').addEventListener('click', () => cerrarSesion().then(() => window.Toast.show('Cerraste sesión.', 'info')));

    $('form-pin').addEventListener('submit', async e => {
        e.preventDefault();
        const actual = $('pin-actual').value, nuevo = $('pin-nuevo').value, rep = $('pin-repite').value;
        if (!/^\d{6,}$/.test(nuevo)) return alerta('alerta-pin', 'El PIN nuevo debe tener al menos 6 números.', 'danger');
        if (nuevo !== rep) return alerta('alerta-pin', 'Los dos PIN nuevos no coinciden.', 'danger');
        const btn = e.submitter; if (btn) btn.disabled = true;
        try {
            await cambiarPin(actual, nuevo);
            e.target.reset();
            alerta('alerta-pin', 'PIN de ' + piso + ' cambiado. Desde ahora se entra con el nuevo.', 'success');
        } catch (err) {
            const c = err && err.code || '';
            alerta('alerta-pin', /invalid|wrong-password|missing-password/.test(c) ? 'El PIN actual no es correcto.'
                : c === 'auth/weak-password' ? 'El PIN nuevo es muy corto (mínimo 6).'
                : c === 'auth/too-many-requests' ? 'Demasiados intentos. Espera un momento.' : 'No se pudo cambiar el PIN.', 'danger');
        } finally { if (btn) btn.disabled = false; }
    });
    $('btn-abrir').addEventListener('click', () => { const abrir = E.cerradoManual; accion(() => abrirPedidos(abrir), abrir ? 'Pedidos abiertos.' : 'Pedidos cerrados por hoy.').catch(() => {}); });

    $('form-menu').addEventListener('submit', e => {
        e.preventDefault();
        const sopasPorDia = {};
        document.querySelectorAll('[data-dia]').forEach(i => { sopasPorDia[i.dataset.dia] = lista(i.value); });
        const proteinas = lista($('proteinas').value);
        if (!proteinas.length) return alerta('alerta', 'Escribe al menos una proteína.', 'danger');
        const hc = $('hora-cierre').value;
        const complementos = lista($('complementos').value);
        accion(() => guardarMenu({
            sopasPorDia, proteinas,
            conTermino: lista($('con-termino').value).filter(p => proteinas.includes(p)),
            terminos: lista($('terminos-cfg').value),
            complementos,
            completo: lista($('completo').value).filter(c => complementos.includes(c)),
            bebidas: lista($('bebidas').value),
            cumple: (() => {
                const cp = lista($('cumple-proteinas').value);
                return {
                    proteinas: cp,
                    conTermino: lista($('cumple-con-termino').value).filter(p => cp.includes(p)),
                    complementos: lista($('cumple-complementos').value),
                    bebidas: lista($('cumple-bebidas').value),
                };
            })(),
            horaCierre: /^\d{2}:\d{2}$/.test(hc) ? hc : '',
        }), 'Menú guardado.').then(() => { menuCargado = false; }).catch(() => {});
    });

    $('personas').addEventListener('input', () => { personasEditadas = true; });
    $('form-personas').addEventListener('submit', e => {
        e.preventDefault();
        const l = [...new Set($('personas').value.split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean))];
        accion(() => guardarPersonas(l), `Listado de personas actualizado (${l.length}).`)
            .then(() => { personasEditadas = false; }).catch(() => {});
    });

    // ---- Cumpleaños: fechas ----
    $('cumples').addEventListener('input', () => { cumplesEditados = true; });
    $('form-cumples').addEventListener('submit', e => {
        e.preventDefault();
        // Acepta "Nombre – DD/MM" o "Nombre 23 de septiembre"; el nombre se compara sin importar mayúsculas, tildes ni espacios
        const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const norm = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
            .replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
        const porClave = {};
        E.personas.forEach(p => { porClave[norm(p)] = p; });
        const fechas = {};
        const noEstan = [], invalidas = [];
        for (const linea of $('cumples').value.split('\n').map(t => t.trim()).filter(Boolean)) {
            let nombre = '', d = 0, mes = 0, mt;
            if ((mt = linea.match(/^(.*?)\s*[–—\-:|]?\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})$/))) {
                nombre = mt[1]; d = Number(mt[2]); mes = Number(mt[3]);
            } else if ((mt = norm(linea).match(/^(.*?)\s*[–—\-:|]?\s*(\d{1,2})\s+de\s+([a-z]+)$/))) {
                nombre = mt[1]; d = Number(mt[2]); mes = MESES.indexOf(mt[3] === 'setiembre' ? 'septiembre' : mt[3]) + 1;
            } else { invalidas.push(linea); continue; }
            const real = porClave[norm(nombre.replace(/[–—\-:|]\s*$/, ''))];
            if (!real) { noEstan.push(nombre.trim()); continue; }
            if (d < 1 || d > 31 || mes < 1 || mes > 12) { invalidas.push(linea); continue; }
            fechas[real] = String(mes).padStart(2, '0') + '-' + String(d).padStart(2, '0');
        }
        if (!Object.keys(fechas).length) return alerta('alerta', 'No se reconoció ninguna fecha. Usa "Nombre – DD/MM".', 'danger');
        const avisos = [];
        if (noEstan.length) avisos.push('No están en la lista de personas: ' + noEstan.join(', '));
        if (invalidas.length) avisos.push('Sin fecha válida: ' + invalidas.join(', '));
        accion(() => guardarCumples(fechas), `Fechas de cumpleaños guardadas (${Object.keys(fechas).length}).` + (avisos.length ? ' ' + avisos.join(' · ') : ''))
            .then(() => { cumplesEditados = false; }).catch(() => {});
    });

    // ---- Cumpleaños: solicitudes ----
    $('tabla-sol').addEventListener('click', e => {
        const ap = e.target.closest('[data-aprobar]');
        const re = e.target.closest('[data-rechazar]');
        const bo = e.target.closest('[data-borrar-sol]');
        if (ap) {
            const s = E.solicitudes[ap.dataset.aprobar];
            accion(() => resolverSolicitud(s, true, piso), `Almuerzo de cumpleaños de ${s.persona} aprobado.`).catch(() => {});
        } else if (re) {
            const s = E.solicitudes[re.dataset.rechazar];
            const motivo = ([...document.querySelectorAll('[data-motivo]')].find(i => i.dataset.motivo === s.id) || {}).value || '';
            if (!motivo.trim()) return alerta('alerta', 'Escribe el motivo del rechazo para que la persona lo vea.', 'danger');
            accion(() => resolverSolicitud(s, false, piso, motivo.trim()), `Solicitud de ${s.persona} rechazada.`).catch(() => {});
        } else if (bo) {
            const s = E.solicitudes[bo.dataset.borrarSol];
            if (s && confirm('¿Borrar del historial la solicitud de ' + s.persona + '? Si estaba aprobada, ya no saldrá en el listado.'))
                accion(() => borrarSolicitud(s.id), 'Solicitud borrada.').catch(() => {});
        }
    });
    $('btn-exc').addEventListener('click', () => {
        const p = $('exc-persona').value;
        if (!p) return alerta('alerta', 'Elige la persona.', 'danger');
        accion(() => fijarExcepcion(p, true), `${p} ya puede solicitar su almuerzo de cumpleaños fuera del plazo (cualquier día hábil de las próximas 2 semanas).`).catch(() => {});
    });
    $('excepciones').addEventListener('click', e => {
        const b = e.target.closest('[data-quitar-exc]');
        if (b) accion(() => fijarExcepcion(b.dataset.quitarExc, false), 'Excepción quitada.').catch(() => {});
    });

    $('novena-admin').addEventListener('click', e => {
        const b = e.target.closest('[data-novena-quitar]');
        if (b && confirm('¿Quitar a ' + b.dataset.novenaQuitar + ' del sorteo? Podrá volver a girar.'))
            accion(() => quitarDeNovena(b.dataset.novenaQuitar), b.dataset.novenaQuitar + ' quedó sin grupo y puede volver a girar.').catch(() => {});
    });
    $('btn-novena-reiniciar').addEventListener('click', () => {
        if (confirm('¿Borrar TODO el sorteo de la novena? Todos tendrán que volver a girar.'))
            accion(() => reiniciarNovena(), 'Se reinició el sorteo de la novena.').catch(() => {});
    });

    $('tabla').addEventListener('click', e => {
        const b = e.target.closest('[data-quitar]');
        if (b && confirm('¿Quitar el pedido de ' + b.dataset.quitar + '?')) accion(() => quitarPedido(b.dataset.quitar), 'Pedido de ' + b.dataset.quitar + ' eliminado.').catch(() => {});
    });

    $('btn-reiniciar').addEventListener('click', () => {
        if (confirm('¿Borrar TODOS los pedidos de hoy?')) accion(() => borrarPedidosDeHoy(), 'Se borraron todos los pedidos de hoy.').catch(() => {});
    });

    $('btn-exportar').addEventListener('click', () => {
        const filas = ordenados(E.pedidos, E.personas).map(([nombre, d]) => {
            const c = celdas(d);
            return Object.assign({ nombre: c.cumple ? nombre + ' (CUMPLEAÑOS)' : nombre }, c);
        });
        if (!filas.length) return window.Toast.show('Aún no hay pedidos para exportar.', 'info');
        const nombre = `Pedido almuerzo ${fechaCorta(E.fecha).replace(/\//g, '-')}.xlsx`;
        descargar(libroPedido(TITULO, ENCABEZADOS, filas), nombre);
        window.Toast.show(`Excel descargado con ${filas.length} pedido${filas.length === 1 ? '' : 's'}.`, 'success', nombre);
    });

    // La sesión de Firebase se recuerda en este navegador hasta cerrar sesión
    alCambiarSesion(user => {
        piso = pisoDe(user);
        if (user && piso) mostrarPanel();
        else { if (user) cerrarSesion(); mostrarLogin(); }
    });
})();
