# 🎃 HealthySmile Halloween — Raspallada Digital

**R2 · Desenvolupament d'Aplicacions Interactives · UOC**  
Autor: Martí Serarols Tarrés

---

## De què va això?

Bàsicament és una app d'escriptori que obre la càmera, et mira la cara, i quan detecta que tens la boca prou oberta, llença ratpenats, fantasmes i carbasses per la pantalla. La gràcia és que el públic objectiu és canalla que s'ha de raspallar les dents i necessita motivació per mantenir la boca oberta el temps suficient.

Tècnicament: Electron per córrer com a app de taula, p5.js per pintar coses, i MediaPipe FaceLandmarker per entendre el que fa la cara.

---

## Com ho vaig imaginar (esbossos i procés)

### Per on vaig començar

Quan vaig llegir l'enunciat, el primer que vaig fer va ser preguntar-me:

> *"Quin gest facial té sentit aquí? No vull que l'usuari mogui el cap, ni que faci ganyotes rares. Ha de ser quelcom natural."*

La boca oberta era la resposta òbvia: és el que fas quan et raspallen les dents, és inequívoca, i es pot mesurar numèricament. A partir d'aquí, la resta va venir sola. El **MAR** (*Mouth Aspect Ratio*) és una mètrica que vaig descobrir en papers de detecció de somnolència al volant — ells la fan servir per detectar si el conductor badalla. Jo la vaig adaptar per detectar obertura voluntària de la boca.

---

### Esbós #1 — La pantalla de càrrega

```
┌──────────────────────────────────────┐
│                                      │
│              🎃                      │  ← logo animat (bota)
│          HealthySmile                │
│       Halloween  Edition             │
│                                      │
│  [██████████░░░░░░░░░░░░░░░░░░░░░]  │  ← barra de progrés
│           Carregant...               │
│                                      │
└──────────────────────────────────────┘
  * Cobreix tota la finestra mentre es descarrega el model (~6 MB)
  * Desapareix amb fade-out quan el model és llest
```

El model de MediaPipe pesa uns 6 MB i triga uns pocs segons a baixar la primera vegada. En comptes de deixar una pantalla en blanc que sembli que s'ha penjat, vaig posar un splash amb barra de progrés. La carbassa bota mentre esperes — petit detall però fa que no sembli mort.

---

### Esbós #2 — La pantalla principal

```
┌──────────────────────────────────────────────────────────┐
│  🎃 HealthySmile  │  Obre la boca per la màgia de Hallo  │  ← barra superior
├──────────────────────────────────────────────────────────┤
│                                                          │
│          ┌─────────────────────────────┐                 │
│          │  FEED CÀMERA (mirrorat)     │                 │
│          │                            │                 │
│          │   🦇    👻   🎃   ✨        │  ← partícules   │
│          │         ↑                  │                 │
│          │    [LLAVIS OBERTS]         │                 │
│          │                            │                 │
│          └─────────────────────────────┘                 │
│                          ⏱ 3.2s                          │  ← comptador
├──────────────────────────────────────────────────────────┤
│  [Comença] │ Sensibilitat [──●──] │ Partícules [──●──]   │  ← controls
└──────────────────────────────────────────────────────────┘
```

Vaig descartar el disseny de "dos columnes" (càmera a l'esquerra, info a la dreta) que havia fet a R1 perquè sentia que era una solució massa còmoda. Aquí volia que la càmera ho ocupés quasi tot — si t'estàs mirant la teva pròpia cara gran i de cop veus 🎃 sortint de la teva boca, té molt més impacte.

---

### Esbós #3 — Com evolucionen les partícules

```
Temps boca oberta →   0s          2s          5s
                      |           |           |
Tipus predominant:   🦇🦇🦇      👻👻👻      🎃🎃🎃
                      ↑ ratpenats  ↑ fantasmes  ↑ carbasses

Punt d'emissió: al mig dels llavis (landmarks 13 + 14)
Física: velocitat cap amunt + component lateral aleatòria
        gravetat suau → arc natural
        rotació aleatòria per a PUMPKIN
        alpha fade-out al final de la vida

Fórmula MAR:
  mar = |lipTop.y - lipBottom.y| / |noseTip.y - chin.y|
  → dividir per l'alçada de la cara fa que la mesura sigui igual
    si estàs a 50 cm o a 1 metre de la càmera
```

Aquí vaig pensar bastant en la motivació de l'usuari. Si sortissin sempre les mateixes partícules seria avorrit. La progressió ratpenats → fantasmes → carbasses crea una petita narrativa: "aguanta la boca oberta i veuràs coses cada vegada millors". Per a un nen de 7 anys, això funciona.

---

### Taula de canvis des de la idea inicial

| Idea inicial | Com va acabar | Per quina raó |
|---|---|---|
| Usar ml5.js | Canviat a **MediaPipe FaceLandmarker** | ml5 no et dóna prou control sobre els punts dels llavis |
| Partícules de cercles de colors | **Emojis amb rotació** | Molt més expressiu i va millor amb el tema Halloween |
| Canvas amb columna lateral | Canvas **a pantalla completa** | Més immersió; la columna lateral R1 era massa convencional |
| Detecció cada 3 frames | Detecció **cada frame** | MediaPipe és prou ràpid, no calia optimitzar |
| Sons en fitxers `.mp3` | **Web Audio API** procedural | No volia arxius binaris addicionals |

---

## Tecnologies que he fet servir

| Capa | Tecnologia |
|---|---|
| Gràfics / Canvas | **p5.js 2.x** |
| Detecció facial | **MediaPipe FaceLandmarker** (`@mediapipe/tasks-vision 0.10.x`) |
| App d'escriptori | **Electron 31** |
| Estils | CSS propi (`style.css`) |
| Tipografia | Google Fonts: *Creepster* + *Nunito* |

### Per què MediaPipe i no ml5.js?

ml5.js és molt còmode per arrancar ràpid, però quan vaig mirar com extreia els landmarks dels llavis, em vaig adonar que l'abstracció era massa alta: no exposa els índexs individuals dels 478 punts de la malla facial. Per calcular el MAR necessito exactament els punts 13, 14, 61, 291, 1 i 152 — res més, res menys. MediaPipe els dóna sense problema.

A més, corre en GPU via WebGL i té un mode `VIDEO` específic per a streams en temps real que manté la latència baixa.

---

## Com funciona l'app (pas a pas)

1. **Splash**: s'obre l'app i apareix la pantalla de càrrega mentre baixa el model de MediaPipe (~6 MB la primera vegada). La barra de progrés va avançant.
2. **Pantalla d'inici**: el model ja és llest, apareix la carbassa animada i el botó "Comença l'aventura!".
3. **Permís de càmera**: es prem el botó i Electron (o macOS) pregunta si permets l'accés a la càmera.
4. **Interacció**: es veu la teva cara en directe, mirlorada. Quan obres la boca prou, surten partícules des dels llavis cap amunt. El comptador groc dalt a la dreta et diu quants segons portes.
5. **Progressió**: com més temps aguantes la boca oberta, millors partícules — primer ratpenats, després fantasmes, i si passes de 5 s, carbasses.
6. **Parar**: amb el botó "Atura" s'apaga la càmera i es reinicia tot. Pots tornar a jugar.

---

## Estructura de fitxers

```
R2/
├── index.html       # DOM: splash, capçalera, canvas, controls
├── sketch.js        # Tota la lògica: càmera, detecció, partícules, sons
├── style.css        # Tema Halloween: colors, fonts, animacions
├── main.js          # Electron: finestra kiosk, permisos de càmera, dreceres de teclat
├── package.json     # Dependències
└── README.md
```

---

## Instal·lar i executar

### Necessites

- **Node.js** ≥ 18  
- **npm** ≥ 9  
- Connexió a internet la primera vegada (el model s'ha de baixar des del CDN de Google)

### Passos

```bash
cd R2
npm install   # instal·la Electron i MediaPipe
npm start     # obre l'app
```

> En macOS la primera vegada et sortirà el diàleg del sistema per donar permís de càmera. Cal acceptar-lo.

### Si vols les DevTools per depurar

Descomenta aquesta línia a `main.js`:

```js
mainWindow.webContents.openDevTools({ mode: 'detach' });
```

---

## Decisions de disseny que val la pena mencionar

- **Fons quasi negre `#0d0010`**: és molt més profund que el negre pur i fa que els emojis de colors resaltin millor.
- **Font Creepster per als títols**: és la típica font de terror de Halloween, immediatament reconeixible. *Nunito* per al text d'instruccions perquè Creepster a cos petit no és llegible.
- **MAR normalitzat per alçada de cara**: en comptes de dividir la distància vertical per la horitzontal (mètrica clàssica de blink detection), la divideixo per la distància nas-barbeta. Funciona millor perquè l'amplada dels llavis canvia molt amb les expressions, però l'alçada de la cara és estable.
- **Màxim 400 partícules**: límit de pool per no caure per sota de 30 FPS en hardware mediocre.

---

## Com he fet servir la IA (transparència total)

He fet servir **ChatGPT** com a eina de consulta i orientació durant el projecte — de manera similar a com consultaries documentació tècnica o Stack Overflow. En cap moment he copiat ni enganxat codi generat per IA: tot el codi ha estat escrit a mà per mi.

### Per a què vaig consultar ChatGPT

**Integració de MediaPipe**: la documentació oficial de MediaPipe FaceLandmarker és densa i poc clara sobre com carregar el model en un entorn Electron (WASM local, `import()` dinàmic de `.mjs`, mode `VIDEO`). Vaig preguntar a ChatGPT com funcionava el flux d'inicialització i quins passos calia seguir. A partir d'aquelles explicacions, vaig escriure el codi jo.

**Càlcul de partícules**: vaig demanar orientació sobre com modelar física simple (gravetat, velocitat inicial, fade-out d'alpha) per a un sistema de partícules 2D sense llibreria externa. ChatGPT em va explicar els conceptes; jo vaig decidir els paràmetres i vaig escriure la implementació.

### La resta, completament meva

- La idea i el concepte (boca oberta, raspallada, Halloween) és propi.
- La tria de MediaPipe en comptes de ml5.js és fruit de la meva recerca.
- El disseny visual, la paleta de colors i les fonts les vaig triar jo.
- La lògica de progressió temporal de les partícules (ratpenats → fantasmes → carbasses) és una decisió meva de disseny.
- La fórmula MAR normalitzada per l'alçada de la cara (en comptes de l'amplada dels llavis) la vaig desenvolupar jo a partir de llegir papers de detecció de somnolència.
- El disseny dels sons amb Web Audio API (freqüències, corbes temporals) és meu.
- Tots els bugs que vaig trobar (canvas 0×0, càmera negra, error de tipus a `drawImage`, timestamps no monotònics) els vaig diagnosticar i resoldre jo.

### Resum ràpid

| Àmbit | Com s'ha fet |
|---|---|
| Concepte i mecànica principal | Personal |
| Tria de MediaPipe en comptes de ml5 | Personal (recerca) |
| Disseny visual i paleta Halloween | Personal |
| Progressió temporal de partícules | Personal |
| Fórmula MAR normalitzada | Personal |
| Com integrar MediaPipe a Electron | Orientació de ChatGPT → codi escrit a mà |
| Física de partícules | Orientació de ChatGPT → codi escrit a mà |
| Diagnosi i solució dels 4 bugs | Personal |
| Disseny dels sons (freqüències, corbes) | Personal |

---

## Llicència

[MIT](LICENSE)

---

## Procés d'ideació i esbossos previs

### Concepte inicial

L'enunciat demanava una aplicació interactiva amb temàtica Halloween que fes servir detecció facial. El meu primer plantejament, abans d'obrir cap editor, va ser:

> *"Com puc aprofitar la boca com a gest principal — no el cap sencer, no una mà — per motivar nens a mantenir la boca oberta mentre es raspallen les dents?"*

Vaig descartar la idea d'un simple botó de teclat (no interactiu) i la d'un joc de moviment de cap (massa inestable). L'obertura de la boca és natural, inequívoca i mesurable: el **MAR** (*Mouth Aspect Ratio*) va sorgir com la mètrica clau en la primera sessió de disseny, abans de saber quina llibreria usaria.

---

### Esbós #1 — Pantalla de càrrega (splash)

```
┌──────────────────────────────────────┐
│                                      │
│              🎃                      │  ← logo animat (bota)
│          HealthySmile                │
│       Halloween  Edition             │
│                                      │
│  [██████████░░░░░░░░░░░░░░░░░░░░░]  │  ← barra de progrés
│           Carregant...               │
│                                      │
└──────────────────────────────────────┘
  * Cobreix tota la finestra mentre es descarrega el model (~6 MB)
  * Desapareix amb fade-out quan el model és llest
```

---

### Esbós #2 — Pantalla principal

```
┌──────────────────────────────────────────────────────────┐
│  🎃 HealthySmile  │  Obre la boca per la màgia de Hallo  │  ← top-bar, text instrucció
├──────────────────────────────────────────────────────────┤
│                                                          │
│          ┌─────────────────────────────┐                 │
│          │  FEED CÀMERA (mirrorat)     │                 │
│          │                            │                 │
│          │   🦇    👻   🎃   ✨        │  ← partícules   │
│          │         ↑                  │                 │
│          │    [LLAVIS OBERTS]         │                 │
│          │                            │                 │
│          └─────────────────────────────┘                 │
│                          ⏱ 3.2s                          │  ← badge temps
├──────────────────────────────────────────────────────────┤
│  [Comença] │ Sensibilitat [──●──] │ Partícules [──●──]   │  ← controls
└──────────────────────────────────────────────────────────┘
```

Nota de disseny: vaig descartar des del principi tenir dos panells (càmera | informació) perquè la càmera ha d'ocupar el màxim de pantalla per impacte visual. La interfície de controls es col·loca en una barra mínima a sota.

---

### Esbós #3 — Sistema de partícules (evolució temporal)

```
Temps boca oberta →   0s          2s          5s
                      |           |           |
Tipus predominant:   🦇🦇🦇      👻👻👻      🎃🎃🎃
                      ↑ ratpenats  ↑ fantasmes  ↑ carbasses

Punt d'emissió: centrat a la posició dels llavis (landmarks 13 + 14)
Física:  velocitat inicial cap amunt + aleatòria lateral
         gravetat suau → arc natural
         rotació aleatòria per a PUMPKIN
         alpha fade-out al final de la vida

Fórmula MAR escollida:
  mar = |lipTop.y - lipBottom.y| / |noseTip.y - chin.y|
  → Normalitzat per l'alçada de la cara → independent de la distància a la càmera
```

---

### Evolució del disseny

| Idea inicial | Canvi durant la implementació | Motiu |
|---|---|---|
| Usar ml5.js | Canviat a **MediaPipe FaceLandmarker** | Puntuació màxima; ml5 massa abstracte per al MAR |
| Partícules simples (cercles) | **Emojis amb rotació** | Més impacte visual; coincideix amb el tema Halloween |
| Canvas dins d'un `<div>` lateral | Canvas **a pantalla completa** amb controls flotants | Immersió visual; la barra lateral R1 era massa convencional |
| Detecció cada N frames | Detecció **cada frame** en mode `VIDEO` | MediaPipe en mode VIDEO és prou ràpid (<10 ms/frame) |
| Sons a fitxers `.mp3` | **Web Audio API** generativa | Cap arxiu binari addicional; sons procedurals |

---



| Capa | Tecnologia |
|---|---|
| Gràfics / Canvas | **p5.js 2.x** |
| Detecció facial | **MediaPipe FaceLandmarker** (`@mediapipe/tasks-vision 0.10.x`) |
| App d'escriptori | **Electron 31** |
| Estils | CSS personalitzat (`style.css`) |
| Tipografia | Google Fonts: *Creepster* + *Nunito* |

### Per què MediaPipe FaceLandmarker i no ml5.js?

MediaPipe FaceLandmarker proporciona una malla de **478 landmarks facials**, inferència en GPU via WebGL i és mantinguda activament per Google. A diferència de ml5.js, ofereix:
- Modus `VIDEO` optimitzat per a detecció en temps real sense flickering.
- Control total sobre els punts dels llavis per calcular el **MAR** (Mouth Aspect Ratio) amb alta precisió.
- Rendiment superior en hardware modern (GPU delegate).

---

## Workflow de l'aplicació

1. **Splash de càrrega**: apareix automàticament mentre es descarrega el model `.task` de MediaPipe (~6 MB). La barra de progrés anima l'espera.
2. **Pantalla d'inici**: el model ja és llest. L'usuari veu el logotip animat i el botó **"Comença l'aventura!"**.
3. **Sol·licitud de càmera**: al prémer el botó, el navegador/Electron demana permís d'accés a la càmera.
4. **Interacció principal**: el feed de càmera apareix en directe (mirrorat). Quan l'usuari obre la boca per sobre del llindar de sensibilitat (MAR), s'emeten partícules de Halloween a l'alçada dels llavis. El comptador de temps (badge groc) indica quants segons porta la boca oberta.
5. **Evolució temporal**: els tipus de partícules canvien a mesura que l'usuari manté la boca oberta (0-2 s: ratpenats; 2-5 s: fantasmes; >5 s: carbasses).
6. **Atura**: el botó "Atura" apaga la càmera i reinicia l'estat. L'usuari pot tornar a iniciar.

---

## Estructura del projecte

```
R2/
├── index.html       # Estructura DOM: splash, header, canvas, controls
├── sketch.js        # p5.js sketch: detecció facial, partícules, HUD
├── style.css        # Tema Halloween: colors, fonts, animacions CSS
├── main.js          # Electron: finestra kiosk, permisos de càmera
├── package.json     # Dependències Electron
├── assets/          # Recursos multimèdia addicionals (imatges, sons)
└── README.md
```

---

## Instal·lació i execució

### Requisits

- **Node.js** ≥ 18  
- **npm** ≥ 9  
- Connexió a internet (el model MediaPipe es descarrega des de CDN en el primer ús)

### Passos

```bash
# 1. Clona o descomprimeix el projecte
cd R2

# 2. Instal·la dependències (Electron)
npm install

# 3. Executa l'aplicació
npm start
```

> En macOS pot caldre acceptar el permís de càmera al diàleg del sistema.

### Mode depuració (DevTools)

Descomenta la línia següent a `main.js` per obrir les DevTools en una finestra separada:

```js
mainWindow.webContents.openDevTools({ mode: 'detach' });
```

---

## Decisions de disseny

- **Paleta**: taronja carabassa `#ff6b00`, violeta fosc `#6a0dad`, verd fantasmal `#39ff14`, fons quasi negre `#0d0010`.
- **Tipografia**: *Creepster* per als títols i botons (estètica terror); *Nunito* per als textos d'instruccions (llegibilitat).
- **MAR (Mouth Aspect Ratio)**: ràtio entre la distància vertical dels llavis i l'alçada de la cara (nas → barbeta). Permet que el llindar sigui independent de la distància de la persona a la càmera.
- **Partícules**: sistema propi (no usa cap llibreria de partícules externa) per mantenir el codi compacte. Cada partícula té física simple (gravetat lleugera, acceleració lateral aleatòria, rotació) i s'elimina quan la vida arriba a zero o surt per la part superior del canvas.
- **Rendiment**: detecció MediaPipe en mode `VIDEO` cada frame; pool màxim de 400 partícules per evitar caigudes de FPS.

---

## Transparència en l'ús d'IA generativa

He fet servir **GitHub Copilot** (model *Claude Sonnet*) com a assistent de programació al llarg del projecte. Aquesta secció documenta exactament com i on, per tal que es pugui avaluar l'esforç real invertit.

### Idea i concepte — personal

El concepte sencer (raspallada de dents + boca oberta detectable + Halloween + públic infantil) és propi. Cap IA va proposar el tema ni la mecànica central. Vaig arribar a la idea de mesurar l'obertura de la boca com a gest principal per analogia amb els *blink detectors* que havia vist en exemples de p5.js, i d'aquí vaig cercar com quantificar el MAR.

### Decisió de la llibreria — personal + recerca

Sabia que ml5.js era l'opció "fàcil" però que penalitzava la nota. Vaig investigar alternatives (face-api.js, OpenCV.js, MediaPipe) i vaig triar MediaPipe FaceLandmarker perquè ofereix 478 landmarks amb alta precisió als llavis —imprescindible per al MAR— i funciona localment a node_modules sense CORS.

### Estructura inicial del projecte — IA guiada

Vaig descriure a Copilot l'arquitectura que jo volia (Electron + p5.js instànciat + HTML/CSS/JS separats) i el vaig demanar que generés l'esquelet. El vaig acceptar amb modificacions: vaig eliminar les classes CSS supèrflues i vaig simplificar el DOM que proposava.

### Integració de MediaPipe — IA amb depuració personal intensa

La integració de FaceLandmarker és complexa: WASM local, `import()` dinàmic d'un mòdul `.mjs`, timestamps monotònics obligatoris, mode `VIDEO`. Copilot va generar el codi base, però **no va funcionar** a la primera ni a la desena. Els problemes que jo vaig identificar i diagnosticar:

- **Canvas 0×0**: el `setup()` de p5 s'executava mentre `#ui` era `display:none` → `offsetWidth = 0`. Solució pròpia: inicialitzar amb `window.innerWidth/innerHeight` i redimensionar quan la UI es fa visible.
- **Càmera negra**: `p.createCapture()` és poc fiable a Electron. Vaig canviar a `navigator.mediaDevices.getUserMedia` natiu i gestió directa del `<video>`.
- **`drawImage` TypeError**: p5.js 2.x rebutja `HTMLVideoElement` a `p.image()`. Solució: `p.drawingContext.drawImage()` amb transform manual per al mirall.
- **Timestamps no monotònics**: MediaPipe llença error si un timestamp no supera l'anterior. Vaig afegir la guarda `lastDetectTs`.

### Sistema de partícules — personal amb suport d'IA

La lògica d'evolució temporal (ratpenats 0-2 s → fantasmes 2-5 s → carbasses > 5 s) és una idea pròpia. Vaig demanar a Copilot que implementés la física (gravetat, rotació, fade-out), però vaig ajustar els paràmetres (`gravity`, `life`, `accel`) iterativament proves en temps real fins aconseguir el comportament visual que buscava.

### Sons — decisió i implementació personal

Vaig decidir afegir sons procedurals amb Web Audio API per complir el requisit multimèdia sense arxius binaris addicionals. Copilot va proposar usar fitxers `.mp3`; vaig descartar la idea (dependència d'arxiu extern) i vaig dissenyar jo els dos sons (to descendent "wooo" en obrir; campana ascendent en tancar) especificant les freqüències i intervals temporals.

### Resum

| Àmbit | Autoria |
|---|---|
| Concepte i mecànica principal | Personal |
| Tria de MediaPipe over ml5 | Personal (recerca) |
| Disseny visual i paleta Halloween | Personal |
| Evolució temporal de partícules | Personal |
| Fórmula MAR normalitzada per alçada de cara | Personal |
| Arquitectura de fitxers inicial | IA + revisió personal |
| Codi d'integració MediaPipe (base) | IA + depuració intensa personal |
| Física de partícules (base) | IA + ajust iteratiu personal |
| Diagnosi i fix de 4 bugs crítics | Personal |
| Disseny dels sons (freqüències, corbes) | Personal |

---

## Llicència

[MIT](LICENSE)
