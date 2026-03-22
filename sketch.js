/**
 * HealthySmile Halloween – Raspallada Digital
 * R2 – Desenvolupament d'Aplicacions Interactives
 * Autor: Martí Serarols Tarrés
 *
 * Decisió de la llibreria: MediaPipe FaceLandmarker (@mediapipe/tasks-vision 0.10.x)
 *   https://mediapipe-studio.webapps.google.com/studio/demo/face-landmarker
 *
 *   Vaig descartar ml5.js perquè abstrau massa els landmarks i no permet
 *   accedir als punts individuals dels llavis amb prou precisió per al MAR.
 *   MediaPipe exposa 478 punts, accés directe als índexs 13/14 (llavis) i
 *   1/152 (nas/mentó), que és exactament el que necessito per normalitzar
 *   la mesura i fer-la independent de la distància a la càmera.
 *
 * Mecànica central (idea pròpia):
 *   MAR = |lipTop.y - lipBottom.y| / |noseTip.y - chin.y|
 *   Quan MAR > llindar (configurable) → la boca és "oberta" → partícules.
 *   Normalitzar per alçada de cara (no distància en px) va ser la clau
 *   perquè funcioni tant de prop com de lluny de la càmera.
 *
 * Flux:
 *  1. Splash animat mentre es carrega el model .task de MediaPipe.
 *  2. Pantalla principal amb botó "Comença" → sol·licita càmera.
 *  3. Bucle draw():
 *     - Dibuixa fotograma de càmera (mirrorat).
 *     - Detecta landmarks cada frame.
 *     - Calcula MAR amb 6 punts dels llavis.
 *     - Si MAR > llindar → partícules de Halloween (ratpenats → fantasmes → carbasses).
 *     - Comptador de temps boca oberta + badge visible.
 *  4. Sons procedurals (Web Audio API): "woooo" descendent en obrir, campana en tancar.
 */

// ─── Constants de landmarks (FaceLandmarker 478-point mesh) ─────────────────
// Punts dels llavis per calcular MAR (Mouth Aspect Ratio)
const LIP_TOP    = 13;   // llavi superior interior
const LIP_BOTTOM = 14;   // llavi inferior interior
const LIP_LEFT   = 61;   // comissura esquerra
const LIP_RIGHT  = 291;  // comissura dreta
// Punts verticals addicionals per millorar la precisió del MAR
const LIP_T2     = 312;
const LIP_B2     = 317;

// Landmark del nas per escalar correctament
const NOSE_TIP   = 1;
const CHIN       = 152;

// ─── Àudio Halloween (Web Audio API) ─────────────────────────────────────────
//
// Decisió pròpia: sons procedurals en lloc d'arxius .mp3 o .wav.
// Avantatges: cap arxiu binari addicional al repositori, sense dependències
// de xarxa, sons personalitzables amb freqüències i corbes precises.
//
// So d'obertura: oscil·lador sinus 220→110 Hz (descens espectral, evoca un
// "woooo" fantasmal). So de tancament: triangle 880→1320 Hz (ascensió lluminosa,
// evoca una campaneta de recompensa). Els valors els vaig ajustar per prova i
// error fins que sonaven "de Halloween però no molestos".
//
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

/** So espectral "woooo" quan la boca s'obre */
function playOpenSound() {
  try {
    const ctx = getAudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  } catch (_) {}
}

/** Breu campana-xilòfon quan la boca es tanca */
function playCloseSound() {
  try {
    const ctx = getAudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch (_) {}
}

// ─── Estat global ────────────────────────────────────────────────────────────
let videoEl = null;         // <video> natiu via getUserMedia
let mediaStream = null;     // MediaStream per aturar les tracks
let faceLandmarker = null;  // instància MediaPipe
let landmarks = [];         // array de { x,y,z } normalitzats últim frame
let modelReady = false;
let camStarted = false;
let mouthOpen = false;
let openStartTime = 0;      // ms quan la boca es va obrir
let totalOpenTime = 0;      // ms acumulats amb boca oberta
let sensitivity = 0.02;    // MAR llindar, controlat per slider (valor baix per ser permissiu)
let maxParticlesPerFrame = 8;
let lastDetectTs = 0;       // per garantir timestamps monotònicament creixents a MediaPipe

// ─── Partícules ──────────────────────────────────────────────────────────────
let particles = [];

// ─── DOM refs ────────────────────────────────────────────────────────────────
let btnStart, btnStop, sliderSens, sliderPart;
let splashEl, uiEl, loadingBar, loadingText, timerBadge, mouthGlowEl;

// ─── MediaPipe model URL (CDN) ────────────────────────────────────────────────
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// ════════════════════════════════════════════════════════════════════════════
// p5.js sketch (instance mode inside window to avoid global namespace issues)
// ════════════════════════════════════════════════════════════════════════════
new p5(function (p) {

  // ── setup ────────────────────────────────────────────────────────────────
  p.setup = function () {
    // #canvas-wrap és dins de #ui que té display:none mentre carrega el model.
    // Creem el canvas amb les mides de la finestra i el reajustem quan la UI
    // es fa visible. D'altra manera offsetWidth/Height retornen 0.
    const cnv = p.createCanvas(window.innerWidth, window.innerHeight);
    cnv.parent('canvas-wrap');

    p.colorMode(p.HSB, 360, 100, 100, 1);
    p.noSmooth(); // millor rendiment amb pixelart de partícules

    // Obtener referències DOM
    splashEl     = document.getElementById('splash');
    uiEl         = document.getElementById('ui');
    loadingBar   = document.getElementById('loading-bar');
    loadingText  = document.getElementById('loading-text');
    btnStart     = document.getElementById('btn-start');
    btnStop      = document.getElementById('btn-stop');
    sliderSens   = document.getElementById('slider-sensitivity');
    sliderPart   = document.getElementById('slider-particles');

    // Crear elements addicionals d'overlay
    timerBadge = document.createElement('div');
    timerBadge.id = 'timer-badge';
    timerBadge.textContent = '0.0s';
    document.body.appendChild(timerBadge);

    mouthGlowEl = document.createElement('div');
    mouthGlowEl.id = 'mouth-glow';
    document.body.appendChild(mouthGlowEl);

    // Listeners
    btnStart.addEventListener('click', startCamera);
    btnStop.addEventListener('click', stopCamera);
    sliderSens.addEventListener('input', () => {
      sensitivity = parseFloat(sliderSens.value);
    });
    sliderPart.addEventListener('input', () => {
      maxParticlesPerFrame = parseInt(sliderPart.value);
    });

    // Responsive: redimensiona canvas quan canvia la finestra
    window.addEventListener('resize', resizeToWrap);

    // Inicia la càrrega del model MediaPipe (fire-and-forget, gestiona el splash)
    loadMediaPipeModel();
  };

  function resizeToWrap() {
    const canvasWrap = document.getElementById('canvas-wrap');
    const w = canvasWrap.offsetWidth  || window.innerWidth;
    const h = canvasWrap.offsetHeight || window.innerHeight;
    p.resizeCanvas(w, h);
  }

  // ── draw ─────────────────────────────────────────────────────────────────
  p.draw = function () {
    if (!modelReady) {
      drawSplash();
      return;
    }

    p.background(0, 0, 6);

    if (!camStarted || !videoEl) {
      drawIdleScreen();
      return;
    }

    // 1. Dibuixa càmera mirrorada al fons
    drawMirroredCam();

    // 2. Capa fosca semi-transparent per llegibilitat
    p.fill(0, 0, 0, 0.35);
    p.noStroke();
    p.rect(0, 0, p.width, p.height);

    // 3. Detecta la cara i obté landmarks
    detectFace();

    // 4. Dibuixa overlay de la cara (línies dels llavis)
    if (landmarks.length > 0) {
      drawLipOutline();
    }

    // 5. Comprova obertura de la boca
    checkMouthOpen();

    // 6. Actualitza i dibuixa partícules
    updateParticles();

    // 7. HUD
    drawHUD();
  };

  // ════════════════════════════════════════════════════════════════════════
  // FUNCIONS AUXILIARS
  // ════════════════════════════════════════════════════════════════════════

  // ── Carregar model MediaPipe ──────────────────────────────────────────────
  async function loadMediaPipeModel() {
    try {
      animateLoadingBar(0, 40, 1200);

      // Importació dinàmica del bundle local (node_modules).
      // Funciona tant en navegador (Five Server) com en Electron (file://).
      const { FaceLandmarker, FilesetResolver } = await import(
        './node_modules/@mediapipe/tasks-vision/vision_bundle.mjs'
      );

      // WASM local (sense xarxa): node_modules/@mediapipe/tasks-vision/wasm/
      const vision = await FilesetResolver.forVisionTasks(
        './node_modules/@mediapipe/tasks-vision/wasm'
      );

      animateLoadingBar(40, 80, 1000);

      faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        outputFaceBlendshapes: false,
        runningMode: 'VIDEO',
        numFaces: 1,
      });

      animateLoadingBar(80, 100, 500);

      setTimeout(() => {
        modelReady = true;
        splashEl.style.opacity = '0';
        setTimeout(() => {
          splashEl.style.display = 'none';
          uiEl.classList.remove('hidden');
          // Ara canvas-wrap té mides reals → reajustem el canvas
          resizeToWrap();
        }, 800);
      }, 600);

    } catch (err) {
      console.error('Error carregant FaceLandmarker:', err);
      if (loadingText) loadingText.textContent = 'Error carregant el model. Refresca la pàgina.';
    }
  }

  // Animació suau de la barra de càrrega
  function animateLoadingBar(from, to, duration) {
    const start = performance.now();
    function step(now) {
      const t = Math.min((now - start) / duration, 1);
      const val = from + (to - from) * t;
      if (loadingBar) loadingBar.style.width = val + '%';
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // ── Splash (mentre carrega el model) ─────────────────────────────────────
  function drawSplash() {
    p.background(0, 0, 4);
  }

  // ── Pantalla idle (model llest però sense càmera) ─────────────────────────
  function drawIdleScreen() {
    p.textAlign(p.CENTER, p.CENTER);
    p.noStroke();

    // Pumpkin flotant
    const bob = Math.sin(p.millis() * 0.002) * 12;
    p.textSize(100);
    p.text('🎃', p.width / 2, p.height / 2 - 60 + bob);

    p.textSize(28);
    p.fill(30, 100, 100);
    p.text('Prem "Comença l\'aventura!" per activar la càmera', p.width / 2, p.height / 2 + 80);

    // Ratpenats decoratius en idle
    p.textSize(32);
    for (let i = 0; i < 5; i++) {
      const x = (p.millis() * 0.05 * (i + 1) + i * 200) % (p.width + 60) - 30;
      const y = 80 + Math.sin(p.millis() * 0.003 + i) * 30;
      p.text('🦇', x, y);
    }
  }

  // ── Iniciar càmera ────────────────────────────────────────────────────────
  //
  // Decisió tècnica personal: faig servir getUserMedia natiu en lloc de
  // p.createCapture() de p5.js. Motiu: p.createCapture és poc fiable
  // dins d'Electron perquè p5.js 2.x intenta crear un element <video>
  // intern amb permisos que Electron no concedeix per defecte. Amb
  // getUserMedia controlo exactament quan el stream és llest (event 'canplay')
  // i passo el <video> directament a drawingContext.drawImage() per pintar
  // el fotograma. Addicionalment faig el mirall manualment (scale(-1,1))
  // perquè la càmera frontal ha de mostrar l'usuari com un mirall.
  //
  function startCamera() {
    navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: false,
    }).then(stream => {
      mediaStream = stream;

      videoEl = document.createElement('video');
      videoEl.srcObject = stream;
      videoEl.autoplay = true;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.style.display = 'none';
      document.body.appendChild(videoEl);

      videoEl.addEventListener('canplay', () => {
        videoEl.play().catch(e => console.warn('play() rejected:', e));
        camStarted = true;
        btnStart.classList.add('hidden');
        btnStop.classList.remove('hidden');
      });
    }).catch(err => {
      console.error('Error accedint a la càmera:', err);
      if (loadingText) loadingText.textContent = 'No s\'ha pogut accedir a la càmera: ' + err.message;
    });
  }

  // ── Aturar càmera ─────────────────────────────────────────────────────────
  function stopCamera() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(t => t.stop());
      mediaStream = null;
    }
    if (videoEl) {
      videoEl.remove();
      videoEl = null;
    }
    camStarted = false;
    particles = [];
    landmarks = [];
    mouthOpen = false;
    totalOpenTime = 0;
    mouthGlowEl.classList.remove('active');
    timerBadge.classList.remove('visible');
    btnStop.classList.add('hidden');
    btnStart.classList.remove('hidden');
  }

  // ── Dibuixa el frame de càmera (mirrorat horitzontalment) ────────────────
  function drawMirroredCam() {
    if (!videoEl || videoEl.videoWidth === 0) return;
    const ctx = p.drawingContext;
    ctx.save();
    ctx.translate(p.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, 0, 0, p.width, p.height);
    ctx.restore();
  }

  // ── Detecció facial amb MediaPipe ─────────────────────────────────────────
  function detectFace() {
    if (!faceLandmarker || !videoEl) return;
    if (videoEl.videoWidth === 0) return;

    // MediaPipe VIDEO mode requereix timestamps estrictament creixents
    const ts = performance.now();
    if (ts <= lastDetectTs) return;
    lastDetectTs = ts;

    try {
      const result = faceLandmarker.detectForVideo(videoEl, ts);
      if (result && result.faceLandmarks && result.faceLandmarks.length > 0) {
        landmarks = result.faceLandmarks[0];
      } else {
        landmarks = [];
      }
    } catch (e) {
      console.warn('detectForVideo error:', e.message);
      landmarks = [];
    }
  }

  // ── Calcula MAR (Mouth Aspect Ratio) ─────────────────────────────────────
  //
  // Decisió pròpia: no divideixes per la distància horitzontal dels llavis
  // (com fan els articles de blink detection clàssics) sinó per l'alçada
  // de la cara (nas → mentó). Motiu: la distància horitzontal dels llavis
  // varia molt amb les expressions (somriure tensa, obertura amples), però
  // l'alçada de la cara és estable. Això fa el llindar molt més consistent.
  //
  // MAR = |lip_top.y - lip_bottom.y| / |nose.y - chin.y|
  // Valors típics: boca tancada ~0.01-0.02, boca oberta ~0.05-0.15.
  function calcMAR() {
    if (landmarks.length < 470) return 0;

    const lm = landmarks;

    // Coordenades píxel (normalitzades 0..1 → multiplicar per mides)
    const px = (idx) => lm[idx].x * p.width;
    const py = (idx) => lm[idx].y * p.height;

    const topY    = py(LIP_TOP);
    const botY    = py(LIP_BOTTOM);
    const leftX   = px(LIP_LEFT);
    const rightX  = px(LIP_RIGHT);

    const vertDist = Math.abs(botY - topY);
    const horizDist = Math.abs(rightX - leftX);

    if (horizDist < 1) return 0;

    // Normalitza per alçada de cara (nas-barbeta) → llindar independent de distància
    const noseTipY = py(NOSE_TIP);
    const chinY    = py(CHIN);
    const faceH    = Math.abs(chinY - noseTipY);
    if (faceH < 1) return 0;

    return vertDist / faceH;
  }

  // ── Comprova si la boca és oberta ─────────────────────────────────────────
  function checkMouthOpen() {
    if (landmarks.length === 0) {
      if (mouthOpen) closeMouth();
      return;
    }

    const mar = calcMAR();
    const isOpen = mar > sensitivity;

    if (isOpen && !mouthOpen) {
      openMouth();
    } else if (!isOpen && mouthOpen) {
      closeMouth();
    }

    if (mouthOpen) {
      totalOpenTime = (performance.now() - openStartTime) / 1000;
      // Afegir partícules proporcionals a la obertura
      const intensity = Math.min(Math.floor(mar / sensitivity * maxParticlesPerFrame), maxParticlesPerFrame * 2);
      spawnParticles(intensity, mar);
    }
  }

  function openMouth() {
    mouthOpen = true;
    openStartTime = performance.now();
    mouthGlowEl.classList.add('active');
    timerBadge.classList.add('visible');
    playOpenSound();
  }

  function closeMouth() {
    mouthOpen = false;
    mouthGlowEl.classList.remove('active');
    playCloseSound();
  }

  // ── Dibuixa outline dels llavis ───────────────────────────────────────────
  // Índexs dels punts externs del contorn dels llavis (mesh 478 punts)
  const LIP_OUTER = [61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146];
  const LIP_INNER = [78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95];

  function drawLipOutline() {
    if (landmarks.length < 470) return;

    const lm = landmarks;
    const toX = (i) => lm[i].x * p.width;
    const toY = (i) => lm[i].y * p.height;

    const col = mouthOpen
      ? p.color(30, 100, 100, 0.9)
      : p.color(0, 0, 100, 0.5);

    p.stroke(col);
    p.strokeWeight(mouthOpen ? 2.5 : 1.5);
    p.noFill();

    // Contorn exterior
    p.beginShape();
    for (const idx of LIP_OUTER) {
      p.vertex(toX(idx), toY(idx));
    }
    p.endShape(p.CLOSE);

    // Contorn interior
    p.beginShape();
    for (const idx of LIP_INNER) {
      p.vertex(toX(idx), toY(idx));
    }
    p.endShape(p.CLOSE);

    // Punt indicador central si boca oberta
    if (mouthOpen) {
      const cx = toX(LIP_TOP);
      const cy = (toY(LIP_TOP) + toY(LIP_BOTTOM)) / 2;
      p.noStroke();
      p.fill(30, 100, 100, 0.8);
      p.circle(cx, cy, 10);
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // SISTEMA DE PARTÍCULES HALLOWEEN
  //
  // Idea pròpia: els tipus de partícules evolucionen amb el temps de boca oberta.
  // Raonament: un nen que manté la boca oberta 0-2 s veu ratpenats (comuns, ràpids);
  // si aguanta 2-5 s apareixen fantasmes (més grossos, més impressionants);
  // si passa de 5 s surten carbasses (recompensa màxima, motivació per aguantar).
  // Това crea una progressió narrativa que incentiva l'apertura llarga,
  // exactament el que es necessita per a una raspallada completa.
  // ════════════════════════════════════════════════════════════════════════

  // Tipus de partícula
  const PTYPE = { BAT: 0, SPARK: 1, GHOST: 2, PUMPKIN: 3 };

  // Emojis per a cada tipus
  const EMOJIS = ['🦇', '✨', '👻', '🎃'];

  function spawnParticles(count, mar) {
    if (landmarks.length < 470) return;

    const lm = landmarks;
    const mx = lm[LIP_TOP].x * p.width;
    const my = (lm[LIP_TOP].y * p.height + lm[LIP_BOTTOM].y * p.height) / 2;

    // Distribució de tipus en funció del temps de boca oberta (decisió pròpia)
    // 0-2 s: ratpenats dominants (primer impacte visual)
    // 2-5 s: fantasmes (progressió)
    // >5 s:  carbasses (recompensa)
    const openSec = totalOpenTime;
    let typeWeights;
    if (openSec < 2) {
      typeWeights = [0.6, 0.3, 0.05, 0.05];
    } else if (openSec < 5) {
      typeWeights = [0.3, 0.2, 0.35, 0.15];
    } else {
      typeWeights = [0.15, 0.15, 0.3, 0.4];
    }

    for (let i = 0; i < count; i++) {
      if (particles.length > 400) break;

      const ptype = weightedRandom(typeWeights);
      const speed = p.random(1.5, 4 + mar * 20);
      const angle = p.random(-p.PI * 0.9, -p.PI * 0.1); // cap amunt/lateral
      const life  = p.random(60, 140);

      particles.push({
        x:   mx + p.random(-30, 30),
        y:   my,
        vx:  Math.cos(angle) * speed + p.random(-0.5, 0.5),
        vy:  Math.sin(angle) * speed,
        ax:  p.random(-0.05, 0.05),   // acceleració lateral (serpenteja)
        ay:  p.random(-0.03, 0.02),   // petita flotabilitat
        life,
        maxLife: life,
        size: p.random(14, 30 + openSec * 2),  // les partícules creixen com més temps obert
        ptype,
        emoji: EMOJIS[ptype],
        hue:  p.random(0, 360),
        rot:  p.random(-0.1, 0.1),    // rotació per frame (ratpenats)
        angle: angle,
      });
    }
  }

  function weightedRandom(weights) {
    const r = Math.random();
    let cum = 0;
    for (let i = 0; i < weights.length; i++) {
      cum += weights[i];
      if (r < cum) return i;
    }
    return weights.length - 1;
  }

  function updateParticles() {
    p.noStroke();
    p.textAlign(p.CENTER, p.CENTER);

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];

      // Física
      pt.vx += pt.ax;
      pt.vy += pt.ay + 0.03; // gravetat lleugera (no massa)
      pt.x  += pt.vx;
      pt.y  += pt.vy;
      pt.angle += pt.rot;
      pt.life--;

      if (pt.life <= 0 || pt.y < -60) {
        particles.splice(i, 1);
        continue;
      }

      const alpha = pt.life / pt.maxLife;
      const sz    = pt.size * (0.5 + 0.5 * alpha);

      p.push();
      p.translate(pt.x, pt.y);
      p.rotate(pt.angle);

      if (pt.ptype === PTYPE.SPARK) {
        // Espurna → cercle lluminós amb color canviant
        const hue = (pt.hue + p.frameCount * 3) % 360;
        p.fill(hue, 100, 100, alpha * 0.9);
        p.circle(0, 0, sz * 0.6);
        p.fill(hue, 80, 100, alpha * 0.5);
        p.circle(0, 0, sz);
      } else {
        // Emoji
        p.textSize(sz);
        p.drawingContext.globalAlpha = alpha;
        p.text(pt.emoji, 0, 0);
        p.drawingContext.globalAlpha = 1;
      }

      p.pop();
    }
  }

  // ── HUD (temps de boca oberta + debug MAR) ───────────────────────────────
  function drawHUD() {
    if (mouthOpen || totalOpenTime > 0) {
      timerBadge.textContent = totalOpenTime.toFixed(1) + 's';
      const hue = p.map(Math.min(totalOpenTime, 10), 0, 10, 30, 100);
      timerBadge.style.color = `hsl(${hue}, 100%, 60%)`;
      timerBadge.style.textShadow = `0 0 14px hsl(${hue},100%,50%)`;
    }


  }

  // ── Responsive ────────────────────────────────────────────────────────────
  p.windowResized = function () {
    const canvasWrap = document.getElementById('canvas-wrap');
    p.resizeCanvas(canvasWrap.offsetWidth, canvasWrap.offsetHeight);
  };

}); // fi new p5()
