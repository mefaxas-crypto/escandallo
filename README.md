# Escandallo

This repository contains the original static web app for calculating recipe costs.

## Usage

Open `index.html` in your browser. No build step or server is required.

## Deployment

Every push to `main` publishes `index.html` and the browser `.js` files beside it to GitHub Pages through
`.github/workflows/deploy.yml`. One-time setup: in the repository's
Settings > Pages, set Source to "GitHub Actions". If sign-in fails on the
live site, add `mefaxas-crypto.github.io` to Firebase Console >
Authentication > Settings > Authorized domains.
