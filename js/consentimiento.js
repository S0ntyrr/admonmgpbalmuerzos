// Autorización de tratamiento de datos (Ley 1581 de 2012).
// Antes de pedir almuerzo, solicitar el de cumpleaños o girar la ruleta, la persona debe aceptar el aviso.
// La aceptación se guarda en Firebase (consentimientos/<persona>: versión + fecha del servidor) y
// las reglas de Firestore rechazan cualquier pedido de quien no haya aceptado.
import { consentimientoDe, aceptarConsentimiento, VERSION_DATOS, CORREO_DATOS } from './datos.js?v=11';

const clave = p => `datos_ok:${VERSION_DATOS}:${p}`;
const enCache = p => { try { return localStorage.getItem(clave(p)) === '1'; } catch { return false; } };
const guardarCache = p => { try { localStorage.setItem(clave(p), '1'); } catch {} };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let abierto = null; // promesa del aviso en pantalla, para no abrir dos

function mostrarAviso(persona) {
    if (abierto) return abierto;
    abierto = new Promise(resolve => {
        const caja = document.createElement('div');
        caja.className = 'datos-modal';
        caja.setAttribute('role', 'dialog');
        caja.setAttribute('aria-modal', 'true');
        caja.setAttribute('aria-labelledby', 'datos-titulo');
        caja.innerHTML = `
            <div class="datos-caja">
                <p class="eyebrow">Antes de continuar</p>
                <h2 id="datos-titulo">Tratamiento de datos personales</h2>
                <p class="datos-quien">${esc(persona)}</p>
                <div class="datos-texto">
                    <p>Esta herramienta es de uso interno de <strong>Mi Tierrita S.A.S.</strong> (Mi Gran Parrilla Boyacense). Para usarla se guardan tu nombre, tu área, el día y mes de tu cumpleaños, tus pedidos de almuerzo y tu participación en actividades internas. Se usan solo para gestionar los almuerzos, los beneficios de cumpleaños y las actividades de bienestar. Los datos se guardan en servicios en la nube que pueden estar fuera de Colombia.</p>
                    <p>Puedes conocer, actualizar o pedir que se borren tus datos, y revocar esta autorización, escribiendo a <a href="mailto:${CORREO_DATOS}">${CORREO_DATOS}</a>. Cuando te retires de la empresa, tus datos en esta herramienta se borrarán. Los cambios administrativos quedan registrados.</p>
                    <p><a href="politica-datos.html" target="_blank" rel="noopener">Leer la política completa de tratamiento de datos</a></p>
                </div>
                <label class="datos-check"><input type="checkbox" id="datos-acepto"> Autorizo el tratamiento de mis datos personales para estos fines.</label>
                <p class="datos-error" id="datos-error" hidden></p>
                <div class="actions-row datos-botones">
                    <button type="button" class="btn btn-secondary" id="datos-no">No acepto</button>
                    <button type="button" class="btn btn-primary" id="datos-si" disabled>Aceptar y continuar</button>
                </div>
            </div>`;
        document.body.appendChild(caja);
        const chk = caja.querySelector('#datos-acepto');
        const si = caja.querySelector('#datos-si');
        const err = caja.querySelector('#datos-error');
        chk.addEventListener('change', () => { si.disabled = !chk.checked; });
        const cerrar = ok => { caja.remove(); abierto = null; resolve(ok); };
        caja.querySelector('#datos-no').addEventListener('click', () => cerrar(false));
        si.addEventListener('click', async () => {
            si.disabled = true; si.textContent = 'Guardando…'; err.hidden = true;
            try {
                await aceptarConsentimiento(persona);
                guardarCache(persona);
                cerrar(true);
            } catch (e) {
                console.error(e);
                err.textContent = 'No se pudo guardar tu aceptación. Revisa la conexión e inténtalo de nuevo.';
                err.hidden = false;
                si.disabled = false; si.textContent = 'Aceptar y continuar';
            }
        });
        chk.focus();
    });
    return abierto;
}

/** true si la persona ya aceptó (o acepta ahora); false si no acepta o no hay nombre. */
export async function asegurarConsentimiento(persona) {
    if (!persona) return false;
    try {
        // Siempre se confirma con el servidor: si administración retiró a la persona, debe volver a aceptar
        if (await consentimientoDe(persona)) { guardarCache(persona); return true; }
    } catch (e) {
        console.error(e);
        if (enCache(persona)) return true; // sin conexión: vale la aceptación ya hecha en este equipo
    }
    const ok = await mostrarAviso(persona);
    if (!ok && window.Toast) window.Toast.show('Sin la autorización de datos no puedes usar la herramienta.', 'danger', 'Si tienes dudas, escribe a ' + CORREO_DATOS + '.');
    return ok;
}
