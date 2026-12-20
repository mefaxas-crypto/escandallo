# Parking lot

Good ideas that are not being built yet. Nothing here gets built until it is
pulled into a slice. When an idea is pulled in, move it to the slice and remove
it from this list. Add new ideas at the bottom of the right section.

## Next slices (from the XP plan)

- **Save cost % and imprevistos with each dish.** The recipe and dish lists use
  whatever is typed in the calculator boxes at that moment.
- **Purchase log and two cost tracks.** Record each delivery; latest delivery
  cost for recipes and menus, blended average cost for inventory value.
- **Margin engine.** Margin in RD$ per dish, a flag when a dish is over the
  target food-cost %, and menu food cost weighted by what actually sells.
- **Variance analysis with tests.** Move it out of `index.html`, include
  purchases, and link inventory counts by id instead of by total value.

## Data feeds (Mikey, 2026-12-20)

- **Weekly ingredient costs from SAP.** Once a week, pull the updated price list
  from SAP and update every ingredient's cost. With R10, every recipe and dish
  then reprices on its own. `importer.js` (R11) already maps SAP code, price
  and grams per SAP unit, so this builds on it.
- **Weekly dishes sold from Oracle Simphony.** Once a week, pull how many of
  each dish were sold, to feed the sales-weighted food cost (margin engine) and
  the variance analysis.

## Later

- Mark dishes as side or main. TG Watercress Salad is a side; the app has no
  way to tell them apart yet (Mikey, 2026-12-20).
- Menu prices in USD as well as RD$, with an exchange rate set once.

- Densities for liquids (oil, honey) instead of 1 ml = 1 g.
- Waste and trim yield per ingredient (merma).
- Sub-recipes with a yield in `un.` add egg counts and grams together (R5).
- Suppliers and price comparison.
- Fix the broken header logo; confirm RD$ as the currency label.
- Offline use in the kitchen.
