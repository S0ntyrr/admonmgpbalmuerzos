// Lógica compartida: la usan el navegador (pedido.js, admin.js) y el servidor (exportar a Excel).
(function (root) {
    const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const ORDEN_SEMANA = [1, 2, 3, 4, 5]; // lunes a viernes (sábado y domingo no hay pedidos)
    const esFinDeSemana = d => d === 0 || d === 6;
    const TITULO = 'PEDIDO DE ALMUERZO ADMINISTRATIVO';
    const ENCABEZADOS = ['PERSONAL', 'PROTEINA', 'COMPLEMENTO', 'SOPA', 'BEBIDA'];

    const minus = s => String(s || '').toLocaleLowerCase('es');
    // Texto del listado en MAYÚSCULAS y sin tildes (como el formato del Excel)
    // (la Ñ se conserva: PICAÑA)
    const MAY = s => String(s || '').split(/[ñÑ]/).map(p => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '')).join('Ñ')
        .toUpperCase().replace(/\s+/g, ' ').trim();
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function fechaCorta(iso) {
        const [y, m, d] = iso.split('-');
        return `${d}/${m}/${y}`;
    }

    // Pedidos en el mismo orden del listado de personas
    function ordenados(pedidos, personas) {
        const out = [];
        const vistos = new Set();
        personas.forEach(p => { if (pedidos[p]) { out.push([p, pedidos[p]]); vistos.add(p); } });
        Object.keys(pedidos).forEach(p => { if (!vistos.has(p)) out.push([p, pedidos[p]]); });
        return out;
    }

    // Texto de cada columna, igual al Excel.
    // Taza: una sola celda que ocupa PROTEINA + COMPLEMENTO + SOPA.
    function celdas(d) {
        if (d.tipo === 'taza') {
            const acomp = d.acomp === undefined ? 'complementos' : d.acomp;
            return { taza: `TAZA DE ${MAY(d.sopa)}` + (acomp ? ` + ${MAY(acomp)}` : ''), bebida: MAY(d.bebida) };
        }
        return {
            cumple: d.tipo === 'cumple',
            proteina: MAY(d.proteina),
            complemento: (d.complementos || []).map(MAY).join(' + '),
            sopa: d.sopa ? `PIPA DE ${MAY(d.sopa)}` : '',
            bebida: MAY(d.bebida),
        };
    }

    function resumen(d) {
        const c = celdas(d);
        return (c.cumple ? '🎂 CUMPLEAÑOS · ' : '') + [c.taza || c.proteina, c.complemento, c.sopa, c.bebida].filter(Boolean).join(' · ');
    }

    // Conexión en vivo con el servidor (solo navegador)
    function conectar(alRecibir) {
        const es = new EventSource('/api/eventos');
        es.onmessage = ev => alRecibir(JSON.parse(ev.data));
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) fetch('/api/estado').then(r => r.json()).then(alRecibir).catch(() => {});
        });
        return es;
    }

    const api = { DIAS, ORDEN_SEMANA, esFinDeSemana, TITULO, ENCABEZADOS, minus, esc, fechaCorta, ordenados, celdas, resumen, conectar };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.Listado = api;
})(typeof window !== 'undefined' ? window : globalThis);
