# Rehab

Enkel treningsapp for rehabilitering etter prolaps. PWA for iPhone. All data lagres lokalt på telefonen.

## Endre øvelser

Alt ligger i `src/exercises.js`: øvelser, reps, set, sider, hold-tid, pauser og ukemål.

## Utvikling

```bash
npm install
npm run dev      # lokal server
npm test         # tester doseringsreglene
npm run build    # bygger til dist/
```

## Publisering (GitHub Pages)

1. Push koden til `main` på GitHub.
2. På GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Gå til fanen **Actions** og vent til «Publiser til GitHub Pages» er grønn (ca. 1 min).
4. Appen ligger på `https://<brukernavn>.github.io/<repo-navn>/`.

## Legg på Hjem-skjermen (iPhone)

1. Åpne adressen i **Safari**.
2. Trykk **Del**-knappen → **Legg til på Hjem-skjerm**.
3. Åpne appen fra ikonet. Etter første åpning virker den uten nett.
