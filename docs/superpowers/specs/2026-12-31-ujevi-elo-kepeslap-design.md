# Újévi élő képeslap – terv

Dátum: 2026-12-31. Állapot: jóváhagyásra vár.

A **[döntés]** jelölés a megrendelő választása, a **[javaslat]** a tervező javaslata, amely még módosítható.

## Cél

Realisztikus hangulatú 3D szilveszteri játék, amely élő képeslapként küldhető **[döntés]**. A címzett megnyit egy linket, pár percig tűzijátékozik Budapest fölött, és a végén megkapja a feladó személyes üzenetét.

**Siker:** a címzett magyarázat nélkül végigjut rajta, és az üzenet a csúcspont.

## Keretek

- Legfeljebb 5–10 perc **[döntés]**, a lejátszás kb. másfél perc, utána szabad tűzijáték.
- Telefonos és asztali böngészőben, telepítés nélkül fut **[javaslat]**.
- Magyar nyelvű, az égen megjelenő évszám: 2027 **[javaslat]**.

**Nem cél:** pontozás, veszítés, regisztráció, fotófeltöltés, többjátékos mód, szerver.

**Kerülendő:** hosszú betöltés, bonyolult irányítás, olyan pont, ahol a címzett elakadhat az üzenet előtt.

## Megközelítések

| Változat | Előny | Hátrány |
|---|---|---|
| **A) Személyes link (választott [döntés])** | Címzettenként más lap, nem kell szerver | Az üzenetet a link birtokosa elolvashatja |
| B) Egy közös lap | A legegyszerűbb | Nem személyes |
| C) Személyes link fotóval | A legszemélyesebb | Képtárolás és szerver kell hozzá |

## A feladó: szerkesztő

**Módosítás (v1.0.0 után) [döntés]:** a szerkesztő csak a feladó gépén fut (`npm run szerkeszto`), a nyilvános oldalból kimarad. Ott üzenet nélküli vagy hibás linknél rövid tájékoztatás jelenik meg, és nincs „Saját képeslap készítése” gomb.

Ha a linkben nincs üzenet, a gépen futó változatban a szerkesztő nyílik meg.

- Mezők: címzett (max. 40 karakter), üzenet (max. 200), aláírás (max. 40). Mindhárom kötelező.
- Gombok: „Előnézet” és „Link másolása”.
- A szöveg a link `#` utáni részébe kerül kódolva, ezért a böngésző nem küldi el a tárhelynek. Ez nem titkosítás; a szerkesztő ezt egy mondatban jelzi.

## A címzett: a képeslap menete

**Módosítás (v1.2.0 után) [döntés]:** a bevezető után azonnal a visszaszámlálás jön, a külön játékszakasz kimaradt. Az üzenetet és a feladót is szikrák írják az égre, az évszámtól eltérő színnel.

1. **Boríték:** „Kedves [név], képeslapod érkezett!” Térbeli papírboríték viaszpecséttel, amely az egeret vagy a telefon mozdítását követi. A koppintás nyitja ki, és ez indítja a hangot is. Nyitáskor kihajlik a füle, kiemelkedik a levél, majd az egész elszáll a néző mellett **[döntés]**.
2. **Bevezető (30 mp):** a kamera a város fölül leereszkedik a budai rakpartra, közben kigyúlnak a fények.
3. **Visszaszámlálás (10 mp).**
4. **Tűzijáték (40 mp):** magától megy, a végére felerősödik. A címzett koppintással saját rakétát is indíthat.
5. **2027 (9 mp):** aranyszínű szikrákból.
6. **Üzenet:** kék drónfényekből, alatta a feladó rózsaszínnel. A drónraj a vízről száll fel, és kb. 200 méterre, a Duna közepe fölött áll össze **[döntés]**. Addig marad kint, amíg a címzett nem választ. A felirat a folyó fölött lebeg, a látószög lassan körbeleng körülötte (a kamera addig mozdul, ameddig a házak engedik, a többit a raj fordulása adja) (kb. ±15°), húzással pedig oldalra ±30°-ig, felfelé 25°-ig, lefelé 15°-ig forgatható **[döntés]**. Csökkentett mozgásnál magától nem mozog, de húzni lehet.
7. **Utána:** „Szabad tűzijáték” (három rakétatípussal) vagy „Újra lejátszás” a bevezetőtől.

**Gombok és súgó:** a hang, a „Szabad tűzijáték”, az „Újra lejátszás” és a rakétatípusok gombja ikon. Egérrel rámutatáskor
jelenik meg a nevük, érintőképernyőn viszont állandó felirat van alattuk. A tűzijáték közben is felirat szól arról, hogy
koppintással rakéta indítható; az első rakétánál, de legkésőbb 15 másodperc után eltűnik.

**Megosztási előnézet:** a link előnézete minden képeslapnál azonos (`public/elonezet.jpg` és az `index.html` og-címkéi),
mert a személyes rész a link # utáni felében van, amit a megosztó szolgáltatások nem kapnak meg.

## Látvány és hang

**Módosítás (v1.1.0 után) [döntés]:**

- A helyszín elrendezése a valódi várost követi: a megrendelő légi képe szerint, a budai Batthyány tér felől nézve, balra az Országház, jobbra a távolban a Lánchíd. A házak alaprajza az OpenStreetMapből származik.
- Párás levegő, a folyó fölött sodródó köddel; finomabb hullámzás; uszályok és kikötött hajók a Dunán; részletesebb emberek a rakparton.
- A rakéták az uszályokról és a Lánchídról indulnak, a fináléban a hídról aranyeső hull a vízbe.
- Az Országház letöltött modell (Ákos, Sketchfab, CC BY 4.0), valós méretre igazítva, éjszakai díszvilágítással. A készítő neve a borítéknál és az üzenetnél látható.

- A realizmust a fények, a füst, a hóesés, a ragyogás és a víztükröződés adja. Az épületek kódból készülnek: felismerhetők, de nem fotórealisztikusak.
- A zene és a hangok is kódból készülnek, így nincs jogdíjas anyag. Némító gomb végig látható.
- Gyengébb eszközön a játék magától csökkenti a részecskék számát és a tükröződés minőségét.

## Hibák és hozzáférhetőség

- Hibás vagy csonka link: rövid magyarázat és gomb a szerkesztőhöz.
- Ha a 3D nem indul el, az üzenet egyszerű, díszített képeslapként akkor is megjelenik.
- Csökkentett mozgás beállításnál nincs kameramozgás és teljes képernyős villanás.
- Az üzenet mindig sima szövegként jelenik meg, a linkbe rejtett kód nem futhat le.

## Technika [javaslat]

- Three.js, TypeScript és Vite; a kimenet statikus fájlokból áll, bármely webtárhelyre feltehető.
- Külön részek: link kódolása, szerkesztő, a képeslap menetének vezérlése, 3D helyszín, tűzijáték, hang.
- Automata teszt: link kódolása (ékezetek, emojik, hibás link, hosszkorlát) és a szakaszok váltása.
- Kézi ellenőrzés böngészőben, asztali és telefonméretben, a szerkesztőtől az üzenetig.

## Az építőre bízva

Pontos színek, kameraút, a dallam, a részecskék száma és az épületek részletessége.

## Külön jóváhagyást igényel

A webtárhely kiválasztása és a közzététel.
