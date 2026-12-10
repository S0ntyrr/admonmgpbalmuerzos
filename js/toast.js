// Avisos flotantes ("toasts"): confirman que algo se guardó, o dicen qué falló.
// Uso: Toast.show('Mensaje', 'success' | 'danger' | 'info', 'Detalle opcional')
(function (root) {
    let caja = null;
    const ICONOS = { success: '✓', danger: '!', info: 'i', warning: '!' };
    const TITULOS = { success: 'Listo', danger: 'No se pudo', info: 'Aviso', warning: 'Atención' };

    function contenedor() {
        if (caja && document.body.contains(caja)) return caja;
        caja = document.createElement('div');
        caja.className = 'toast-stack';
        caja.setAttribute('aria-live', 'polite');
        caja.setAttribute('aria-atomic', 'false');
        document.body.appendChild(caja);
        return caja;
    }

    function cerrar(t) {
        if (!t || t._cerrando) return;
        t._cerrando = true;
        t.classList.remove('toast-in');
        t.classList.add('toast-out');
        setTimeout(() => t.remove(), 250);
    }

    function show(mensaje, tipo = 'info', detalle = '') {
        const c = contenedor();
        // Evita repetir el mismo aviso si se pulsa varias veces
        for (const prev of c.children) if (prev.dataset.msg === mensaje && !prev._cerrando) cerrar(prev);
        const t = document.createElement('div');
        t.className = `toast toast-${tipo}`;
        t.setAttribute('role', tipo === 'danger' ? 'alert' : 'status');
        t.dataset.msg = mensaje;
        const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
        t.innerHTML = `<span class="toast-icono" aria-hidden="true">${ICONOS[tipo] || 'i'}</span>
            <div class="toast-texto"><strong>${esc(TITULOS[tipo] || 'Aviso')}</strong><span>${esc(mensaje)}</span>${detalle ? `<small>${esc(detalle)}</small>` : ''}</div>
            <button type="button" class="toast-cerrar" aria-label="Cerrar">✕</button>
            <span class="toast-barra"></span>`;
        const dur = Math.max(tipo === 'danger' ? 6000 : 4000, (mensaje.length + detalle.length) * 55);
        t.style.setProperty('--dur', dur + 'ms');
        t.querySelector('.toast-cerrar').addEventListener('click', () => cerrar(t));
        c.appendChild(t);
        while (c.children.length > 4) cerrar(c.firstElementChild);
        requestAnimationFrame(() => t.classList.add('toast-in'));
        let timer = setTimeout(() => cerrar(t), dur);
        t.addEventListener('mouseenter', () => { clearTimeout(timer); t.classList.add('toast-pausa'); });
        t.addEventListener('mouseleave', () => { t.classList.remove('toast-pausa'); timer = setTimeout(() => cerrar(t), 1500); });
        return t;
    }

    root.Toast = { show };
})(window);
