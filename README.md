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

