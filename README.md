# Escandallo

This repository contains the original static web app for calculating recipe costs.

## Usage

Open `index.html` in your browser. No build step or server is required.

## Costing logic and tests

The costing calculations (unit conversions, cost per gram, sub-recipe costs,
recipe metrics, ITBIS and weekly cost of goods sold) live in `costing.js`,
which `index.html` loads as a plain script. Run the tests with Node 18+:

```
npm test
```
