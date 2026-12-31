# Újévi élő képeslap – terv

Dátum: 2026-12-31. Állapot: jóváhagyásra vár.

A **[döntés]** jelölés a megrendelő választása, a **[javaslat]** a tervező javaslata, amely még módosítható.

## Cél

Realisztikus hangulatú 3D szilveszteri játék, amely élő képeslapként küldhető **[döntés]**. A címzett megnyit egy linket, pár percig tűzijátékozik Budapest fölött, és a végén megkapja a feladó személyes üzenetét.

**Siker:** a címzett magyarázat nélkül végigjut rajta, és az üzenet a csúcspont.

## Keretek

- Legfeljebb 5–10 perc **[döntés]**, a tervezett hossz kb. 5 perc **[javaslat]**.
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

1. **Boríték (kb. 10 mp):** „Kedves [név], képeslapod érkezett!” A koppintás nyitja ki, és ez indítja a hangot is.
2. **Érkezés (kb. 30 mp):** a kamera beúszik a havas, éjszakai Duna-part fölött, a Parlamenttel és a Lánchíddal.
3. **Játék (legfeljebb 3,5 perc):** a rakéta oda száll, ahová a címzett koppint. Három típus van: gömb, aranyeső, csillagszóró. A kilövések sorban életre keltik a várost: ablakok, hídfények, tömeg.
   - Kb. 25 kilövés vagy 3,5 perc után magától indul a finálé.
   - Egy perc után megjelenik az „Ugrás a fináléhoz” gomb.
   - Ha a címzett 8 másodpercig nem koppint, magától is indul egy-egy rakéta.
4. **Finálé (kb. 1 perc):** 10 másodperces visszaszámlálás, nagy tűzijáték, majd a szikrákból kirajzolódó 2027. Utána ragyogó, jól olvasható szövegként megjelenik az üzenet és az aláírás.
5. **Utána:** „Finálé újra”, „Szabad tűzijáték” és „Saját képeslap készítése”.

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
