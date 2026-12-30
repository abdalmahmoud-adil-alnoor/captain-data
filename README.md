# Captain Data

Captain Data is an Arabic Fantasy Premier League analytics platform by Abdalmahmoud Adil Alnoor. It turns live game data into clear decisions before the deadline: market movement, expected points, captain ranking, fixtures, price radar, league reports, squad analysis and a transfer simulator.

Live site: https://abdalmahmoud-adil-alnoor.github.io/captain-data/

Portfolio: https://abdalmahmoud-adil.pages.dev

## Features

- Live deadline countdown and market signals
- Calibrated expected points model with realistic probability caps
- Captain matrix combining expected points, haul probability and ownership
- Squad pitch and analysis by Team ID
- Live fixtures with automatic refresh
- Price and demand radar
- Mini league reports
- Transfer simulator and hit calculator

## Model note

Expected points are estimates, not promises. Haul and attacking return probabilities are capped at realistic levels because even elite assets blank often. The model combines official expected points when available, points per game, form, fixture difficulty, minutes share and chance of playing.

## Run locally

```bash
npm ci
npm test
npm run dev
```

## Build

```bash
npm run build
```

GitHub Pages deployment runs from the workflow in `.github/workflows/deploy.yml` on pushes to `main`.

## Disclaimer

Captain Data is an independent fan analytics project. It is not affiliated with, endorsed by, or connected to the Premier League or Fantasy Premier League.

## License

MIT. Copyright Abdalmahmoud Adil Alnoor Suliman. See `LICENSE`.
