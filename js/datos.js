// Conexión con Firebase (Firestore + Auth). La configuración web de Firebase es pública por diseño;
// la seguridad la dan las reglas de Firestore y el inicio de sesión de cada piso.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
    getFirestore, doc, collection, onSnapshot, setDoc, deleteDoc, getDocs, writeBatch,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
    getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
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
    proteinas: ['Pechuga', 'Sobrebarriga', 'Carne Bien asada', 'Carne 3/4', 'Lomo'],
    complementos: ['Arroz', 'Platano maduro', 'Ensalada'],
    bebidas: ['Limonada natural', 'Limonada sin azúcar', 'Limonada de panela'],
    horaCierre: '',
    cerradoFecha: '',
};

let menuDoc = null;
let personas = [];
let pedidos = {};
const listo = { menu: false, personas: false, pedidos: false };

function menuActual() {
    const m = JSON.parse(JSON.stringify(MENU_BASE));
    if (menuDoc) {
        Object.assign(m, menuDoc);
        m.sopasPorDia = Object.assign({}, MENU_BASE.sopasPorDia, menuDoc.sopasPorDia || {});
    }
    return m;
}

export function estado() {
    const f = hoy();
    const d = diaDe(f);
    const m = menuActual();
    const finDeSemana = d === 0 || d === 6;
    const cerradoManual = m.cerradoFecha === f;
    const abierto = !finDeSemana && !cerradoManual && !(m.horaCierre && ahora() >= m.horaCierre);
    return {
        fecha: f, dia: d, finDeSemana, hora: ahora(), sopasHoy: m.sopasPorDia[d] || [],
        menu: m, abierto, cerradoManual, personas, pedidos,
    };
}

/** Escucha los cambios en vivo y llama alRecibir(estado) cada vez que algo cambia. */
export function escuchar(alRecibir, alError) {
    const emitir = () => { if (listo.menu && listo.personas && listo.pedidos) alRecibir(estado()); };
    const err = e => { console.error(e); if (alError) alError(e); };

    onSnapshot(doc(db, 'config', 'menu'), s => { menuDoc = s.exists() ? s.data() : null; listo.menu = true; emitir(); }, err);
    onSnapshot(doc(db, 'config', 'personas'), s => { personas = s.exists() ? (s.data().lista || []) : []; listo.personas = true; emitir(); }, err);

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

// ---------- Administración ----------
export const alCambiarSesion = cb => onAuthStateChanged(auth, cb);
export function pisoDe(user) {
    if (!user) return '';
    return Object.keys(CORREOS).find(p => CORREOS[p] === user.email) || '';
}
export const entrar = (piso, pin) => signInWithEmailAndPassword(auth, CORREOS[piso], pin);
export const salir = () => signOut(auth);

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
