# Escandallo

This repository contains the original static web app for calculating recipe costs.

## Usage

Open `index.html` in your browser. No build step or server is required.

<<<<<<< main
## Deployment

Every push to `main` publishes `index.html` and the browser `.js` files beside it to GitHub Pages through
`.github/workflows/deploy.yml`. One-time setup: in the repository's
Settings > Pages, set Source to "GitHub Actions". If sign-in fails on the
live site, add `mefaxas-crypto.github.io` to Firebase Console >
Authentication > Settings > Authorized domains.

## Costing logic and tests

The costing calculations (unit conversions, cost per gram, sub-recipe costs,
recipe metrics, ITBIS and weekly cost of goods sold) live in `costing.js`,
which `index.html` loads as a plain script. Run the tests with Node 18+:

```
npm test
=======
## Login and access

The app requires a real login (Google or email + password). Only accounts listed in the
Firestore collection `allowedUsers` can read or change data; `firestore.rules` enforces this.

### One-time setup (Firebase console, project `recetario-bamboo-mf`)

1. **Authentication > Sign-in method**: enable **Google** and **Email/Password**.
2. **Authentication > Settings > Authorized domains**: make sure the domain the app is served
   from is listed (for GitHub Pages: `mefaxas-crypto.github.io`).
3. Open the app and sign in. You will see "Acceso pendiente" with your UID. Copy it.
4. **Firestore > Data**: create collection `allowedUsers`, add a document whose ID is that UID
   (any field, e.g. `name: "Mikey"`). Reload the app.
5. Publish the rules: paste `firestore.rules` into **Firestore > Rules** and click Publish,
   or run `firebase deploy --only firestore:rules`.
6. **Authentication > Sign-in method**: disable **Anonymous**.

To give someone else access, have them sign in once, then add a document with their UID to
`allowedUsers`. Delete the document to remove access. Email/password accounts are created in
**Authentication > Users > Add user**.

### Testing the rules locally

```
firebase emulators:start --only firestore
>>>>>>> pr8
```
