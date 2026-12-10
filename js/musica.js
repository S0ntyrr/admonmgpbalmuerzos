// "Noche de paz" (Franz Gruber, 1818, dominio público) tocada con Web Audio, sin archivos de audio.
(function (root) {
    // Melodía en Do mayor, compás 6/8: [nota, duración en corcheas]
    const MELODIA = [
        ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
        ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
        ['D5', 4], ['D5', 2], ['B4', 6],
        ['C5', 4], ['C5', 2], ['G4', 6],
        ['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2],
        ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
        ['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2],
        ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
        ['D5', 4], ['D5', 2], ['F5', 3], ['D5', 1], ['B4', 2],
        ['C5', 6], ['E5', 6],
        ['C5', 3], ['G4', 1], ['E4', 2], ['G4', 3], ['F4', 1], ['D4', 2],
        ['C4', 12], [null, 6],
    ];
    // Acorde de acompañamiento por compás (6 corcheas cada uno)
    const ACORDES = ['C', 'C', 'C', 'C', 'G', 'G', 'C', 'C', 'F', 'F', 'C', 'C', 'F', 'F', 'C', 'C', 'G', 'G', 'C', 'C', 'C', 'G', 'C', 'C', 'C'];
    const NOTAS_ACORDE = { C: ['C3', 'G3', 'E4'], G: ['G2', 'D3', 'B3'], F: ['F2', 'C3', 'A3'] };
    const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const freq = n => { const o = Number(n.slice(-1)); const s = SEMI[n[0]] + (o + 1) * 12; return 440 * Math.pow(2, (s - 69) / 12); };
    const CORCHEA = 0.3; // segundos

    let ctx = null, master = null, timer = null, sonando = false;
    let silencio = (() => { try { return localStorage.getItem('novena_musica') === 'off'; } catch { return false; } })();

    function campana(f, t, dur, vol) {
        const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
        o1.type = 'sine'; o1.frequency.value = f;
        o2.type = 'sine'; o2.frequency.value = f * 2.01; // armónico que da brillo de campanita
        const g2 = ctx.createGain(); g2.gain.value = 0.25;
        o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(master);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.4, dur * 1.1));
        o1.start(t); o2.start(t); o1.stop(t + dur * 1.2 + 0.1); o2.stop(t + dur * 1.2 + 0.1);
    }

    function programarVuelta(inicio) {
        let t = inicio;
        for (const [n, d] of MELODIA) { if (n) campana(freq(n), t, d * CORCHEA, 0.22); t += d * CORCHEA; }
        ACORDES.forEach((a, i) => NOTAS_ACORDE[a].forEach(n => campana(freq(n), inicio + i * 6 * CORCHEA, 6 * CORCHEA, 0.05)));
        return t - inicio;
    }

    function iniciar() {
        if (sonando || silencio) return;
        try {
            ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
            if (ctx.state === 'suspended') ctx.resume();
            master = master || (() => { const g = ctx.createGain(); g.gain.value = 0.8; g.connect(ctx.destination); return g; })();
        } catch { return; }
        sonando = true;
        let siguiente = ctx.currentTime + 0.1;
        const bucle = () => {
            if (!sonando) return;
            const dur = programarVuelta(siguiente);
            siguiente += dur + 1.2;
            timer = setTimeout(bucle, (siguiente - ctx.currentTime - 1) * 1000);
        };
        bucle();
        avisar();
    }

    function detener() {
        sonando = false;
        clearTimeout(timer);
        if (master) { master.disconnect(); master = null; }
        avisar();
    }

    function alternar() {
        silencio = !silencio;
        try { localStorage.setItem('novena_musica', silencio ? 'off' : 'on'); } catch {}
        if (silencio) detener(); else iniciar();
    }

    const oyentes = [];
    const avisar = () => oyentes.forEach(f => f({ sonando, silencio }));

    // Efectos de la ruleta
    function tic() {
        if (!ctx || silencio) return;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = 1400;
        g.gain.setValueAtTime(0.08, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
        o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.06);
    }
    function fanfarria() {
        if (!ctx || silencio) return;
        const t = ctx.currentTime + 0.05;
        [['C5', 0], ['E5', 0.12], ['G5', 0.24], ['C6', 0.36]].forEach(([n, d]) => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'triangle'; o.frequency.value = freq(n);
            g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.2, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.6);
            o.connect(g); g.connect(ctx.destination); o.start(t + d); o.stop(t + d + 0.7);
        });
    }

    root.Musica = { estado: () => ({ sonando, silencio }), iniciar, detener, alternar, tic, fanfarria, alCambiar: f => { oyentes.push(f); f({ sonando, silencio }); }, get silencio() { return silencio; } };
})(window);
