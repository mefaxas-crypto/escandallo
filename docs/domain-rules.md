# Domain rules

Plain-language rules for how Escandallo calculates costs. Each rule has tests in
`test/` that name it (for example `R2: ...`). To change a rule, change this file
and its tests first, then the code.

## Ingredients and recipe lines

- **R1. Cost basis of an ingredient.** An ingredient bought by weight or volume
  costs its purchase price divided by its weight in grams (1 ml counts as 1 g).
  An ingredient bought by the unit (`un.`) costs its purchase price divided by
  the number of units. Example: 30 eggs for RD$180 cost RD$6 each.
- **R2. An ingredient bought by the unit is used by the unit.** In a recipe, the
  quantity of a `un.` ingredient is a count of units, whatever the pack size.
  Example: 2 eggs from a 30-pack at RD$6 each cost RD$12. Half an egg is allowed.
- **R3. Flag, don't block, old recipe lines.** Recipes saved before R2 stored a
  `un.` line as count x pack size (2 eggs from a 30-pack as 60). When the app
  loads them it divides by the pack size saved on the line, shows the line and
  the recipe as "Revisar", and keeps the corrected amount. Saving the recipe
  confirms it and removes the flag.
