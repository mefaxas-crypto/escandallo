# Domain rules

Plain-language rules for how Escandallo calculates costs. Money is in RD$.

How we work with this file:

1. To change how a number is calculated, change the rule here first.
2. Then write a test that names the rule (for example `R2: ...`) and watch it fail.
3. Then change the code until the test passes.

`npm test` checks that every rule here is named by at least one test, and that
every rule a test names is written here.

## Ingredients

- **R1. Units and cost basis.** Amounts are tracked in grams: 1 kg = 1000 g,
  1 lb = 453.592 g, 1 oz = 28.3495 g, and liquids count 1 ml as 1 g (1 l = 1000 g).
  An ingredient bought by weight or volume costs its purchase price divided by
  its grams. An ingredient bought by the unit (`un.`) costs its purchase price
  divided by the number of units. Example: 5 kg of flour for RD$250 costs
  RD$0.05 per gram; 30 eggs for RD$180 cost RD$6 each. A missing or unknown
  amount gives a cost of 0, never an error.
- **R2. An ingredient bought by the unit is used by the unit.** In a recipe, the
  quantity of a `un.` ingredient is a count of units, whatever the pack size.
  Example: 2 eggs from a 30-pack at RD$6 each cost RD$12. Half an egg is allowed.
- **R3. Flag, don't block, old recipe lines.** Recipes saved before R2 stored a
  `un.` line as count x pack size (2 eggs from a 30-pack as 60). When the app
  loads them it divides by the pack size saved on the line, shows the line and
  the recipe as "Revisar", and keeps the corrected amount. Saving the recipe
  confirms it and removes the flag. A line with a pack size of 1 is not
  changed by this, so it is not flagged.

## Recipes

- **R4. Raw material cost (Costo M.P.).** Each recipe line costs its amount times
  its cost per gram (or per unit, under R2). The recipe's raw material cost is
  the sum of its lines.
- **R5. Sub-recipes (productos internos).** A sub-recipe used as an ingredient
  costs its raw material cost divided by its yield in grams. A yield in `un.`
  is taken as the total amount of its ingredients. A missing yield gives 0.
- **R6. Inventory value.** One stock unit of an ingredient is worth its purchase
  cost divided by its purchase quantity. One stock unit of a sub-recipe is worth
  its raw material cost divided by its yield.
- **R7. Dish cost and suggested price.** Cost per portion (Costo P/P) is the raw
  material cost divided by the yield (a missing yield counts as 1). Contingency
  (Imprevistos, %) is added to the raw material cost to give the total cost. The
  suggested price is the total cost divided by the target food-cost %. An empty
  or invalid target counts as 100%.
- **R12. Each recipe keeps its own targets.** Imprevistos % and the target
  food-cost % are saved with each recipe or dish. Lists, badges and suggested
  prices use the recipe's own values, never what happens to be typed in the
  calculator. A recipe saved without them uses the defaults: 5% imprevistos and
  a 30% target. A target of 0, empty or invalid also uses the default.

- **R10. Recipes cost at today's price.** A recipe line always uses the
  ingredient's current cost, not the cost it had when the line was added. A
  sub-recipe line uses the sub-recipe's current cost, worked out the same way.
  Flag, don't block: if the ingredient was deleted, or its purchase unit changed
  between `un.` and weight/volume, the line keeps its saved cost and amount, and
  the line and the recipe are marked "Revisar".

## Importing data

- **R11. Imported prices.** An ingredient imported from MioBrain or SAP costs
  its price divided by the grams in one SAP unit (`g_per_unit`). It is named
  with its SAP description and coded with its SAP code. A price of 0
  or 1 counts as missing: the ingredient is still imported, costs 0, and is
  marked "Revisar". Amounts in imported recipes are net grams. A sub-recipe's
  yield is its `yield_g`. Example: TG Watercress Salad costs RD$68.38 per side
  with SAP prices of 22/11/26.

## Sales and reports

- **R8. ITBIS.** Tax is the price times the ITBIS % (18% by default). The invoice
  price is the price plus the tax. An empty or invalid % means no tax.
- **R9. Weekly cost of goods sold.** Cost of goods sold is opening inventory plus
  purchases minus closing inventory. Food-cost % is that divided by total sales;
  with no sales it is 0%.
