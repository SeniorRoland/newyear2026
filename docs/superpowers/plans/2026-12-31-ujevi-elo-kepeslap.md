# Újévi élő képeslap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Személyes linkkel küldhető, kb. 5 perces, böngészős 3D szilveszteri képeslap.

**Architecture:** Statikus oldal. A `card.ts` a link tartalmát, a `director.ts` a menetet kezeli, mindkettő DOM és 3D nélkül tesztelhető. A `main.ts` köti össze őket a szerkesztővel, a 3D világgal és a hanggal.

**Tech Stack:** TypeScript, Vite, Three.js, Vitest, WebAudio.

**Spec:** `docs/superpowers/specs/2026-12-31-ujevi-elo-kepeslap-design.md`

## Global Constraints

- Magyar felület; az évszám 2027.
- Címzett max. 40, üzenet max. 200, aláírás max. 40 karakter; mind kötelező.
- Nincs szerver, külső kérés, letöltött kép vagy zene.
- A felhasználói szöveg csak `textContent`/`value` útján kerül az oldalra.
- A mappa nem git-tároló, ezért a tervben nincs commit lépés.

## Review Focus

- Csevegőprogram által százalékkódolt vagy szóközzel zárt link: ugyanúgy megnyílik (Task 1).
- Csak szóközből álló mező: hiányzónak számít (Task 1).
- Új képeslaplink ugyanabban a lapfülben: az új lap töltődik be (Task 2, kézi).
- Háttérbe tett lapfül: a menet nem ugrik előre; egy lépés legfeljebb 0,1 mp (Task 2).
- Gombra koppintás: nem indít rakétát (Task 4, kézi).

---

### Task 1: Projekt és linkkódolás

**Files:** Create `package.json`, `tsconfig.json`, `index.html`, `src/card.ts`; Test `tests/card.test.ts`

**Produces:**
- `interface Card { to: string; message: string; from: string }`
- `LIMITS = { to: 40, message: 200, from: 40 }` (Unicode kódpontban)
- `validateCard(card: Card): (keyof Card)[]` – a hibás mezők
- `encodeCard(card: Card): string` – base64url, UTF-8 JSON
- `decodeCard(hash: string): { kind: 'empty' } | { kind: 'invalid' } | { kind: 'ok'; card: Card }`

- [ ] Tesztek: ékezet és emoji oda-vissza azonos; üres `#` → `empty`; csonka kód, rossz típus és túl hosszú mező → `invalid`; 200 emoji érvényes, 201 nem; `'   '` hibás; `%2D` kódolású és szóközzel zárt link megnyílik.
- [ ] `npx vitest run` → FAIL, majd megvalósítás, majd PASS.

### Task 2: A képeslap menete

**Files:** Create `src/director.ts`; Test `tests/director.test.ts`

**Produces:**
- `type Phase = 'envelope'|'arrival'|'play'|'countdown'|'show'|'year'|'message'|'free'`
- `class Director { phase; launches; elapsed; canSkip; constructor(on: (e: DirectorEvent) => void); open(); launch(): boolean; skip(); replay(); free(); tick(dt: number) }`
- `type DirectorEvent = { type: 'phase'; phase: Phase } | { type: 'count'; n: number } | { type: 'auto' }`

Időzítés: arrival 30, play max. 210 mp vagy 25 kilövés, skip 60 mp után, auto 8 mp tétlenség után, countdown 10, show 20, year 10; message a felhasználóig marad.

- [ ] Tesztek: a fenti határok; 10…1 számlálás egyszer-egyszer; `launch()` csak play és free alatt igaz; `tick(100)` legfeljebb 0,1 mp; teljes tétlenségnél is eljut a message szakaszig; `replay()` a countdownra ugrik.
- [ ] FAIL, megvalósítás, PASS.

### Task 3: Szerkesztő, boríték és tartalék képeslap

**Files:** Create `src/editor.ts`, `src/ui.ts`, `src/style.css`, `src/main.ts`

**Produces:** `showEditor(root: HTMLElement, invalidLink: boolean): void`; `showFallback(root: HTMLElement, card: Card): void`; `class CardUi` a borítékhoz, számlálóhoz, üzenethez és gombokhoz.

- [ ] Három címkézett mező számlálóval, „Előnézet”, „Link másolása”, mondat a link olvashatóságáról. Ha a vágólap nem elérhető, a link kijelölhető mezőben jelenik meg.
- [ ] `hashchange` → újratöltés; WebGL-hiba → `showFallback`.

### Task 4: 3D világ, tűzijáték és hang

**Files:** Create `src/world.ts`, `src/city.ts`, `src/fireworks.ts`, `src/audio.ts`

**Produces:**
- `class World { constructor(canvas, reducedMotion); setPhase(p: Phase); setLife(v: number); launchAt(x: number, y: number, kind?: Kind); launchRandom(big?: boolean); showYear(); update(dt: number) }`
- `class Fireworks { launch(target: Vector3, kind: Kind); year(text: string); update(dt) }`, `type Kind = 'sphere'|'willow'|'crackle'`
- `class Sound { start(); setMuted(b); whistle(); boom(size); tick(); finale() }`

- [ ] Parlament, Lánchíd, budai és pesti házsor kódból; tükröződő víz, hó, füst, bloom; a `setLife(0..1)` kapcsolja az ablakokat, hídfényeket és a tömeget.
- [ ] Tartósan 40 fps alatt csökken a felbontás, a tükröződés és a részecskeszám.
- [ ] Csökkentett mozgásnál nincs kameraút és villanás.

### Task 5: Ellenőrzés

- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run build` hibátlan.
- [ ] Böngészőben 1280×800 és 375×812 méretben: szerkesztő → link → boríték → játék → finálé → üzenet; a konzolban nincs hiba.
