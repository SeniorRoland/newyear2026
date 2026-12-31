# Újévi élő képeslap

Személyes linkkel küldhető, kb. másfél perces 3D tűzijáték Budapest fölött.

## Képeslap készítése

A szerkesztő csak a saját gépen fut, a nyilvános oldalon nincs rajta:

```sh
npm run szerkeszto
```

A „Link másolása” gomb a nyilvános oldalra mutató linket ad, ezt lehet elküldeni.
Ez elrejtés, nem védelem: a forráskód alapján más is összerakhat egy működő linket.

## Fejlesztés

```sh
npm install
npm run dev     # http://localhost:5227
npm test
npm run build
```

## Térkép

A házak alaprajza valódi: a `public/budapest.json` az OpenStreetMap adataiból készült
(© OpenStreetMap közreműködői, [ODbL](https://www.openstreetmap.org/copyright)). Csak akkor kell újra előállítani,
ha más területet vagy frissebb adatot szeretnél: a `tools/budapest.overpassql` lekérdezés eredményét
(pl. az [Overpass Turbo](https://overpass-turbo.eu/) oldalról, JSON-ként mentve) ez alakítja át:

```sh
node tools/build-map.mjs raw.json
```

## Országház-modell

[Hungarian Parliament Building WIP](https://sketchfab.com/3d-models/hungarian-parliament-building-wip-ec4f9f1cc8b1433498009fc7df151ecc),
készítette Ákos ([Yzahkin](https://sketchfab.com/Yzahkin)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Átalakítva: valós méretre igazítva, új színekkel és éjszakai díszvilágítással.

Az eredeti a `tools/models/` mappában van; a játék a belőle készült `public/parliament.bin` fájlt tölti be:

```sh
node tools/build-parliament.mjs
```

## Kiadás

A fejlesztés a `develop` ágon folyik, onnan semmi nem kerül ki automatikusan.
Kiadáskor a `develop` a `main` ágra mergelődik, és egy `vX.X.X` tag indítja a kiadást:

```sh
git switch main
git pull
git merge --no-ff develop -m "Kiadás: v1.0.0"
git tag -a v1.0.0 -m "v1.0.0"
git push origin main v1.0.0
git switch develop
```

A tag hatására a GitHub Actions teszteli és lefordítja a projektet, közzéteszi a GitHub Pages oldalon,
majd létrehozza a GitHub Release-t. Ha a tag nem a `main` ágon van, a folyamat hibával leáll.

Az első kiadásnál a `main` ág még nem létezik; ekkor az első két parancs helyett `git switch -c main develop` kell,
a merge pedig kimarad.
