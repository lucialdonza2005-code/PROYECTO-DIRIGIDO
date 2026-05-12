/** CONTROLADOR DE INTERSECCIÓN  */

const TIEMPOS = { verde: 10000, ambar: 5000, rojo: 2000, peatones: 10000 };

// LÍMITES AMPLIADOS PARA QUE LOS COCHES NAZCAN/MUERAN FUERA DE LA PANTALLA
const MIN_BOUND = -259;
const MAX_BOUND = 1359;

const X1 = 404.5, X2 = 501.5, X3 = 598.5, X4 = 695.5;
const Y1 = 404.5, Y2 = 501.5, Y3 = 598.5, Y4 = 695.5;

const DIST_SEGURIDAD = 20;

function curvaBezier(p0, p1, p2, pasos = 15) {
    let pts = [];
    for (let i = 0; i <= pasos; i++) {
        let t = i / pasos; let u = 1 - t;
        pts.push({
            x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
            y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
        });
    }
    return pts;
}

const RUTAS = {
    'N1-S': { sem: 'S_N1_R', pts: [{x:X1, y:MIN_BOUND}, {x:X1, y:317}, {x:X1, y:MAX_BOUND}] },
    'N1-O': { sem: 'S_N1_D', pts: [{x:X1, y:MIN_BOUND}, {x:X1, y:317}, ...curvaBezier({x:X1, y:317}, {x:X1, y:Y1}, {x:317, y:Y1}), {x:MIN_BOUND, y:Y1}] },
    'N2-E': { sem: 'S_N2_I', pts: [{x:X2, y:MIN_BOUND}, {x:X2, y:317}, ...curvaBezier({x:X2, y:317}, {x:X2+78, y:Y3-78}, {x:783, y:Y3}), {x:MAX_BOUND, y:Y3}] },
    'S1-N': { sem: 'S_S1_R', pts: [{x:X4, y:MAX_BOUND}, {x:X4, y:783}, {x:X4, y:MIN_BOUND}] },
    'S1-E': { sem: 'S_S1_D', pts: [{x:X4, y:MAX_BOUND}, {x:X4, y:783}, ...curvaBezier({x:X4, y:783}, {x:X4, y:Y4}, {x:783, y:Y4}), {x:MAX_BOUND, y:Y4}] },
    'S2-O': { sem: 'S_S2_I', pts: [{x:X3, y:MAX_BOUND}, {x:X3, y:783}, ...curvaBezier({x:X3, y:783}, {x:X3-78, y:Y2+78}, {x:317, y:Y2}), {x:MIN_BOUND, y:Y2}] },
    'E1-O': { sem: 'S_E1_R', pts: [{x:MAX_BOUND, y:Y1}, {x:783, y:Y1}, {x:MIN_BOUND, y:Y1}] },
    'E1-N': { sem: 'S_E1_D', pts: [{x:MAX_BOUND, y:Y1}, {x:783, y:Y1}, ...curvaBezier({x:783, y:Y1}, {x:X4, y:Y1}, {x:X4, y:317}), {x:X4, y:MIN_BOUND}] },
    'E2-S': { sem: 'S_E2_I', pts: [{x:MAX_BOUND, y:Y2}, {x:783, y:Y2}, ...curvaBezier({x:783, y:Y2}, {x:X2+78, y:Y2+78}, {x:X2, y:783}), {x:X2, y:MAX_BOUND}] },
    'O1-E': { sem: 'S_O1_R', pts: [{x:MIN_BOUND, y:Y4}, {x:317, y:Y4}, {x:MAX_BOUND, y:Y4}] },
    'O1-S': { sem: 'S_O1_D', pts: [{x:MIN_BOUND, y:Y4}, {x:317, y:Y4}, ...curvaBezier({x:317, y:Y4}, {x:X1, y:Y4}, {x:X1, y:783}), {x:X1, y:MAX_BOUND}] },
    'O2-N': { sem: 'S_O2_I', pts: [{x:MIN_BOUND, y:Y3}, {x:317, y:Y3}, ...curvaBezier({x:317, y:Y3}, {x:X3-78, y:Y3-78}, {x:X3, y:317}), {x:X3, y:MIN_BOUND}] }
};

const IDS_SEMAFOROS = ['S_N1_R', 'S_N1_D', 'S_N2_I', 'S_S1_R', 'S_S1_D', 'S_S2_I', 'S_E1_R', 'S_E1_D', 'S_E2_I', 'S_O1_R', 'S_O1_D', 'S_O2_I'];

const FASES = [
    { nombre: "Fase 1: E-O recto + giro dcha", verdes: ['S_O1_R', 'S_O1_D', 'S_E1_R', 'S_E1_D'] },
    { nombre: "Fase 2: Giros izq E-O",         verdes: ['S_O2_I', 'S_E2_I', 'S_N1_D', 'S_S1_D'] },
    { nombre: "Fase 3: N-S recto + giro dcha", verdes: ['S_N1_R', 'S_N1_D', 'S_S1_R', 'S_S1_D'] },
    { nombre: "Fase 4: Giros izq N-S",         verdes: ['S_S2_I', 'S_N2_I', 'S_O1_D', 'S_E1_D'] }
];

let indiceFase = 0, estadoSemaforos = {}, peatonesActivo = false, timeoutSecuencia;
let vehiculos = [], listaPeatones = [], uid = 0, ultimoTiempo = performance.now();

let semaforosBloqueados = new Set();
let trenActivo = false, trenPendiente = false, timeoutTren = null, trenDOM = null;
let barrerasBajadas = false;
const TREN_VELOCIDAD = 200, VIA_TOP = 65, VIA_BOT = 117;

function hayPeatonesCruzando() { return listaPeatones.some(p => p.estado === 'cruzando'); }

for (let i = 0; i < IDS_SEMAFOROS.length; i++) {
    let id = IDS_SEMAFOROS[i];
    estadoSemaforos[id] = 'rojo';
}

function refrescarVisualSemaforo(id) {
    if (id.startsWith('sp-')) {
        const rojo = document.getElementById(`${id}-R`);
        const verde = document.getElementById(`${id}-V`);
        if (!rojo || !verde) return;
        if (semaforosBloqueados.has(id)) {
            rojo.className = 'luz-peaton p-roja-activa'; verde.className = 'luz-peaton';
        } else {
            if (peatonesActivo) { rojo.className = 'luz-peaton'; verde.className = 'luz-peaton p-verde-activa'; } 
            else { rojo.className = 'luz-peaton p-roja-activa'; verde.className = 'luz-peaton'; }
        }
    } else {
        const contenedor = document.getElementById(id);
        if (!contenedor) return;
        const luces = contenedor.querySelectorAll('.luz');
        luces.forEach(l => l.className = 'luz');
        if (semaforosBloqueados.has(id)) { luces[0].classList.add('roja-activa'); } 
        else {
            const estado = estadoSemaforos[id] || 'rojo';
            if (estado === 'verde') luces[2].classList.add('verde-activa');
            else if (estado === 'ambar') luces[1].classList.add('ambar-activa');
            else luces[0].classList.add('roja-activa');
        }
    }
}

function actualizarSemaforosPeatones() { ['sp-N', 'sp-S', 'sp-O', 'sp-E'].forEach(id => refrescarVisualSemaforo(id)); }
function ponerTodoRojo() { IDS_SEMAFOROS.forEach(id => { estadoSemaforos[id] = 'rojo'; refrescarVisualSemaforo(id); }); }
function actualizarFase(listaIds, estado) { listaIds.forEach(id => { estadoSemaforos[id] = estado; refrescarVisualSemaforo(id); }); }

function solicitarPasoPeatones() {
    if (peatonesActivo) return;
    clearTimeout(timeoutSecuencia);
    actualizarFase(FASES[indiceFase].verdes, 'ambar');
    setTimeout(() => {
        ponerTodoRojo();
        peatonesActivo = true;
        actualizarSemaforosPeatones();
        setTimeout(() => {
            peatonesActivo = false;
            actualizarSemaforosPeatones();
            function esperarCruce() {
                if (hayPeatonesCruzando()) setTimeout(esperarCruce, 200);
                else { indiceFase = (indiceFase + 1) % FASES.length; iniciarSecuencia(); }
            }
            esperarCruce();
        }, TIEMPOS.peatones);
    }, TIEMPOS.ambar);
}

function iniciarSecuencia() {
    if (peatonesActivo || trenActivo) return;
    const fase = FASES[indiceFase];
    ponerTodoRojo();
    actualizarFase(fase.verdes, 'verde');
    timeoutSecuencia = setTimeout(() => {
        actualizarFase(fase.verdes, 'ambar');
        timeoutSecuencia = setTimeout(() => {
            ponerTodoRojo();
            timeoutSecuencia = setTimeout(() => {
                indiceFase = (indiceFase + 1) % FASES.length;
                iniciarSecuencia();
            }, TIEMPOS.rojo);
        }, TIEMPOS.ambar);
    }, TIEMPOS.verde);
}

function actualizarSemaforosFerroviarios(modo) {
    ['luz-tren-1', 'luz-tren-2'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.className = 'luz-tren';
        if (modo === 'aviso') el.classList.add('ambar-ferro');
        else if (modo === 'paso') el.classList.add('roja-ferro');
    });
}

function bajarBarreras() {
    barrerasBajadas = true;
    const BARRERA_SAL_Y = 45;   // barrera salida norte en escena (-194+239)
    const BARRERA_ENT_Y = 136;  // barrera entrada norte en escena (-194+330)
    vehiculos.forEach(v => {
        // Coches que salen al norte (ya cruzaron la intersección, y decrece)
        if (v.seg > 0 && v.destino === 'N') {
            // Comprometido si ya pasó la barrera de entrada (y < BARRERA_ENT_Y)
            // En ese caso sigue recto hasta salir; si aún no llegó, para antes de ella
            v.comprometidoVia = (v.y < BARRERA_ENT_Y + v.mit);
        }
        // Coches que entran por el norte (seg=0, y crece)
        if (v.origen === 'N') {
            v.comprometidoEntrada = (v.y > BARRERA_ENT_Y);
        }
    });
    ['brazo-N-ent', 'brazo-N-sal'].forEach(id => { const el = document.getElementById(id); if (el) el.style.width = "140px"; });
}
function subirBarreras() { barrerasBajadas = false; ['brazo-N-ent', 'brazo-N-sal'].forEach(id => { const el = document.getElementById(id); if (el) el.style.width = "0px"; }); }

function crearTrenDOM() {
    if (trenDOM) trenDOM.remove();
    const svgNS = 'http://www.w3.org/2000/svg';

    // Dimensiones: 5 vagones + locomotora, separados por enganches
    // Locomotora: 90px, vagones: 85px cada uno, enganches: 6px
    // Total = 90 + 5*85 + 6*6 = 90 + 425 + 36 = 551px
    const LOCO_W = 90, VAG_W = 85, GAP = 6, H = 46;
    const NUM_VAG = 5;
    const W = LOCO_W + NUM_VAG * (VAG_W + GAP) + GAP;

    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.classList.add('tren');

    // ── Definiciones (gradientes, filtros) ──
    const defs = document.createElementNS(svgNS, 'defs');

    // Cuerpo locomotora (rojo oscuro con brillo)
    const gLoco = document.createElementNS(svgNS, 'linearGradient');
    gLoco.setAttribute('id', 'gLoco'); gLoco.setAttribute('x1','0'); gLoco.setAttribute('y1','0'); gLoco.setAttribute('x2','0'); gLoco.setAttribute('y2','1');
    [['0%','#c0392b'],['40%','#e74c3c'],['60%','#c0392b'],['100%','#922b21']].forEach(([offset,c])=>{
        const s=document.createElementNS(svgNS,'stop'); s.setAttribute('offset',offset); s.setAttribute('stop-color',c); gLoco.appendChild(s);
    });
    defs.appendChild(gLoco);

    // Cuerpo vagón (azul oscuro con brillo)
    const gVag = document.createElementNS(svgNS, 'linearGradient');
    gVag.setAttribute('id', 'gVag'); gVag.setAttribute('x1','0'); gVag.setAttribute('y1','0'); gVag.setAttribute('x2','0'); gVag.setAttribute('y2','1');
    [['0%','#1a237e'],['35%','#283593'],['65%','#1a237e'],['100%','#0d1642']].forEach(([offset,c])=>{
        const s=document.createElementNS(svgNS,'stop'); s.setAttribute('offset',offset); s.setAttribute('stop-color',c); gVag.appendChild(s);
    });
    defs.appendChild(gVag);

    // Gradiente techo (franja clara en el centro)
    const gTecho = document.createElementNS(svgNS, 'linearGradient');
    gTecho.setAttribute('id', 'gTecho'); gTecho.setAttribute('x1','0'); gTecho.setAttribute('y1','0'); gTecho.setAttribute('x2','0'); gTecho.setAttribute('y2','1');
    [['0%','rgba(255,255,255,0.18)'],['50%','rgba(255,255,255,0.04)'],['100%','rgba(0,0,0,0.1)']].forEach(([offset,c])=>{
        const s=document.createElementNS(svgNS,'stop'); s.setAttribute('offset',offset); s.setAttribute('stop-color',c); gTecho.appendChild(s);
    });
    defs.appendChild(gTecho);

    // Sombra suave
    const flt = document.createElementNS(svgNS, 'filter');
    flt.setAttribute('id','sombra'); flt.setAttribute('x','-5%'); flt.setAttribute('y','-10%'); flt.setAttribute('width','115%'); flt.setAttribute('height','130%');
    const fe1 = document.createElementNS(svgNS,'feDropShadow');
    fe1.setAttribute('dx','2'); fe1.setAttribute('dy','3'); fe1.setAttribute('stdDeviation','2.5'); fe1.setAttribute('flood-color','rgba(0,0,0,0.55)');
    flt.appendChild(fe1); defs.appendChild(flt);

    svg.appendChild(defs);

    function attr(el, obj) { for(let k in obj) el.setAttribute(k, obj[k]); return el; }
    function mk(tag) { return document.createElementNS(svgNS, tag); }
    function rect(x,y,w,h,rx,fill,extra) { return attr(mk('rect'), {x,y,width:w,height:h,rx:rx||0,fill,...(extra||{})}); }
    function circle(cx,cy,r,fill) { return attr(mk('circle'),{cx,cy,r,fill}); }
    function text(x,y,txt,size,fill,bold) {
        const t=mk('text'); attr(t,{x,y,'font-size':size||7,'fill':fill||'#fff','text-anchor':'middle','dominant-baseline':'middle','font-family':'monospace','font-weight':bold?'bold':'normal'}); t.textContent=txt; return t;
    }

    // Ruedas (4 por unidad, a los lados)
    function ruedas(x, w) {
        const g = mk('g');
        const y_arr = [4, H-4];
        const x_arr = [x+10, x+w-10];
        for(const cy of y_arr) for(const cx of x_arr) {
            g.appendChild(circle(cx, cy, 4, '#555'));
            g.appendChild(circle(cx, cy, 2.5, '#888'));
            g.appendChild(circle(cx, cy, 1, '#333'));
        }
        return g;
    }

    // Enganche entre unidades
    function enganche(x) {
        const g = mk('g');
        g.appendChild(rect(x, H/2-2, GAP, 4, 1, '#666'));
        g.appendChild(circle(x+GAP/2, H/2, 2, '#444'));
        return g;
    }

    // ── TREN ──
    function dibujarLocomotora(x) {
        const g = mk('g'); g.setAttribute('filter','url(#sombra)');

        // Cuerpo principal
        g.appendChild(rect(x, 2, LOCO_W, H-4, 5, 'url(#gLoco)'));
        // Techo reflejo
        g.appendChild(rect(x+2, 2, LOCO_W-4, H-8, 5, 'url(#gTecho)'));
        // Franja lateral amarilla
        g.appendChild(rect(x, H/2-2, LOCO_W, 4, 0, '#f39c12'));
        // Cabina (frente, lado derecho)
        g.appendChild(rect(x+LOCO_W-20, 4, 16, H-8, 3, '#922b21'));
        // Ventana cabina
        g.appendChild(rect(x+LOCO_W-17, 7, 10, 10, 2, '#85c1e9'));
        g.appendChild(rect(x+LOCO_W-17, H-17, 10, 10, 2, '#85c1e9'));
        // Luz delantera
        g.appendChild(circle(x+LOCO_W-4, H/2, 3.5, '#fffde7'));
        g.appendChild(circle(x+LOCO_W-4, H/2, 2, '#fff9c4', ));
        // Número de locomotora
        g.appendChild(text(x + LOCO_W/2 - 8, H/2, '4301', 7, '#ffe082', true));
        // Logo franja delantera
        g.appendChild(rect(x, 2, 6, H-4, 2, '#c0392b'));
        // Ruedas
        g.appendChild(ruedas(x, LOCO_W));
        return g;
    }

    // ── VAGÓN DE PASAJEROS ──
    function dibujarVagon(x, num) {
        const g = mk('g'); g.setAttribute('filter','url(#sombra)');

        // Cuerpo
        g.appendChild(rect(x, 2, VAG_W, H-4, 3, 'url(#gVag)'));
        // Techo reflejo
        g.appendChild(rect(x+2, 2, VAG_W-4, H-8, 3, 'url(#gTecho)'));
        // Franja lateral amarilla (continua con locomotora)
        g.appendChild(rect(x, H/2-2, VAG_W, 4, 0, '#f39c12'));

        // Ventanas superiores (4 por vagón)
        const nVent = 4;
        const ventW = 9, ventH = 8;
        const ventSpacing = (VAG_W - 10) / nVent;
        for(let i=0; i<nVent; i++) {
            const vx = x + 5 + i*ventSpacing + (ventSpacing-ventW)/2;
            g.appendChild(rect(vx, 6, ventW, ventH, 1, '#aed6f1'));
            g.appendChild(rect(vx+1, 7, ventW-2, 3, 0, 'rgba(255,255,255,0.3)'));
        }
        // Ventanas inferiores (espejo)
        for(let i=0; i<nVent; i++) {
            const vx = x + 5 + i*ventSpacing + (ventSpacing-ventW)/2;
            g.appendChild(rect(vx, H-6-ventH, ventW, ventH, 1, '#aed6f1'));
            g.appendChild(rect(vx+1, H-5-ventH, ventW-2, 3, 0, 'rgba(255,255,255,0.3)'));
        }

        // Número de vagón
        g.appendChild(text(x+VAG_W/2, H/2, `${num}`, 6, 'rgba(255,255,255,0.5)'));
        // Ruedas
        g.appendChild(ruedas(x, VAG_W));
        return g;
    }

    // ── ENSAMBLADO ──
    // Vagones a la izquierda, locomotora a la derecha (entra primera)
    const grupoTren = mk('g');

    // Vagones primero (izquierda)
    for(let i=0; i<NUM_VAG; i++) {
        const xV = i*(VAG_W+GAP);
        if(i > 0) grupoTren.appendChild(enganche(i*(VAG_W+GAP) - GAP));
        grupoTren.appendChild(dibujarVagon(xV, NUM_VAG - i));
    }
    // Enganche entre último vagón y locomotora
    grupoTren.appendChild(enganche(NUM_VAG*(VAG_W+GAP) - GAP));
    // Locomotora a la derecha (frente)
    grupoTren.appendChild(dibujarLocomotora(NUM_VAG*(VAG_W+GAP)));

    svg.appendChild(grupoTren);

    // Posición en la escena
    svg.style.position = 'absolute';
    svg.style.top = '60px';
    svg.style.left = `-${W}px`;
    document.querySelector('.escena').appendChild(svg);
    trenDOM = svg;
}

function ejecutarPasoDeTren() {
    trenActivo = true;
    clearTimeout(timeoutSecuencia);
    // Poner todo rojo INMEDIATAMENTE para que los coches no avancen hacia las vías
    ponerTodoRojo();
    actualizarSemaforosFerroviarios('aviso');
    bajarBarreras();

    setTimeout(() => {
        actualizarSemaforosFerroviarios('paso');
        crearTrenDOM();
            // El tren debe tardar exactamente 5s en cruzar la escena visible (1100px)
            // La distancia total es 1100 + anchoTren (desde que entra hasta que sale)
            const anchoTren = parseInt(trenDOM.getAttribute('width')) || 560;
            const DURACION_TREN_MS = 5000;
            const velocidadPx = (1100 + anchoTren) / (DURACION_TREN_MS / 1000);
            trenDOM.style.transition = `left ${DURACION_TREN_MS}ms linear`;
            requestAnimationFrame(() => requestAnimationFrame(() => trenDOM.style.left = '1100px'));
            setTimeout(() => {
                if (trenDOM) { trenDOM.remove(); trenDOM = null; }
                subirBarreras();
                actualizarSemaforosFerroviarios('libre');
                setTimeout(() => {
                    trenActivo = false; trenPendiente = false;
                    indiceFase = (indiceFase + 1) % FASES.length;
                    iniciarSecuencia();
                }, 1500);
            }, DURACION_TREN_MS);
    }, 2000);
}


function programarTrenAutomatico() {
    let cuentaAtras = 0;
    let intervalCuenta = null;

    function actualizarDisplay() {
        const el = document.getElementById('cuenta-tren');
        if (el) el.textContent = trenActivo ? '🚂 pasando...' : `${Math.max(0, cuentaAtras)}s`;
    }

    function iniciarCiclo() {
        clearTimeout(timeoutTren);
        clearInterval(intervalCuenta);
        const input = document.getElementById('frec_tren');
        cuentaAtras = input ? Math.max(5, parseInt(input.value) || 30) : 30;
        actualizarDisplay();

        intervalCuenta = setInterval(() => {
            if (!trenActivo) cuentaAtras = Math.max(0, cuentaAtras - 1);
            actualizarDisplay();
        }, 1000);

        timeoutTren = setTimeout(() => {
            clearInterval(intervalCuenta);
            if (!trenActivo && !trenPendiente) { trenPendiente = true; ejecutarPasoDeTren(); }
            // Esperar a que el tren termine para reiniciar el ciclo
            const esperarFin = setInterval(() => {
                if (!trenActivo) { clearInterval(esperarFin); iniciarCiclo(); }
            }, 500);
        }, cuentaAtras * 1000);
    }

    // Reiniciar ciclo si el usuario cambia el tiempo/frecuencia
    document.getElementById('frec_tren').addEventListener('change', iniciarCiclo);

    iniciarCiclo();
}

// ─── Crea destello ────────────────────────────────
function mkFlashGradient(defs, id, color, mk) {
    const rg = mk('radialGradient', { id, cx:'50%', cy:'50%', r:'50%' });
    const s0 = mk('stop', { offset:'0%',   'stop-color': color, 'stop-opacity':'0.85' });
    const s1 = mk('stop', { offset:'60%',  'stop-color': color, 'stop-opacity':'0.25' });
    const s2 = mk('stop', { offset:'100%', 'stop-color': color, 'stop-opacity':'0' });
    rg.appendChild(s0); rg.appendChild(s1); rg.appendChild(s2);
    defs.appendChild(rg);
}

// Añade destellos de luz alternantes alrededor de un SVG
// colorA / colorB: colores de los dos focos (ej: '#ff0000', '#0055ff')
// cx, cy: centro relativo del destello dentro del viewBox
function añadirDestellos(svg, defs, mk, W, H, colorA, colorB) {
    const ID_A = `fA_${Math.random().toString(36).slice(2,7)}`;
    const ID_B = `fB_${Math.random().toString(36).slice(2,7)}`;
    mkFlashGradient(defs, ID_A, colorA, mk);
    mkFlashGradient(defs, ID_B, colorB, mk);

    // Radio del halo (grande, desborda el viewBox gracias a overflow:visible)
    const R = Math.max(W, H) * 1.1;

    // Halo A (rojo/rojo) — empieza brillante
    const haloA = mk('ellipse', { cx: W/2, cy: H/2, rx: R, ry: R * 0.85, fill: `url(#${ID_A})` });
    haloA.appendChild(mk('animate', {
        attributeName: 'opacity',
        values: '0.9;0;0.9', dur: '0.4s', repeatCount: 'indefinite'
    }));
    haloA.appendChild(mk('animate', {
        attributeName: 'rx',
        values: `${R*0.6};${R};${R*0.6}`, dur: '0.4s', repeatCount: 'indefinite'
    }));

    // Halo B (azul/azul) — empieza apagado (desfasado)
    const haloB = mk('ellipse', { cx: W/2, cy: H/2, rx: R * 0.6, ry: R * 0.85 * 0.6, fill: `url(#${ID_B})` });
    haloB.appendChild(mk('animate', {
        attributeName: 'opacity',
        values: '0;0.9;0', dur: '0.4s', repeatCount: 'indefinite'
    }));
    haloB.appendChild(mk('animate', {
        attributeName: 'rx',
        values: `${R*0.6};${R};${R*0.6}`, dur: '0.4s', repeatCount: 'indefinite'
    }));

    // Insertamos los halos ANTES del resto del contenido (quedan detrás)
    svg.insertBefore(haloB, svg.firstChild);
    svg.insertBefore(haloA, svg.firstChild);
}

// ─── SVG AMBULANCIA  ────────────────────────────────────────────
function crearSVGAmbulancia() {
    const W = 34, H = 60;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.display = 'block';
    svg.style.overflow = 'visible';

    function mk(tag, attrs) {
        const el = document.createElementNS(ns, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        return el;
    }

    const defs = mk('defs', {});

    // Gradiente cuerpo blanco con sombra lateral
    const gBody = mk('linearGradient', {id:'gAmb', x1:'0', y1:'0', x2:'1', y2:'0'});
    [['0%','#e8e8e8'],['30%','#ffffff'],['70%','#ffffff'],['100%','#d0d0d0']].forEach(([o,c]) => {
        const s = mk('stop', {offset:o, 'stop-color':c}); gBody.appendChild(s);
    });
    defs.appendChild(gBody);

    // Gradiente techo (cristal)
    const gRoof = mk('linearGradient', {id:'gAmbRoof', x1:'0', y1:'0', x2:'1', y2:'0'});
    [['0%','rgba(150,200,255,0.7)'],['40%','rgba(200,230,255,0.9)'],['100%','rgba(120,180,220,0.6)']].forEach(([o,c]) => {
        const s = mk('stop', {offset:o, 'stop-color':c}); gRoof.appendChild(s);
    });
    defs.appendChild(gRoof);

    // Sombra exterior
    const filter = mk('filter', {id:'sAmb', x:'-10%', y:'-5%', width:'120%', height:'110%'});
    const fe = mk('feDropShadow', {dx:'1', dy:'2', stdDeviation:'1.5', 'flood-color':'rgba(0,0,0,0.45)'});
    filter.appendChild(fe); defs.appendChild(filter);

    // Animación sirena
    const animR = mk('animate', { attributeName:'opacity', values:'1;0.2;1', dur:'0.4s', repeatCount:'indefinite' });
    const animB = mk('animate', { attributeName:'opacity', values:'0.2;1;0.2', dur:'0.4s', repeatCount:'indefinite' });

    svg.appendChild(defs);

    const g = mk('g', { filter:'url(#sAmb)' });

    // ── Carrocería principal ──
    g.appendChild(mk('rect', { x:1, y:4, width:W-2, height:H-8, rx:3, fill:'url(#gAmb)' }));

    // ── Cabina delantera (parte inferior en vista top-down = frente) ──
    g.appendChild(mk('rect', { x:1, y:H-14, width:W-2, height:10, rx:3, fill:'#dde3e8' }));

    // Parabrisas (cristal)
    g.appendChild(mk('rect', { x:4, y:H-13, width:W-8, height:8, rx:2, fill:'url(#gAmbRoof)', opacity:0.9 }));
    // Reflejos parabrisas
    g.appendChild(mk('rect', { x:5, y:H-12, width:8, height:2, rx:1, fill:'rgba(255,255,255,0.7)' }));

    // ── Trasera ──
    g.appendChild(mk('rect', { x:1, y:4, width:W-2, height:7, rx:3, fill:'#c8cfd5' }));
    // Luces traseras (rojas)
    g.appendChild(mk('rect', { x:2, y:5, width:5, height:4, rx:1, fill:'#cc0000' }));
    g.appendChild(mk('rect', { x:W-7, y:5, width:5, height:4, rx:1, fill:'#cc0000' }));

    // ── Franja lateral naranja/amarilla ──
    g.appendChild(mk('rect', { x:0, y:20, width:2, height:22, rx:0, fill:'#f39c12' }));
    g.appendChild(mk('rect', { x:W-2, y:20, width:2, height:22, rx:0, fill:'#f39c12' }));

    // ── Cruz roja central ──
    const cruceX = W/2, cruceY = H/2 - 4;
    g.appendChild(mk('rect', { x:cruceX-2.5, y:cruceY-7, width:5, height:14, rx:1, fill:'#cc0000' }));
    g.appendChild(mk('rect', { x:cruceX-7, y:cruceY-2.5, width:14, height:5, rx:1, fill:'#cc0000' }));
    g.appendChild(mk('rect', { x:cruceX-1.5, y:cruceY-6, width:3, height:12, rx:0.5, fill:'#ff3333' }));
    g.appendChild(mk('rect', { x:cruceX-6, y:cruceY-1.5, width:12, height:3, rx:0.5, fill:'#ff3333' }));

    // ── Texto AMBULANCIA ──
    const t = mk('text', {
        x: W/2, y: H-22,
        'font-size': '3.2', fill: '#cc0000', 'text-anchor': 'middle',
        'dominant-baseline': 'middle', 'font-family': 'Arial, sans-serif', 'font-weight': 'bold'
    });
    t.textContent = 'AMBULANCIA';
    g.appendChild(t);

    // ── Luces delanteras (blancas) ──
    g.appendChild(mk('rect', { x:2, y:H-5, width:5, height:3, rx:1, fill:'#fffde7' }));
    g.appendChild(mk('rect', { x:W-7, y:H-5, width:5, height:3, rx:1, fill:'#fffde7' }));

    // ── Barra de sirena en el techo ──
    const barra = mk('g', {});
    barra.appendChild(mk('rect', { x:6, y:H/2-16, width:W-12, height:6, rx:2, fill:'#333' }));
    const luzR = mk('circle', { cx:10, cy:H/2-13, r:2.5, fill:'#ff0000' });
    luzR.appendChild(animR.cloneNode(true));
    barra.appendChild(luzR);
    const luzB = mk('circle', { cx:W-10, cy:H/2-13, r:2.5, fill:'#0055ff' });
    luzB.appendChild(animB.cloneNode(true));
    barra.appendChild(luzB);
    barra.appendChild(mk('rect', { x:W/2-2, y:H/2-16, width:4, height:6, rx:1, fill:'rgba(255,255,255,0.8)' }));
    g.appendChild(barra);

    // ── Ruedas ──
    [[2,8],[W-6,8],[2,H-10],[W-6,H-10]].forEach(([cx,cy]) => {
        g.appendChild(mk('ellipse', { cx, cy, rx:3.5, ry:2.5, fill:'#222' }));
        g.appendChild(mk('ellipse', { cx, cy, rx:2, ry:1.5, fill:'#555' }));
    });

    svg.appendChild(g);

    // ── Destellos de luz exterior (rojo / azul) ──
    añadirDestellos(svg, defs, mk, W, H, '#ff2020', '#1155ff');

    return svg;
}

// ─── SVG POLICÍA (vista aérea) ────────────────────────────────────────────────
function crearSVGPolicia() {
    const W = 30, H = 50;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.display = 'block';
    svg.style.overflow = 'visible';

    function mk(tag, attrs) {
        const el = document.createElementNS(ns, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        return el;
    }

    const defs = mk('defs', {});
    const gBody = mk('linearGradient', {id:'gPol', x1:'0', y1:'0', x2:'1', y2:'0'});
    [['0%','#1a5ea8'],['30%','#2471c8'],['70%','#2471c8'],['100%','#1a5ea8']].forEach(([o,c]) => {
        const s = mk('stop', {offset:o, 'stop-color':c}); gBody.appendChild(s);
    });
    defs.appendChild(gBody);

    const filter = mk('filter', {id:'sPol', x:'-10%', y:'-5%', width:'120%', height:'110%'});
    const fe = mk('feDropShadow', {dx:'1', dy:'2', stdDeviation:'1.5', 'flood-color':'rgba(0,0,0,0.5)'});
    filter.appendChild(fe); defs.appendChild(filter);

    const animR = mk('animate', { attributeName:'opacity', values:'1;0.1;1', dur:'0.35s', repeatCount:'indefinite' });
    const animB = mk('animate', { attributeName:'opacity', values:'0.1;1;0.1', dur:'0.35s', repeatCount:'indefinite' });

    svg.appendChild(defs);
    const g = mk('g', { filter:'url(#sPol)' });

    g.appendChild(mk('rect', { x:1, y:3, width:W-2, height:H-6, rx:3, fill:'url(#gPol)' }));
    g.appendChild(mk('rect', { x:1, y:3, width:W-2, height:6, rx:3, fill:'#144b8a' }));
    g.appendChild(mk('rect', { x:1, y:H-12, width:W-2, height:9, rx:3, fill:'#1a5ea8' }));
    g.appendChild(mk('rect', { x:3, y:H-11, width:W-6, height:7, rx:2, fill:'rgba(150,210,255,0.75)' }));
    g.appendChild(mk('rect', { x:0, y:15, width:W, height:5, fill:'white', opacity:'0.9' }));
    g.appendChild(mk('rect', { x:0, y:28, width:W, height:5, fill:'white', opacity:'0.9' }));

    const t = mk('text', {
        x:W/2, y:H/2-1, 'font-size':'3.5', fill:'#fff', 'text-anchor':'middle',
        'dominant-baseline':'middle', 'font-family':'Arial', 'font-weight':'bold'
    });
    t.textContent = 'POLICÍA'; g.appendChild(t);

    g.appendChild(mk('rect', { x:2, y:4, width:4, height:3, rx:1, fill:'#cc0000' }));
    g.appendChild(mk('rect', { x:W-6, y:4, width:4, height:3, rx:1, fill:'#cc0000' }));
    g.appendChild(mk('rect', { x:2, y:H-6, width:4, height:3, rx:1, fill:'#fffde7' }));
    g.appendChild(mk('rect', { x:W-6, y:H-6, width:4, height:3, rx:1, fill:'#fffde7' }));

    g.appendChild(mk('rect', { x:5, y:H/2-10, width:W-10, height:5, rx:2, fill:'#222' }));
    const lR = mk('circle', { cx:9, cy:H/2-7.5, r:2, fill:'#ff0000' });
    lR.appendChild(animR.cloneNode(true)); g.appendChild(lR);
    const lB = mk('circle', { cx:W-9, cy:H/2-7.5, r:2, fill:'#00aaff' });
    lB.appendChild(animB.cloneNode(true)); g.appendChild(lB);

    [[2,7],[W-5,7],[2,H-8],[W-5,H-8]].forEach(([cx,cy]) => {
        g.appendChild(mk('ellipse', { cx, cy, rx:3, ry:2, fill:'#1a1a1a' }));
        g.appendChild(mk('ellipse', { cx, cy, rx:1.8, ry:1.2, fill:'#555' }));
    });

    svg.appendChild(g);

    // ── Destellos de luz exterior (azul / rojo, ritmo ligeramente distinto) ──
    añadirDestellos(svg, defs, mk, W, H, '#0044ff', '#ff1100');

    return svg;
}

// ─── SVG BOMBEROS (camión de bomberos vista aérea) ────────────────────────────
function crearSVGBomberos() {
    const W = 42, H = 88;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.display = 'block';
    svg.style.overflow = 'visible';

    function mk(tag, attrs) {
        const el = document.createElementNS(ns, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        return el;
    }

    const defs = mk('defs', {});

    // Cuerpo rojo
    const gBody = mk('linearGradient', {id:'gBom', x1:'0', y1:'0', x2:'1', y2:'0'});
    [['0%','#a93226'],['25%','#e74c3c'],['50%','#f15a4a'],['75%','#e74c3c'],['100%','#a93226']].forEach(([o,c]) => {
        const s = mk('stop', {offset:o, 'stop-color':c}); gBody.appendChild(s);
    });
    defs.appendChild(gBody);

    // Cabina (gris oscuro)
    const gCab = mk('linearGradient', {id:'gBomCab', x1:'0', y1:'0', x2:'1', y2:'0'});
    [['0%','#555'],['40%','#888'],['100%','#555']].forEach(([o,c]) => {
        const s = mk('stop', {offset:o, 'stop-color':c}); gCab.appendChild(s);
    });
    defs.appendChild(gCab);

    // Parabrisas
    const gCristal = mk('linearGradient', {id:'gBomCris', x1:'0', y1:'0', x2:'1', y2:'0'});
    [['0%','rgba(120,180,220,0.6)'],['50%','rgba(200,230,255,0.85)'],['100%','rgba(120,180,220,0.6)']].forEach(([o,c]) => {
        const s = mk('stop', {offset:o, 'stop-color':c}); gCristal.appendChild(s);
    });
    defs.appendChild(gCristal);

    // Sombra
    const filter = mk('filter', {id:'sBom', x:'-12%', y:'-5%', width:'124%', height:'110%'});
    filter.appendChild(mk('feDropShadow', {dx:'2', dy:'3', stdDeviation:'2', 'flood-color':'rgba(0,0,0,0.55)'}));
    defs.appendChild(filter);

    svg.appendChild(defs);

    const g = mk('g', { filter:'url(#sBom)' });

    // ── Plataforma trasera (parte superior = cola) ──
    g.appendChild(mk('rect', { x:2, y:2, width:W-4, height:H-18, rx:3, fill:'url(#gBom)' }));

    // Depósito de agua (caja grande central)
    g.appendChild(mk('rect', { x:5, y:12, width:W-10, height:42, rx:2, fill:'#c0392b' }));
    g.appendChild(mk('rect', { x:7, y:14, width:W-14, height:38, rx:1, fill:'rgba(0,0,0,0.15)' }));

    // Reflejos laterales
    g.appendChild(mk('rect', { x:2, y:18, width:3, height:28, rx:1, fill:'rgba(255,255,255,0.25)' }));
    g.appendChild(mk('rect', { x:W-5, y:18, width:3, height:28, rx:1, fill:'rgba(255,255,255,0.25)' }));

    // Manguera enrollada (círculo en el centro del depósito)
    g.appendChild(mk('circle', { cx:W/2, cy:33, r:10, fill:'none', stroke:'#888', 'stroke-width':'3', 'stroke-dasharray':'3,2' }));
    g.appendChild(mk('circle', { cx:W/2, cy:33, r:5,  fill:'none', stroke:'#777', 'stroke-width':'2' }));
    g.appendChild(mk('circle', { cx:W/2, cy:33, r:2,  fill:'#666' }));

    // Escalera aérea (líneas sobre el techo)
    const ladderG = mk('g', {opacity:'0.85'});
    ladderG.appendChild(mk('rect', { x:W/2-2, y:5,  width:4, height:56, rx:1, fill:'#b0b0b0' }));
    ladderG.appendChild(mk('rect', { x:W/2-2, y:5,  width:4, height:56, rx:1, fill:'rgba(255,255,255,0.15)' }));
    // Travesaños
    for (let yy = 10; yy < 58; yy += 6) {
        ladderG.appendChild(mk('rect', { x:W/2-8, y:yy, width:16, height:2, rx:0.5, fill:'#999' }));
    }
    g.appendChild(ladderG);

    // ── Cabina delantera (parte inferior) ──
    g.appendChild(mk('rect', { x:2, y:H-18, width:W-4, height:16, rx:3, fill:'url(#gBomCab)' }));
    // Parabrisas
    g.appendChild(mk('rect', { x:5, y:H-17, width:W-10, height:10, rx:2, fill:'url(#gBomCris)' }));
    // Reflejo parabrisas
    g.appendChild(mk('rect', { x:7, y:H-16, width:10, height:2, rx:1, fill:'rgba(255,255,255,0.6)' }));
    // Separador central parabrisas
    g.appendChild(mk('rect', { x:W/2-0.5, y:H-17, width:1, height:10, fill:'rgba(0,0,0,0.3)' }));

    // Luces delanteras (amarillas)
    g.appendChild(mk('rect', { x:3,   y:H-5, width:6, height:3, rx:1, fill:'#f9ca24' }));
    g.appendChild(mk('rect', { x:W-9, y:H-5, width:6, height:3, rx:1, fill:'#f9ca24' }));

    // ── Cola trasera ──
    g.appendChild(mk('rect', { x:2, y:2, width:W-4, height:6, rx:3, fill:'#8e1c11' }));
    // Luces traseras rojas
    g.appendChild(mk('rect', { x:3,   y:3, width:6, height:4, rx:1, fill:'#cc0000' }));
    g.appendChild(mk('rect', { x:W-9, y:3, width:6, height:4, rx:1, fill:'#cc0000' }));

    // Franja amarilla lateral (como en España)
    g.appendChild(mk('rect', { x:0, y:H-28, width:2, height:10, fill:'#f9ca24' }));
    g.appendChild(mk('rect', { x:W-2, y:H-28, width:2, height:10, fill:'#f9ca24' }));
    g.appendChild(mk('rect', { x:0, y:12, width:2, height:10, fill:'#f9ca24' }));
    g.appendChild(mk('rect', { x:W-2, y:12, width:2, height:10, fill:'#f9ca24' }));

    // ── Barra de sirena (sobre la cabina) ──
    g.appendChild(mk('rect', { x:8, y:H-22, width:W-16, height:5, rx:2, fill:'#222' }));

    // Luces sirena: rojo y azul alternantes
    const animR2 = mk('animate', { attributeName:'opacity', values:'1;0.1;1', dur:'0.45s', repeatCount:'indefinite' });
    const animB2 = mk('animate', { attributeName:'opacity', values:'0.1;1;0.1', dur:'0.45s', repeatCount:'indefinite' });

    const sR = mk('circle', { cx:13, cy:H-19.5, r:2.5, fill:'#ff2200' });
    sR.appendChild(animR2); g.appendChild(sR);
    const sB = mk('circle', { cx:W-13, cy:H-19.5, r:2.5, fill:'#ff6600' });
    sB.appendChild(animB2); g.appendChild(sB);
    // Luz central blanca fija
    g.appendChild(mk('rect', { x:W/2-2, y:H-22, width:4, height:5, rx:1, fill:'rgba(255,255,255,0.85)' }));

    // ── Ruedas (6 ruedas: 2 delanteras, 4 traseras dobles) ──
    // Delanteras
    [[3, H-10],[W-6, H-10]].forEach(([cx,cy]) => {
        g.appendChild(mk('ellipse', { cx, cy, rx:4, ry:3, fill:'#1a1a1a' }));
        g.appendChild(mk('ellipse', { cx, cy, rx:2.2, ry:1.8, fill:'#555' }));
    });
    // Traseras dobles (eje central y trasero)
    [[3,22],[W-6,22],[3,34],[W-6,34]].forEach(([cx,cy]) => {
        g.appendChild(mk('ellipse', { cx, cy, rx:4, ry:3, fill:'#1a1a1a' }));
        g.appendChild(mk('ellipse', { cx, cy, rx:2.2, ry:1.8, fill:'#555' }));
    });

    svg.appendChild(g);

    // ── Destellos de luz (rojo / naranja — bomberos) ──
    añadirDestellos(svg, defs, mk, W, H, '#ff2200', '#ff7700');

    return svg;
}

function crearVehiculo(claveRuta, tipoEmergencia = null) {
    const rutaObj = RUTAS[claveRuta];
    if (!rutaObj) return;
    
    // Las emergencias no comprueban si hay coches, aparecen directamente
    if (!tipoEmergencia) {
        for (const o of vehiculos) {
            if (Math.hypot(o.x - rutaObj.pts[0].x, o.y - rutaObj.pts[0].y) < 100) return;
        }
    }

    const r = Math.random();
    let tipo = r < 0.6 ? 'coche' : r < 0.9 ? 'furgoneta' : 'camion';
    let esEmergencia = !!tipoEmergencia;
    if (esEmergencia) tipo = tipoEmergencia;

    const velBase = esEmergencia ? 140 : (tipo === 'coche' ? 90 : tipo === 'furgoneta' ? 75 : 60);
    const mit = (tipo === 'coche' || tipo === 'policia') ? 25 : (tipo === 'furgoneta' || tipo === 'ambulancia') ? 32 : 47;
    const dom = document.createElement('div');
    
    // Las ambulancias siempre dibujadas por encima de todos los coches
    dom.style.zIndex = esEmergencia ? "2000" : "100";
    
    if (!esEmergencia) {
        dom.className = `vehiculo ${tipo}`;
        dom.style.backgroundColor = `hsl(${Math.random() * 360}, 75%, 60%)`;
    } else {
        dom.className = `vehiculo`;
        dom.style.background = 'none';
        dom.style.border = 'none';
        dom.style.boxShadow = 'none';
        dom.style.width = tipo === 'policia' ? '30px' : tipo === 'ambulancia' ? '34px' : '42px';
        dom.style.height = tipo === 'policia' ? '50px' : tipo === 'ambulancia' ? '60px' : '85px';

        if (tipo === 'ambulancia') {
            dom.appendChild(crearSVGAmbulancia());
        } else if (tipo === 'policia') {
            dom.appendChild(crearSVGPolicia());
        } else {
            dom.appendChild(crearSVGBomberos());
        }
    }
    
    document.querySelector('.escena').appendChild(dom);
    const x0 = rutaObj.pts[0].x, y0 = rutaObj.pts[0].y;
    const ang0 = Math.atan2(rutaObj.pts[1].y - y0, rutaObj.pts[1].x - x0) + Math.PI / 2;
    dom.style.transform = `translate(${x0}px, ${y0}px) translate(-50%, -50%) rotate(${ang0}rad)`;
    
    vehiculos.push({
        id: uid++, dom, pts: rutaObj.pts, clave: claveRuta, idSemaforo: rutaObj.sem,
        seg: 0, prog: 0, x: x0, y: y0, v: velBase + (esEmergencia ? 0 : Math.random() * 20),
        mit, esEmergencia, 
        origen: claveRuta[0], // EJ: 'N'
        destino: claveRuta.split('-')[1], // EJ: 'S'
        offsetActual: 0
    });
}

function distAcum(veh) {
    let d = 0;
    for (let s = 0; s < veh.seg; s++) d += Math.hypot(veh.pts[s+1].x - veh.pts[s].x, veh.pts[s+1].y - veh.pts[s].y);
    const A = veh.pts[veh.seg], B = veh.pts[veh.seg+1];
    d += Math.hypot(B.x - A.x, B.y - A.y) * veh.prog;
    return d;
}

function vehiculoDelante(v) {
    let mejorDist = Infinity, mejorMit = 0;
    const dv = distAcum(v);
    const esNorte = v.pts[0].x === X1 || v.pts[0].x === X2;

    for (const o of vehiculos) {
        if (o.id === v.id) continue;
        
        // CERO CHOQUES: Las emergencias ignoran la presencia de los coches tanto al ENTRAR como al SALIR de la intersección
        if (v.esEmergencia && !o.esEmergencia) {
            // Ignorar coches en su misma calle de entrada
            if (v.seg === 0 && o.seg === 0 && v.origen === o.origen) continue;
            // Ignorar coches en su misma calle de salida
            if (v.destino === o.destino) continue;
        }

        if (o.clave === v.clave) {
            const dO = distAcum(o);
            if (dO <= dv) continue;
            const gap = dO - dv;
            if (gap < mejorDist) { mejorDist = gap; mejorMit = o.mit; }
        } else {
            // Misma calle de entrada (seg=0, mismo punto de origen): hacer cola
            if (v.seg === 0 && o.seg === 0 && v.pts[0].x === o.pts[0].x && v.pts[0].y === o.pts[0].y) {
                const dx = o.x - v.x, dy = o.y - v.y;
                const dist = Math.hypot(dx, dy);
                const dirX = v.pts[1].x - v.pts[0].x, dirY = v.pts[1].y - v.pts[0].y;
                if (dx * dirX + dy * dirY <= 0) continue; // el otro está detrás
                if (dist < mejorDist) { mejorDist = dist; mejorMit = o.mit; }
                continue;
            }
            // Si el de delante ya entró en la intersección (seg>0) y el de atrás aún espera
            // (seg=0), seguimos sin bloquear rutas distintas — SALVO que compartan el mismo
            // carril de inicio (mismo pts[0]): en ese caso mantener distancia física.
            if (v.seg === 0 && o.seg > 0) {
                // ¿Mismo carril de origen? (mismos pts[0])
                const mismoCarrilOrigen = v.pts[0].x === o.pts[0].x && v.pts[0].y === o.pts[0].y;
                if (!mismoCarrilOrigen) continue;
                // Mismo carril: el de delante (o) ya entró. Medir distancia física para no solaparse.
                const dx = o.x - v.x, dy = o.y - v.y;
                const dist = Math.hypot(dx, dy);
                // Solo bloquear si el de delante está por delante según la dirección de avance
                const dirX = v.pts[1].x - v.pts[0].x, dirY = v.pts[1].y - v.pts[0].y;
                if (dx * dirX + dy * dirY <= 0) continue; // el otro está detrás
                if (dist < mejorDist) { mejorDist = dist; mejorMit = o.mit; }
                continue;
            }
            // Tramo de salida norte: detección física por columna X y posición Y
            const vSaleNorte = v.pts[v.pts.length - 1].y === MIN_BOUND;
            const oSaleNorte = o.pts[o.pts.length - 1].y === MIN_BOUND;
            if (vSaleNorte && oSaleNorte && v.seg > 0 && o.seg > 0) {
                // Solo interferir si están en la misma columna X (mismo carril de salida)
                if (Math.abs(o.x - v.x) > 40) continue;
                const dy = o.y - v.y;
                // El otro está por delante (menor y = más al norte = antes en la ruta)
                if (dy >= 0) continue;
                const dist = Math.abs(dy);
                if (dist < mejorDist) { mejorDist = dist; mejorMit = o.mit; }
                continue;
            }
            // Zona norte entre vías y semáforo (y entre MIN_BOUND y 260):
            // dos vehículos del norte en esa franja deben respetarse físicamente
            // aunque tengan rutas distintas, porque comparten el mismo espacio físico.
            const vEnNorte = esNorte && v.y < 260;
            const oEnNorte = (o.pts[0].x === X1 || o.pts[0].x === X2) && o.y < 260;
            if (vEnNorte && oEnNorte) {
                // Solo si están en la misma columna X (carril físico idéntico o muy cercano)
                if (Math.abs(o.x - v.x) > 40) continue;
                const dy = o.y - v.y;
                if (dy <= 0) continue; // o está detrás
                const dist = Math.abs(dy);
                if (dist < mejorDist) { mejorDist = dist; mejorMit = o.mit; }
                continue;
            }
            if (v.destino === o.destino) {
                const dO = distAcum(o);
                if (dO <= dv) continue;
                const dx = o.x - v.x, dy = o.y - v.y;
                const dist = Math.hypot(dx, dy);
                if (dist < mejorDist) { mejorDist = dist; mejorMit = o.mit; }
            }
        }
    }
    return { dist: mejorDist, mitDelantero: mejorMit };
}

function animar(tiempoActual) {
    const dt = (tiempoActual - ultimoTiempo) / 1000;
    ultimoTiempo = tiempoActual;

    let emGlobalActiva = vehiculos.find(v => v.esEmergencia);

    for (let i = vehiculos.length - 1; i >= 0; i--) {
        const v = vehiculos[i];
        let moveDist = v.v * dt;

        // CÁLCULO DE PASILLO CENTRAL (ENTRADA Y SALIDA)
        let targetOffset = 0;
        const isRightLane = v.clave[1] === '1'; 
        const dirOffset = isRightLane ? 1 : -1; 
        
        let partWay = false;

        // Comprobamos si hay CUALQUIER ambulancia que esté en la misma zona que nosotros
        for (const em of vehiculos) {
            if (!em.esEmergencia) continue;
            
            // 1. Si la ambulancia está entrando y nosotros estamos entrando en la misma calle
            if (em.seg === 0 && v.seg === 0 && em.origen === v.origen) {
                partWay = true;
                break;
            }
            // 2. Si la ambulancia ya cruzó (seg>0) y nosotros estamos en su calle de salida
            if (em.seg > 0 && v.seg > 0 && em.destino === v.destino) {
                partWay = true;
                break;
            }
        }
        
        if (partWay) {
            if (v.esEmergencia) {
                targetOffset = 38 * -dirOffset; // Emergencia perfectamente al centro de la línea
            } else {
                targetOffset = 30 * dirOffset;  // Coches se pegan mucho más al borde para no rozar
            }
        }
        
        v.offsetActual += (targetOffset - v.offsetActual) * 8 * dt;

        const esNorte = v.pts[0].x === X1 || v.pts[0].x === X2;
        const esEste  = v.pts[0].x === MAX_BOUND; 
        const frenteV = v.y + v.mit;
        const culoV   = v.y - v.mit;
        // sobreVia cubre cualquier seg: un vehículo que gira y pasa por encima de las vías también queda exento de colisión
        const sobreVia = esNorte && frenteV > VIA_TOP && culoV < VIA_BOT;

        if (v.seg === 0) {
            let frenar = estadoSemaforos[v.idSemaforo] !== 'verde' || hayPeatonesCruzando() || semaforosBloqueados.has(v.idSemaforo);

            if (emGlobalActiva) {
                if (v.esEmergencia) frenar = false; 
                else if (v.origen !== emGlobalActiva.origen) frenar = true; 
            }

            const p0 = v.pts[0];
            const p1 = v.pts[1];
            const lon = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const margen = v.mit + 12;

            if (frenar && !sobreVia) {
                // El centro del vehículo debe quedar antes del borde exterior del paso de cebra
                // Cebra norte: borde en y=247 (282-35). Sur: y=818 (783+35). Este/Oeste igual en x.
                const margenCebra = v.mit + 4;
                let puntoStop, progStop;

                if (esNorte) {
                    // Viene del norte (p0.y muy negativo), avanza hacia y positivo
                    puntoStop = 247 - margenCebra;
                    progStop = (puntoStop - p0.y) / lon;
                } else if (esEste) {
                    // Viene del este (p0.x muy grande), avanza hacia x negativo
                    puntoStop = 818 + margenCebra;
                    progStop = (p0.x - puntoStop) / lon;
                } else if (p0.y > 783) {
                    // Viene del sur (p0.y muy grande), avanza hacia y negativo
                    puntoStop = 818 + margenCebra;
                    progStop = (p0.y - puntoStop) / lon;
                } else {
                    // Viene del oeste (p0.x muy negativo), avanza hacia x positivo
                    puntoStop = 247 - margenCebra;
                    progStop = (puntoStop - p0.x) / lon;
                }

                progStop = Math.max(0, Math.min(progStop, 1));
                if (v.prog >= progStop) moveDist = 0;
                else moveDist = Math.min(moveDist, (progStop - v.prog) * lon);
            }

            if (esNorte && trenActivo && !sobreVia && !v.comprometidoEntrada) {
                const progStopTren = ((VIA_TOP - v.mit - 5) - p0.y) / lon;
                if (v.prog >= progStopTren) moveDist = 0;
                else moveDist = Math.min(moveDist, (progStopTren - v.prog) * lon);
            }

            // Comprobación de capacidad en la franja entre vías y semáforo:
            // si no hay sitio para el vehículo, frenar antes de las vías.
            if (esNorte && !sobreVia && frenteV < VIA_BOT && !v.esEmergencia && !v.comprometidoEntrada) {
                let ocupado = 0;
                vehiculos.forEach(o => {
                    if (o.id !== v.id && Math.abs(o.pts[0].x - p0.x) < 30) {
                        const oCulo = o.y - o.mit;
                        const oFrente = o.y + o.mit;
                        // Cuenta vehículos que ya pasaron las vías pero no han llegado al semáforo
                        if (oFrente > VIA_BOT && oCulo < 282 + DIST_SEGURIDAD) ocupado += (o.mit * 2) + DIST_SEGURIDAD;
                    }
                });
                if ((282 - VIA_BOT - ocupado) < (v.mit * 2 + DIST_SEGURIDAD)) {
                    const progStopVias = ((VIA_TOP - v.mit - 10) - p0.y) / lon;
                    if (v.prog >= progStopVias) moveDist = 0;
                    else moveDist = Math.min(moveDist, (progStopVias - v.prog) * lon);
                }
            }
        }

        // ── Bloqueo barrera ENTRADA norte (destino norte, viene de la intersección, y decrece) ──
        if (barrerasBajadas && v.seg > 0 && v.destino === 'N' && !v.comprometidoVia) {
            // Parar con el frontal justo antes de la barrera de entrada (y=136)
            // El coche avanza hacia y decreciente, así que frenamos cuando v.y - v.mit <= 136 + margen
            const STOP_Y = 136 + v.mit + 6; // centro del coche cuando el frontal toca la barrera
            if (v.y <= STOP_Y) {
                moveDist = 0; // ya está parado en la barrera
            } else if (v.y - moveDist < STOP_Y) {
                moveDist = v.y - STOP_Y; // frenar suavemente justo al llegar
            }
            // Si v.y > STOP_Y el coche sigue avanzando libremente hacia la barrera
        }

        // ── Bloqueo barrera ENTRADA norte (origen norte, aún en carretera de entrada) ──
        if (barrerasBajadas && v.seg === 0 && v.origen === 'N' && !v.comprometidoEntrada) {
            const p0 = v.pts[0];
            const p1 = v.pts[1];
            const lon = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const progStopBarrera = (136 - v.mit - p0.y) / lon;
            if (v.prog >= progStopBarrera) moveDist = 0;
            else moveDist = Math.min(moveDist, (progStopBarrera - v.prog) * lon);
        }

        if (!sobreVia && moveDist > 0) {
            const { dist, mitDelantero } = vehiculoDelante(v);
            const espacioLibre = dist - v.mit - mitDelantero - DIST_SEGURIDAD;
            if (espacioLibre <= 0) moveDist = 0;
            else if (moveDist > espacioLibre) moveDist = espacioLibre;
        }

        if (moveDist > 0) {
            const A = v.pts[v.seg], B = v.pts[v.seg + 1];
            v.prog += moveDist / Math.hypot(B.x - A.x, B.y - A.y);
            if (v.prog >= 1) { v.seg++; v.prog = 0; }
            if (v.seg >= v.pts.length - 1) { v.dom.remove(); vehiculos.splice(i, 1); continue; }
        }

        if (v.seg < v.pts.length - 1) {
            v.x = v.pts[v.seg].x + (v.pts[v.seg + 1].x - v.pts[v.seg].x) * v.prog;
            v.y = v.pts[v.seg].y + (v.pts[v.seg + 1].y - v.pts[v.seg].y) * v.prog;
            
            const dirAng = Math.atan2(v.pts[v.seg + 1].y - v.pts[v.seg].y, v.pts[v.seg + 1].x - v.pts[v.seg].x);
            const rightAng = dirAng + Math.PI / 2; 
            
            const renderX = v.x + Math.cos(rightAng) * v.offsetActual;
            const renderY = v.y + Math.sin(rightAng) * v.offsetActual;
            v.dom.style.transform = `translate(${renderX}px, ${renderY}px) translate(-50%, -50%) rotate(${rightAng}rad)`;
        }
    }

    listaPeatones = listaPeatones.filter(p => p.actualizar(dt));
    requestAnimationFrame(animar);
}

class Peaton {
    constructor() {
        const colores = ['#e74c3c','#3498db','#2ecc71','#f39c12','#9b59b6','#1abc9c','#e67e22','#e91e63'];
        const color = colores[Math.floor(Math.random() * colores.length)];
        const svgNS = 'http://www.w3.org/2000/svg';
        this.dom = document.createElementNS(svgNS, 'svg');
        this.dom.setAttribute('width', '22'); this.dom.setAttribute('height', '30'); this.dom.setAttribute('viewBox', '0 0 16 22');
        this.dom.style.cssText = 'position:absolute; z-index:150; overflow:visible; pointer-events:none;';
        this.dom.innerHTML = `<ellipse cx="8" cy="13" rx="6" ry="4.5" fill="rgba(0,0,0,0.25)" /><ellipse cx="8" cy="12" rx="4.5" ry="5.5" fill="${color}" /><circle cx="8" cy="5.5" r="4" fill="#f5cba7" /><ellipse cx="8" cy="4" rx="3.2" ry="2.2" fill="#3d2b1f" opacity="0.9"/>`;
        document.querySelector('.escena').appendChild(this.dom);

        const cruces = [
            { id: 'N', y: 339, sMin: 336, sMax: 764 },
            { id: 'S', y: 761, sMin: 336, sMax: 764 },
            { id: 'O', x: 339, sMin: 336, sMax: 764 },
            { id: 'E', x: 761, sMin: 336, sMax: 764 }
        ];
        const c = cruces[Math.floor(Math.random() * cruces.length)];
        const reversible = Math.random() > 0.5;
        this.estado = 'caminando'; this.cruceId = c.id;

        const SEPARACION_FILA = 28; // píxeles entre peatones en fila
        const peatonesEnEsperaMismoGrupo = listaPeatones.filter(p =>
            p.cruceId === c.id && 
            p.sentido === (reversible ? 1 : -1) && 
            p.estado !== 'cruzando' // CORRECCIÓN: Cuenta también a los que van caminando hacia la cola
        ).length;
        
        // Offset en la dirección de la fila (alejándose del cruce, en sentido contrario al avance)
        const offsetFila = peatonesEnEsperaMismoGrupo * SEPARACION_FILA;
        // El primer peatón se detiene justo ante el semáforo
        const OFFSET_SEMAFORO = 20;
        const PEATON_MIN = -65, PEATON_MAX = 1165;
        const VIA_BOT_PX = 117; // borde inferior de las vías del tren
        const STOP_MIN_Y = VIA_BOT_PX + 18; // mínimo y permitido para esperar (al sur de las vías)
        if (c.id === 'N' || c.id === 'S') {
            this.dir = 'H'; this.y = c.y + (Math.random() * 6 - 3);
            this.x = reversible ? PEATON_MIN : PEATON_MAX; this.destino = reversible ? PEATON_MAX : PEATON_MIN;
            this.sentido = reversible ? 1 : -1;
            this.stopPos = reversible ? c.sMin - OFFSET_SEMAFORO - offsetFila : c.sMax + OFFSET_SEMAFORO + offsetFila;
        } else {
            this.dir = 'V'; this.x = c.x + (Math.random() * 6 - 3);
            this.y = reversible ? PEATON_MIN : PEATON_MAX; this.destino = reversible ? PEATON_MAX : PEATON_MIN;
            this.sentido = reversible ? 1 : -1;
            let stopPos = reversible ? c.sMin - OFFSET_SEMAFORO - offsetFila : c.sMax + OFFSET_SEMAFORO + offsetFila;
            // Peatones verticales que vienen del norte (sentido=1, y crece hacia el sur)
            // pasan físicamente por encima de las vías del tren.
            // Si la cola larga haría parar a un peatón sobre las vías (stopPos < STOP_MIN_Y),
            // lo detenemos justo al sur de las vías, acumulando la fila desde ahí hacia el sur.
            if (this.sentido === 1 && stopPos < STOP_MIN_Y) {
                // Cuántos peatones caben entre STOP_MIN_Y y c.sMin antes del cruce
                stopPos = STOP_MIN_Y + offsetFila;
                // Si incluso eso supera el punto de cruce, dejamos que se acerquen normalmente
                if (stopPos >= c.sMin - OFFSET_SEMAFORO) stopPos = c.sMin - OFFSET_SEMAFORO - offsetFila;
            }
            this.stopPos = stopPos;
        }
        this.v = 0.8 + Math.random() * 0.4;
    }

    actualizar(dt) {
        // Si hay una emergencia activa y el peatón está cruzando, los peatones corren
        const emergenciaActiva = vehiculos.some(v => v.esEmergencia);
        const velActual = (emergenciaActiva && this.estado === 'cruzando') ? this.v * 3.5 : this.v;
        const paso = velActual * this.sentido;
        const VIA_IZQ = 62, VIA_DER = 1038, VIA_TOP_PX = 65, VIA_BOT_PX = 117;

        if (this.dir === 'H') {
            if (this.estado === 'caminando' || this.estado === 'cruzando') {
                if (trenActivo && this.y < 310) {
                    const stopVia = this.sentido === 1 ? VIA_IZQ - 14 : VIA_DER + 14;
                    if ((this.sentido === 1 ? this.x < VIA_IZQ : this.x > VIA_DER) && (this.sentido === 1 ? this.x + paso >= stopVia : this.x + paso <= stopVia)) {
                        this.x = stopVia; this.estado = 'bloqueadoTren'; this.dom.style.transform = `translate(${this.x - 11}px, ${this.y - 15}px)`; return true;
                    }
                }
                if (this.estado === 'caminando') {
                    if (this.sentido === 1 ? this.x >= this.stopPos : this.x <= this.stopPos) { this.x = this.stopPos; this.estado = 'esperando'; }
                    else this.x += paso;
                } else {
                    this.x += paso; if (this.sentido === 1 ? this.x >= this.destino : this.x <= this.destino) return this.eliminar();
                }
            } else if (this.estado === 'bloqueadoTren' && !trenActivo) this.estado = 'caminando';
            else if (this.estado === 'esperando' && peatonesActivo && !emergenciaActiva && !semaforosBloqueados.has(`sp-${this.cruceId}`)) this.estado = 'cruzando';
        } else {
            if (this.estado === 'caminando' || this.estado === 'cruzando') {
                if (trenActivo && (this.sentido === 1 ? this.y < VIA_TOP_PX : this.y > VIA_BOT_PX)) {
                    const stopVia = this.sentido === 1 ? VIA_TOP_PX - 14 : VIA_BOT_PX + 14;
                    if (this.sentido === 1 ? this.y + paso >= stopVia : this.y + paso <= stopVia) {
                        this.y = stopVia; this.estado = 'bloqueadoTren'; this.dom.style.transform = `translate(${this.x - 11}px, ${this.y - 15}px)`; return true;
                    }
                }
                if (this.estado === 'caminando') {
                    if (this.sentido === 1 ? this.y >= this.stopPos : this.y <= this.stopPos) { this.y = this.stopPos; this.estado = 'esperando'; }
                    else {
                        // Nunca parar en mitad de las vías: si el stopPos está en la vía y vamos a entrar, frenar antes
                        const entraEnVia = this.sentido === 1 && this.y + paso > VIA_TOP_PX && this.y < VIA_TOP_PX;
                        const stopAntesVia = VIA_TOP_PX - 14;
                        if (!trenActivo && entraEnVia && this.stopPos < VIA_BOT_PX + 10) {
                            // stopPos está en zona de vía: parar justo antes de entrar
                            this.y = stopAntesVia; this.estado = 'esperando';
                        } else {
                            this.y += paso;
                        }
                    }
                } else {
                    this.y += paso; if (this.sentido === 1 ? this.y >= this.destino : this.y <= this.destino) return this.eliminar();
                }
            } else if (this.estado === 'bloqueadoTren' && !trenActivo) this.estado = 'caminando';
            else if (this.estado === 'esperando' && peatonesActivo && !emergenciaActiva && !semaforosBloqueados.has(`sp-${this.cruceId}`)) this.estado = 'cruzando';
        }
        // Si está corriendo, añadir clase o escala
        if (emergenciaActiva && this.estado === 'cruzando') {
            const wobble = Math.sin(Date.now() / 60) * 3;
            this.dom.style.transform = `translate(${this.x - 11}px, ${this.y - 15}px) rotate(${wobble}deg) scale(1.15)`;
        } else {
            this.dom.style.transform = `translate(${this.x - 11}px, ${this.y - 15}px)`;
        }
        return true;
    }

    eliminar() { this.dom.remove(); return false; }
}

// ─── NUEVO GENERADOR DE TRÁFICO ─────────────────────────────────

function generadorTrafico() {
    ['N', 'S', 'E', 'O'].forEach(dir => {
        const input = document.getElementById(`vol_${dir}`);
        if (input) {
            const vol = parseInt(input.value);
            
            // 1. Zona muerta: Si está en 0 (o casi), no sale NADIE.
            if (vol <= 3) return;

            // 2. Curva cuadrática: Diferencia masiva entre valores bajos y altos.
            const probabilidad = Math.pow(vol / 100, 2) * 0.8; 

            if (Math.random() < probabilidad) {
                const r = Object.keys(RUTAS).filter(k => k.startsWith(dir));
                crearVehiculo(r[Math.floor(Math.random() * r.length)]);
            }
        }
    });
    
    if (Math.random() < 0.15) listaPeatones.push(new Peaton());
    setTimeout(generadorTrafico, 800);
}

// ─── INICIALIZACIÓN Y EVENTOS ─────────────────────────────────────────────────

window.onload = () => {
    const escena  = document.querySelector('.escena');
    const mainArea = document.getElementById('main-area');

    // === SISTEMA DE CÁMARA ===
    let scale = 0.65, tx = 0, ty = 0, isDragging = false, startX, startY;
    escena.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;

    mainArea.addEventListener('wheel', (e) => {
        e.preventDefault();
        scale += e.deltaY > 0 ? -0.05 : 0.05;
        scale = Math.max(0.3, Math.min(scale, 2.5));
        escena.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    });
    mainArea.addEventListener('mousedown', (e) => {
        isDragging = true; mainArea.style.cursor = 'grabbing';
        startX = e.clientX - tx; startY = e.clientY - ty;
    });
    window.addEventListener('mouseup',   () => { isDragging = false; mainArea.style.cursor = 'grab'; });
    window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        tx = e.clientX - startX; ty = e.clientY - startY;
        escena.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    });

    // === EVENTOS DE BOTONES ===
    document.getElementById('btn-enviar-em').addEventListener('click', () => {
        const origen  = document.getElementById('em-origen').value;
        const destino = document.getElementById('em-destino').value;
        const tipo    = document.getElementById('em-tipo').value;
        if (origen === destino) { alert("Origen y destino no pueden ser la misma dirección."); return; }
        const r = { 'N-S':'N1-S','N-O':'N1-O','N-E':'N2-E','S-N':'S1-N','S-E':'S1-E','S-O':'S2-O','E-O':'E1-O','E-N':'E1-N','E-S':'E2-S','O-E':'O1-E','O-S':'O1-S','O-N':'O2-N' };
        if (r[origen + '-' + destino]) crearVehiculo(r[origen + '-' + destino], tipo);
    });

    const btnDarPaso = document.getElementById('btn-dar-paso');
    const selSemaforo = document.getElementById('sel-semaforo');
    let manualActivo = false;

    function activarManual() {
        if (manualActivo || peatonesActivo || trenActivo) return;
        manualActivo = true;
        const id = selSemaforo.value;
        // Pausar secuencia automática
        clearTimeout(timeoutSecuencia);
        // Poner todo rojo y luego verde solo el seleccionado
        ponerTodoRojo();
        actualizarSemaforosPeatones();
        if (id.startsWith('sp-')) {
            // Semáforo peatonal: verde para peatones, rojo para coches
            peatonesActivo = true;
            actualizarSemaforosPeatones();
        } else {
            estadoSemaforos[id] = 'verde';
            refrescarVisualSemaforo(id);
        }
        btnDarPaso.textContent = '🟢 Dando paso...';
        btnDarPaso.style.background = '#e67e22';
    }

    function desactivarManual() {
        if (!manualActivo) return;
        manualActivo = false;
        const id = selSemaforo.value;
        // Poner en ámbar antes de reanudar
        if (id.startsWith('sp-')) {
            peatonesActivo = false;
            actualizarSemaforosPeatones();
        } else {
            estadoSemaforos[id] = 'ambar';
            refrescarVisualSemaforo(id);
        }
        btnDarPaso.textContent = 'Mantener para dar paso';
        btnDarPaso.style.background = '#27ae60';
        // Reanudar secuencia tras el ámbar
        setTimeout(() => {
            ponerTodoRojo();
            setTimeout(() => {
                indiceFase = (indiceFase + 1) % FASES.length;
                iniciarSecuencia();
            }, TIEMPOS.rojo);
        }, TIEMPOS.ambar);
    }

    btnDarPaso.addEventListener('mousedown', activarManual);
    btnDarPaso.addEventListener('touchstart', (e) => { e.preventDefault(); activarManual(); });
    window.addEventListener('mouseup', desactivarManual);
    window.addEventListener('touchend', desactivarManual);

    // === ARRANQUE ===
    subirBarreras(); actualizarSemaforosFerroviarios('libre'); ponerTodoRojo(); actualizarSemaforosPeatones();
    iniciarSecuencia(); requestAnimationFrame(animar); generadorTrafico(); programarTrenAutomatico();
};
