/*
 * Costing logic for Escandallo: unit conversions, cost per gram,
 * sub-recipe costs, recipe metrics and ITBIS.
 *
 * Pure functions only (no DOM, no Firebase), so they can be tested in Node.
 * Loaded in the browser as a classic <script>, which exposes window.Costing.
 * A classic script (not an ES module) keeps index.html working when it is
 * opened straight from disk, where browsers block relative module imports.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    } else {
        root.Costing = api;
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // Grams per unit. Liquids assume a density of 1 (1 ml = 1 g).
    // 'un.' (units) is 1 so callers that multiply by it keep the count as is.
    const CONVERSIONS = Object.freeze({ g: 1, kg: 1000, lb: 453.592, oz: 28.3495, l: 1000, ml: 1, 'un.': 1 });

    // Units whose yield can be turned into grams directly.
    const WEIGHT_VOLUME_UNITS = ['l', 'ml', 'kg', 'lb', 'oz', 'g'];

    /** Quantity in `unit` converted to grams. Unknown units give 0. */
    function toGrams(quantity, unit) {
        return quantity * (CONVERSIONS[unit] || 0);
    }

    /**
     * Cost per gram of a purchased ingredient.
     * For 'un.' this is the cost per unit (cost / number of units), not per gram.
     */
    function calculateCostPerGram(quantity, unit, cost) {
        if (unit === 'un.') {
            const totalUnits = quantity || 1;
            return cost / totalUnits;
        }
        const totalGrams = toGrams(quantity, unit);
        return totalGrams > 0 ? cost / totalGrams : 0;
    }

    /**
     * True for a recipe line (or ingredient) bought by the unit, such as eggs.
     * Its `grams` field holds a count of units, and its costPerGram is the cost per unit.
     * Sub-recipes are never count lines, even when they yield 'un.'.
     */
    function isCountLine(item) {
        return !!item && !item.isRecipe && item.purchaseUnit === 'un.';
    }

    /**
     * Amount added to a recipe when the user enters `quantity` of `unit`
     * for `ingredient`. Rule R2: an ingredient bought in 'un.' is used by the
     * unit, so 2 eggs is 2, whatever the pack size. Everything else is grams.
     */
    function recipeLineGrams(ingredient, quantity, unit) {
        if (isCountLine(ingredient)) {
            return quantity;
        }
        return toGrams(quantity, unit);
    }

    /**
     * Rule R3: recipes saved before the R2 fix stored count x pack size for
     * 'un.' lines (2 eggs from a 30-pack as 60). Each line still carries the
     * pack size it was multiplied by, so divide it back, mark the line
     * countBased, and flag it for review rather than change it silently.
     * Returns a new recipe; the one passed in is not changed.
     */
    function upgradeRecipe(recipe) {
        let needsReview = false;
        const ingredients = (recipe.ingredients || []).map(line => {
            if (!isCountLine(line) || line.countBased) return line;
            const packSize = line.purchaseQuantity || 1;
            // A pack size of 1 leaves the amount as it was, so there is nothing to review.
            if (packSize === 1) return { ...line, countBased: true };
            needsReview = true;
            return { ...line, grams: line.grams / packSize, countBased: true, needsReview: true };
        });
        return { ...recipe, ingredients, needsReview };
    }

    /** Copy of a recipe with the R3 and R10 review flags removed, for saving once checked. */
    function clearReviewFlags(recipe) {
        const { needsReview, ...rest } = recipe;
        return {
            ...rest,
            ingredients: (recipe.ingredients || []).map(line => {
                const { needsReview: lineFlag, priceMissing, unitChanged, circular, ...cleanLine } = line;
                return cleanLine;
            }),
        };
    }

    /**
     * Rule R10: recipes cost at today's price. Returns copies of `recipes`
     * whose lines carry the current cost per gram (or per unit) of their
     * ingredient or sub-recipe. Lines that can't be priced keep their saved
     * cost and are flagged: priceMissing (ingredient deleted), unitChanged
     * (bought by the unit before, by weight now, or the reverse) or circular
     * (a sub-recipe that ends up using itself).
     */
    function repriceRecipes(recipes, ingredients) {
        const ingredientsById = new Map((ingredients || []).map(ing => [ing.id, ing]));
        const recipesById = new Map((recipes || []).map(r => [r.id, r]));
        const priced = new Map();
        const inProgress = new Set();

        function priceLine(line) {
            const asRecipe = line.isRecipe !== false && recipesById.has(line.id);
            if (asRecipe) {
                if (inProgress.has(line.id)) {
                    return { ...line, circular: true, needsReview: true };
                }
                const sub = priceRecipe(recipesById.get(line.id));
                return { ...line, costPerGram: subRecipeCostPerGram(sub) };
            }
            const current = ingredientsById.get(line.id);
            if (!current) {
                return { ...line, priceMissing: true, needsReview: true };
            }
            if (isCountLine(current) !== isCountLine(line)) {
                return { ...line, unitChanged: true, needsReview: true };
            }
            return { ...line, costPerGram: current.costPerGram };
        }

        function priceRecipe(recipe) {
            if (priced.has(recipe.id)) return priced.get(recipe.id);
            inProgress.add(recipe.id);
            const lines = (recipe.ingredients || []).map(priceLine);
            inProgress.delete(recipe.id);
            const result = {
                ...recipe,
                ingredients: lines,
                needsReview: !!recipe.needsReview || lines.some(l => l.needsReview),
            };
            priced.set(recipe.id, result);
            return result;
        }

        return (recipes || []).map(priceRecipe);
    }

    /** Cost of one recipe line (grams x cost per gram). */
    function lineCost(item) {
        return item.grams * item.costPerGram;
    }

    /** Sum of all recipe line costs (Costo M.P.). */
    function rawMaterialCost(ingredients) {
        return (ingredients || []).reduce((acc, item) => acc + lineCost(item), 0);
    }

    /**
     * Total grams a recipe yields. For weight/volume yields this is the
     * yield converted to grams; for 'un.' it is the sum of the ingredient grams.
     */
    function recipeYieldGrams(recipe) {
        const ingredients = recipe.ingredients || [];
        if (WEIGHT_VOLUME_UNITS.includes(recipe.yieldUnit)) {
            return recipe.yield * (CONVERSIONS[recipe.yieldUnit] || 0);
        }
        if (recipe.yieldUnit === 'un.') {
            return ingredients.reduce((acc, item) => acc + item.grams, 0);
        }
        return 0;
    }

    /** Cost per gram of a sub-recipe (internal product) used as an ingredient. */
    function subRecipeCostPerGram(recipe) {
        const totalGrams = recipeYieldGrams(recipe);
        return totalGrams > 0 ? rawMaterialCost(recipe.ingredients) / totalGrams : 0;
    }

    /**
     * Cost per stock unit, used for inventory value.
     * Sub-recipes: total cost / yield. Ingredients: purchase cost / purchase quantity.
     */
    function costPerStockUnit(item) {
        if (item.isRecipe) {
            return rawMaterialCost(item.ingredients) / (item.yield || 1);
        }
        return item.purchaseCost / (item.purchaseQuantity || 1);
    }

    // R12: targets a recipe uses when it has none saved.
    const DEFAULT_SETTINGS = Object.freeze({ imprevistosPercent: 5, costPercent: 30 });

    /**
     * R12: the imprevistos % and target food-cost % saved with a recipe,
     * falling back to DEFAULT_SETTINGS for missing, empty, negative or invalid
     * values. 0% imprevistos is allowed; a 0% target is not.
     */
    function recipeSettings(recipe) {
        const r = recipe || {};
        const imp = parseFloat(r.imprevistosPercent);
        const cost = parseFloat(r.costPercent);
        return {
            imprevistosPercent: imp >= 0 ? imp : DEFAULT_SETTINGS.imprevistosPercent,
            costPercent: cost > 0 ? cost : DEFAULT_SETTINGS.costPercent,
        };
    }

    /**
     * Recipe cost summary.
     * settings.imprevistosPercent: contingency % added to raw cost (default 0).
     * settings.costPercent: target food-cost %, used for the suggested price.
     *   Empty, 0 or invalid values fall back to 100, as the app does today.
     */
    function calculateRecipeMetrics(recipe, settings) {
        const opts = settings || {};
        const yieldVal = recipe.yield || 1;
        const costoMp = rawMaterialCost(recipe.ingredients);
        const costoPp = yieldVal > 0 ? costoMp / yieldVal : 0;
        const imprevistosPercent = parseFloat(opts.imprevistosPercent) || 0;
        const imprevistosValue = costoMp * (imprevistosPercent / 100);
        const totalCosto = costoMp + imprevistosValue;

        const costPercentVal = parseFloat(opts.costPercent) || 100;
        const precioSugerido = costPercentVal > 0 ? (totalCosto / (costPercentVal / 100)) : 0;

        return { costoMp, costoPp, imprevistosValue, totalCosto, costPercent: costPercentVal, precioSugerido };
    }

    /**
     * ITBIS on a price and the resulting invoice price.
     * Empty or invalid tax percentages count as 0.
     */
    function calculateItbis(price, taxPercent) {
        const tax = price * (parseFloat(taxPercent) / 100 || 0);
        return { tax, precioFactura: price + tax };
    }

    /** Cost of goods sold and food-cost % for a period. */
    function calculateCogs({ initialInventory, purchases, finalInventory, totalSales }) {
        const cogs = initialInventory + purchases - finalInventory;
        const costPercent = totalSales > 0 ? (cogs / totalSales) * 100 : 0;
        return { cogs, costPercent };
    }

    return {
        CONVERSIONS,
        WEIGHT_VOLUME_UNITS,
        toGrams,
        calculateCostPerGram,
        isCountLine,
        recipeLineGrams,
        upgradeRecipe,
        clearReviewFlags,
        repriceRecipes,
        lineCost,
        rawMaterialCost,
        recipeYieldGrams,
        subRecipeCostPerGram,
        costPerStockUnit,
        DEFAULT_SETTINGS,
        recipeSettings,
        calculateRecipeMetrics,
        calculateItbis,
        calculateCogs,
    };
});
