import {
    escuchar, alCambiarSesion, pisoDe, entrar, salir as cerrarSesion,
    guardarMenu, abrirPedidos, cambiarPin, guardarPersonas, quitarPedido, borrarPedidosDeHoy,
} from './datos.js';
import { libroPedido, descargar } from './xlsx.js';

(function () {
    const { esc, ordenados, celdas, fechaCorta, DIAS, ORDEN_SEMANA, TITULO, ENCABEZADOS } = window.Listado;
    const $ = id => document.getElementById(id);
    let E = null;
    let escuchando = false;
    let piso = '';
    let menuCargado = false;
    let personasEditadas = false;

    function alerta(id, msg, tipo) {
        const a = $(id);
        a.className = `alert alert-${tipo}`;
        a.textContent = msg;
        a.hidden = false;
        clearTimeout(a._t);
        a._t = setTimeout(() => { a.hidden = true; }, 5000);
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
        if (!escuchando) { escuchando = true; escuchar(st => { E = st; render(); }); }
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
            return `<tr><td class="tp-nombre">${esc(n)}</td>${medio}<td>${esc(c.bebida)}</td>
                <td class="tp-accion"><button class="btn btn-ghost btn-sm" data-quitar="${esc(n)}" title="Quitar pedido">✕</button></td></tr>`;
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
        }
        if (!personasEditadas) $('personas').value = E.personas.join('\n');
    }

    // ---- Eventos ----
    $('form-login').addEventListener('submit', async e => {
        e.preventDefault();
        const btn = e.submitter; if (btn) btn.disabled = true;
        try {
            await entrar($('piso').value, $('pin').value);
        } catch (err) {
            const c = err && err.code || '';
            alerta('alerta-login', /invalid|wrong-password|user-not-found|missing-password/.test(c) ? 'PIN incorrecto.' : (c === 'auth/too-many-requests' ? 'Demasiados intentos. Espera un momento.' : 'Sin conexión.'), 'danger');
        } finally { if (btn) btn.disabled = false; }
    });

    $('btn-salir').addEventListener('click', () => cerrarSesion());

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

    $('tabla').addEventListener('click', e => {
        const b = e.target.closest('[data-quitar]');
        if (b && confirm('¿Quitar el pedido de ' + b.dataset.quitar + '?')) accion(() => quitarPedido(b.dataset.quitar), 'Pedido de ' + b.dataset.quitar + ' eliminado.').catch(() => {});
    });

    $('btn-reiniciar').addEventListener('click', () => {
        if (confirm('¿Borrar TODOS los pedidos de hoy?')) accion(() => borrarPedidosDeHoy(), 'Se borraron todos los pedidos de hoy.').catch(() => {});
    });

    $('btn-exportar').addEventListener('click', () => {
        const filas = ordenados(E.pedidos, E.personas).map(([nombre, d]) => Object.assign({ nombre }, celdas(d)));
        descargar(libroPedido(TITULO, ENCABEZADOS, filas), `Pedido almuerzo ${fechaCorta(E.fecha).replace(/\//g, '-')}.xlsx`);
    });

    // La sesión de Firebase se recuerda en este navegador hasta cerrar sesión
    alCambiarSesion(user => {
        piso = pisoDe(user);
        if (user && piso) mostrarPanel();
        else { if (user) cerrarSesion(); mostrarLogin(); }
    });
})();
