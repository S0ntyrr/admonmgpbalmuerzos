// Conexión con Firebase (Firestore + Auth). La configuración web de Firebase es pública por diseño;
// la seguridad la dan las reglas de Firestore y el inicio de sesión de cada piso.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
    getFirestore, doc, collection, onSnapshot, setDoc, deleteDoc, getDocs, getDoc, writeBatch, updateDoc, deleteField, Timestamp, runTransaction, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
    getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
    EmailAuthProvider, reauthenticateWithCredential, updatePassword,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

const firebaseConfig = {
    apiKey: 'AIzaSyAG-PJ4Yt9VrQMNsNu9rO3u2Aj6VmtPM4E',
    authDomain: 'admonmgpbalmuerzos.firebaseapp.com',
    projectId: 'admonmgpbalmuerzos',
    storageBucket: 'admonmgpbalmuerzos.firebasestorage.app',
    messagingSenderId: '732206006686',
    appId: '1:732206006686:web:f9cd9fdc49cb761bb4968f',
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Cuenta de cada piso (la contraseña es el PIN del piso)
export const CORREOS = {
    'Piso 1': 'piso1@admonmgpbalmuerzos.app',
    'Piso 2': 'piso2@admonmgpbalmuerzos.app',
};

// ---------- Fecha y hora de Bogotá ----------
const TZ = 'America/Bogota';
const fmtFecha = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtHora = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const hoy = () => fmtFecha.format(new Date());
export const ahora = () => fmtHora.format(new Date());
const diaDe = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

// ---------- Menú por defecto (carta: sedes Gran Estación y Norte) ----------
const MENU_BASE = {
    sopasPorDia: {
        1: ['Ajiaco', 'Mazamorra', 'Patacón'],
        2: ['Ajiaco', 'Mazamorra', 'Mute', 'Arroz'],
        3: ['Ajiaco', 'Mazamorra', 'Mondongo', 'Cuchuco'],
        4: ['Ajiaco', 'Mazamorra', 'Arroz', 'Patacón'],
        5: ['Ajiaco', 'Mazamorra', 'Verduras', 'Menudencias'],
    },
    proteinas: ['PECHUGA', 'CARNE', 'LOMO', 'SOBREBARRIGA', 'MOJARRA'],
    conTermino: ['CARNE', 'LOMO'],          // proteínas en las que se elige el término
    terminos: ['1/2', '3/4', '4/4'],
    complementos: ['PATACON', 'PLATANO MADURO', 'YUCA', 'ARROZ', 'ENSALADA'],
    completo: ['PATACON', 'ARROZ', 'ENSALADA'], // lo que marca el botón "Completo"
    bebidas: ['LIMONADA NATURAL', 'LIMONADA SIN AZUCAR', 'LIMONADA CON AZUCAR', 'LIMONADA DE PANELA', 'GASEOSA'],
    horaCierre: '',
    cerradoFecha: '',
    // Almuerzo de cumpleaños (se pide desde el día del cumpleaños hasta 8 días después; lo aprueba administración)
    cumple: {
        proteinas: ['FILETE DE PECHUGA GRATINADA', 'CHULETON DE CERDO', 'COLITA DE CUADRIL', 'MOJARRA', 'MIXTA 3 CARNES', 'PICAÑA',
            'PECHUGA GRATINADA', 'ENTRECOT', 'MIXTA 2 CARNES RES Y POLLO', 'COSTILLAS DE CERDO', 'PARRILLADA'],
        conTermino: ['COLITA DE CUADRIL', 'MIXTA 3 CARNES', 'PICAÑA', 'ENTRECOT', 'MIXTA 2 CARNES RES Y POLLO', 'PARRILLADA'],
        complementos: ['PAPA FRANCESA', 'PATACON', 'PLATANO MADURO', 'ARROZ', 'ENSALADA', 'PAPA CRIOLLA', 'PAPA SALADA', 'PAPA CHORREADA', 'YUCA'],
        bebidas: ['LIMONADA DE PANELA', 'LIMONADA NATURAL'],
    },
};

export const VENTANA_CUMPLE = 8;    // días calendario después del cumpleaños en los que se puede pedir y tener el almuerzo
export const AVISO_CUMPLE = 7;      // desde 7 días antes se muestra el aviso "desde el ... podrás pedirlo"
export const DIAS_EXCEPCION = 14;   // con excepción de administración: cualquier día hábil de las próximas 2 semanas

let menuDoc = null;
let personas = [];
let pedidos = {};
let cumples = { fechas: {}, excepciones: {} };
let solicitudes = {};
let novena = { asignaciones: {}, conteo: {} };
const listo = { menu: false, personas: false, pedidos: false, cumples: false, solicitudes: false, novena: false };

// ---------- Novena: 7 grupos, uno por día; los grupos 1 y 2 de 5 personas y los demás de 4 ----------
export const NOVENA = [
    { grupo: 1, fecha: '2026-12-16', cupo: 5 },
    { grupo: 2, fecha: '2026-12-17', cupo: 5 },
    { grupo: 3, fecha: '2026-12-18', cupo: 4 },
    { grupo: 4, fecha: '2026-12-21', cupo: 4 },
    { grupo: 5, fecha: '2026-12-22', cupo: 4 },
    { grupo: 6, fecha: '2026-12-23', cupo: 4 },
    { grupo: 7, fecha: '2026-12-24', cupo: 4 },
];

function menuActual() {
    const m = JSON.parse(JSON.stringify(MENU_BASE));
    if (menuDoc) {
        Object.assign(m, menuDoc);
        m.sopasPorDia = Object.assign({}, MENU_BASE.sopasPorDia, menuDoc.sopasPorDia || {});
        // Menús guardados antes de existir "término": "CARNE 3/4", "CARNE BIEN ASADA"... pasan a "CARNE"
        if (!Array.isArray(menuDoc.conTermino)) {
            const base = [];
            for (const p of m.proteinas) {
                const t = String(p).match(/^(.*?)\s+(BIEN ASAD[AO]|\d\/\d)$/i);
                const n = (t ? t[1] : p).toUpperCase();
                if (!base.includes(n)) base.push(n);
            }
            m.proteinas = base;
            m.conTermino = MENU_BASE.conTermino.filter(p => base.includes(p));
        }
        if (!Array.isArray(menuDoc.completo)) m.completo = MENU_BASE.completo.filter(c => m.complementos.includes(c));
        m.cumple = Object.assign({}, MENU_BASE.cumple, menuDoc.cumple || {});
    }
    m.cumple.conTermino = (m.cumple.conTermino || []).filter(p => m.cumple.proteinas.includes(p));
    m.conTermino = (m.conTermino || []).filter(p => m.proteinas.includes(p));
    return m;
}

/** "CARNE 3/4" -> ["CARNE", "3/4"]; "PECHUGA" -> ["PECHUGA", ""] */
export function separarProteina(texto, m) {
    const t = String(texto || '');
    for (const p of (m.conTermino || [])) if (t.startsWith(p + ' ')) return [p, t.slice(p.length + 1)];
    return [t, ''];
}

// ---------- Fechas para el cumpleaños ----------
export const isoDe = date => date.toISOString().slice(0, 10);       // Date (UTC) -> 'YYYY-MM-DD'
export const fechaUTC = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const sumarDias = (iso, n) => { const d = fechaUTC(iso); d.setUTCDate(d.getUTCDate() + n); return isoDe(d); };
export const diasEntre = (a, b) => Math.round((fechaUTC(b) - fechaUTC(a)) / 86400000);
export const diaSemana = diaDe;

/** Próximo cumpleaños (YYYY-MM-DD) cuya ventana aún no termina. mmdd = 'MM-DD'. */
export function proximoCumple(mmdd, desde = hoy()) {
    if (!/^\d{2}-\d{2}$/.test(mmdd || '')) return '';
    const y = Number(desde.slice(0, 4));
    for (const a of [y - 1, y, y + 1]) {
        let f = `${a}-${mmdd}`;
        if (mmdd === '02-29' && isoDe(fechaUTC(f)).slice(5) !== '02-29') f = `${a}-02-28`;
        if (diasEntre(desde, sumarDias(f, VENTANA_CUMPLE)) >= 0) return f;
    }
    return '';
}

/** Días hábiles (lunes a viernes) en los que se puede tener el almuerzo de ese cumpleaños:
 *  desde el día del cumpleaños (o desde hoy, si ya pasó) hasta 8 días calendario después. */
export function fechasPosibles(cumple, conExcepcion, desde = hoy()) {
    const out = [];
    const ini = conExcepcion ? desde : (diasEntre(desde, cumple) > 0 ? cumple : desde);
    const fin = conExcepcion ? sumarDias(desde, DIAS_EXCEPCION) : sumarDias(cumple, VENTANA_CUMPLE);
    for (let f = ini; diasEntre(f, fin) >= 0; f = sumarDias(f, 1)) {
        const d = diaDe(f);
        if (d !== 0 && d !== 6) out.push(f);
    }
    return out;
}

export const idSolicitud = (fecha, persona) => fecha.slice(0, 4) + '__' + persona;

export function estado() {
    const f = hoy();
    const d = diaDe(f);
    const m = menuActual();
    const finDeSemana = d === 0 || d === 6;
    const cerradoManual = m.cerradoFecha === f;
    const abierto = !finDeSemana && !cerradoManual && !(m.horaCierre && ahora() >= m.horaCierre);
    // Los almuerzos de cumpleaños aprobados para hoy entran solos al listado del día
    const todos = Object.assign({}, pedidos);
    for (const s of Object.values(solicitudes)) {
        if (s.estado === 'aprobada' && s.fecha === f) {
            todos[s.persona] = { tipo: 'cumple', proteina: s.proteina, complementos: s.complementos || [], sopa: s.sopa || '', bebida: s.bebida || '' };
        }
    }
    return {
        fecha: f, dia: d, finDeSemana, hora: ahora(), sopasHoy: m.sopasPorDia[d] || [],
        menu: m, abierto, cerradoManual, personas, pedidos: todos, cumples, solicitudes, novena,
    };
}

/** Escucha los cambios en vivo y llama alRecibir(estado) cada vez que algo cambia. */
export function escuchar(alRecibir, alError) {
    const emitir = () => { if (Object.values(listo).every(Boolean)) alRecibir(estado()); };
    const err = e => { console.error(e); if (alError) alError(e); };

    onSnapshot(doc(db, 'config', 'menu'), s => { menuDoc = s.exists() ? s.data() : null; listo.menu = true; emitir(); }, err);
    onSnapshot(doc(db, 'config', 'personas'), s => { personas = s.exists() ? (s.data().lista || []) : []; listo.personas = true; emitir(); }, err);
    onSnapshot(doc(db, 'config', 'cumples'), s => {
        const c = s.exists() ? s.data() : {};
        cumples = { fechas: c.fechas || {}, excepciones: c.excepciones || {} };
        listo.cumples = true; emitir();
    }, e => { console.error(e); listo.cumples = true; emitir(); });
    onSnapshot(doc(db, 'novena', 'sorteo'), s => {
        const d = s.exists() ? s.data() : {};
        novena = { asignaciones: d.asignaciones || {}, conteo: d.conteo || {} };
        listo.novena = true; emitir();
    }, e => { console.error(e); listo.novena = true; emitir(); });
    onSnapshot(collection(db, 'solicitudes'), qs => {
        const o = {};
        qs.forEach(d => { o[d.id] = Object.assign({ id: d.id }, d.data()); });
        solicitudes = o;
        listo.solicitudes = true; emitir();
    }, e => { console.error(e); listo.solicitudes = true; emitir(); }); // si las reglas aún no lo permiten, el resto sigue funcionando

    let fechaSub = null;
    let cancelar = null;
    const suscribirDia = () => {
        const f = hoy();
        if (f === fechaSub) return;
        fechaSub = f;
        if (cancelar) cancelar();
        listo.pedidos = false;
        cancelar = onSnapshot(collection(db, 'dias', f, 'pedidos'), qs => {
            const p = {};
            qs.forEach(d => { p[d.id] = d.data(); });
            pedidos = p;
            listo.pedidos = true;
            emitir();
        }, err);
    };
    suscribirDia();
    // Revisa cada 30 s el cambio de día y la hora de cierre
    setInterval(() => { suscribirDia(); emitir(); }, 30000);
}

// ---------- Pedidos ----------
export const guardarPedido = (persona, pedido) => setDoc(doc(db, 'dias', hoy(), 'pedidos', persona), pedido);
export const cancelarPedido = persona => deleteDoc(doc(db, 'dias', hoy(), 'pedidos', persona));

// ---------- Cumpleaños ----------
/** La persona envía (o corrige) su solicitud. Queda pendiente hasta que administración la apruebe. */
export function solicitarCumple(s) {
    return setDoc(doc(db, 'solicitudes', idSolicitud(s.fecha, s.persona)), {
        persona: s.persona, fecha: s.fecha, fechaTs: Timestamp.fromDate(new Date(s.fecha + 'T05:00:00Z')),
        proteina: s.proteina, complementos: s.complementos, sopa: s.sopa, bebida: s.bebida,
        estado: 'pendiente', creada: new Date().toISOString(),
    });
}
export const cancelarSolicitud = id => deleteDoc(doc(db, 'solicitudes', id));

// ---------- Novena ----------
/** Sortea el grupo de la persona: cada cupo libre tiene la misma probabilidad. Devuelve el número de grupo. */
export async function sortearNovena(persona) {
    const ref = doc(db, 'novena', 'sorteo');
    return runTransaction(db, async tx => {
        const s = await tx.get(ref);
        const d = s.exists() ? s.data() : {};
        const asignaciones = Object.assign({}, d.asignaciones || {});
        const conteo = Object.assign({}, d.conteo || {});
        if (asignaciones[persona]) throw Object.assign(new Error('ya'), { code: 'novena/ya', grupo: asignaciones[persona] });
        const bolsa = [];
        for (const g of NOVENA) for (let i = conteo[g.grupo] || 0; i < g.cupo; i++) bolsa.push(g.grupo);
        if (!bolsa.length) throw Object.assign(new Error('lleno'), { code: 'novena/lleno' });
        const azar = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
        const grupo = bolsa[Math.floor(azar * bolsa.length)];
        asignaciones[persona] = grupo;
        conteo[grupo] = (conteo[grupo] || 0) + 1;
        tx.set(ref, { asignaciones, conteo, ultimo: persona }); // 'ultimo' dice a las reglas quién entró
        return grupo;
    });
}
export async function quitarDeNovena(persona) {
    const ref = doc(db, 'novena', 'sorteo');
    await runTransaction(db, async tx => {
        const s = await tx.get(ref);
        if (!s.exists()) return;
        const d = s.data();
        const asignaciones = Object.assign({}, d.asignaciones || {});
        const conteo = Object.assign({}, d.conteo || {});
        const g = asignaciones[persona];
        if (!g) return;
        delete asignaciones[persona];
        conteo[g] = Math.max(0, (conteo[g] || 1) - 1);
        tx.set(ref, { asignaciones, conteo, ultimo: '' });
    });
}
export const reiniciarNovena = () => deleteDoc(doc(db, 'novena', 'sorteo'));

// ---------- Administración ----------
export const alCambiarSesion = cb => onAuthStateChanged(auth, cb);
export function pisoDe(user) {
    if (!user) return '';
    return Object.keys(CORREOS).find(p => CORREOS[p] === user.email) || '';
}
export const entrar = (piso, pin) => signInWithEmailAndPassword(auth, CORREOS[piso], pin);
export const salir = () => signOut(auth);
/** Cambia el PIN del piso con sesión abierta (Firebase pide mínimo 6 caracteres). */
export async function cambiarPin(actual, nuevo) {
    const u = auth.currentUser;
    if (!u) throw Object.assign(new Error('Sin sesión'), { code: 'auth/no-user' });
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, actual));
    await updatePassword(u, nuevo);
}

export const guardarCumples = fechas => setDoc(doc(db, 'config', 'cumples'), { fechas, excepciones: cumples.excepciones });
export const fijarExcepcion = (persona, si) => setDoc(doc(db, 'config', 'cumples'), { excepciones: { [persona]: si ? true : deleteField() } }, { merge: true });
export async function resolverSolicitud(sol, aprobar, piso, motivo) {
    await updateDoc(doc(db, 'solicitudes', sol.id), {
        estado: aprobar ? 'aprobada' : 'rechazada', motivo: aprobar ? '' : (motivo || ''),
        resueltaPor: piso, resuelta: new Date().toISOString(),
    });
    if (cumples.excepciones[sol.persona]) await fijarExcepcion(sol.persona, false);
}
export const borrarSolicitud = id => deleteDoc(doc(db, 'solicitudes', id));

export const guardarMenu = datos => setDoc(doc(db, 'config', 'menu'), datos, { merge: true });
export const abrirPedidos = abierto => setDoc(doc(db, 'config', 'menu'), { cerradoFecha: abierto ? '' : hoy() }, { merge: true });
export const guardarPersonas = lista => setDoc(doc(db, 'config', 'personas'), { lista });
export const quitarPedido = persona => deleteDoc(doc(db, 'dias', hoy(), 'pedidos', persona));
export async function borrarPedidosDeHoy() {
    const qs = await getDocs(collection(db, 'dias', hoy(), 'pedidos'));
    const b = writeBatch(db);
    qs.forEach(d => b.delete(d.ref));
    await b.commit();
}


// ---------- Protección de datos (Ley 1581 de 2012) ----------
// Cada persona acepta una vez el tratamiento de sus datos antes de usar la herramienta.
// Si cambia el texto del aviso, se sube la versión y todos vuelven a aceptar.
export const VERSION_DATOS = 'v1-2026-12';
export const CORREO_DATOS = 'contabilidad@mgpb.com.co';
export async function consentimientoDe(persona) {
    const s = await getDoc(doc(db, 'consentimientos', persona));
    return s.exists() && s.data().version === VERSION_DATOS ? s.data() : null;
}
export const aceptarConsentimiento = persona =>
    setDoc(doc(db, 'consentimientos', persona), { version: VERSION_DATOS, fecha: serverTimestamp() });
/** Solo administración: lista de aceptaciones { persona: { version, fecha } }. */
export function escucharConsentimientos(cb) {
    return onSnapshot(collection(db, 'consentimientos'), qs => {
        const o = {};
        qs.forEach(d => { o[d.id] = d.data(); });
        cb(o);
    }, err => { console.error(err); cb(null); });
}
/** Solo administración: retiro de una persona. Borra su nombre, cumpleaños, aceptación, solicitudes y pedidos del último año. */
export async function retirarPersona(persona) {
    await setDoc(doc(db, 'config', 'personas'), { lista: personas.filter(p => p !== persona) });
    await setDoc(doc(db, 'config', 'cumples'), { fechas: { [persona]: deleteField() }, excepciones: { [persona]: deleteField() } }, { merge: true });
    const b = writeBatch(db);
    b.delete(doc(db, 'consentimientos', persona));
    Object.values(solicitudes).filter(s => s.persona === persona).forEach(s => b.delete(doc(db, 'solicitudes', s.id)));
    for (let i = 0; i < 370; i++) b.delete(doc(db, 'dias', sumarDias(hoy(), -i), 'pedidos', persona));
    await b.commit();
    await quitarDeNovena(persona);
}
