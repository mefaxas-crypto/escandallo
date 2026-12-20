/*
 * Turns a MioBrain export (dishes, sub-recipes and SAP-priced ingredients)
 * into Escandallo's own ingredients, recipes and menus (rule R11).
 *
 * Pure functions only, like costing.js: tested in Node, loaded in the
 * browser as a classic <script> that exposes window.Importer.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    } else {
        root.Importer = api;
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const GRAMS_PER_LB = 453.592;

    function slug(text) {
        return String(text)
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }

    /** R11: price 0 or 1 (or not a number) means the price is missing. */
    function isMissingPrice(price) {
        return !(price > 1);
    }

    function toIngredient(src, warnings) {
        const missing = isMissingPrice(src.price_dop);
        // One SAP unit of exactly 1 lb reads better as lb; anything else is kept in grams.
        const byPound = Math.abs(src.g_per_unit - GRAMS_PER_LB) < 1e-6;
        // Ingredients carry their SAP name, as in SAP and the old Escandallo data.
        const name = src.sap_description || src.name;
        const ingredient = {
            id: String(src.sap_code),
            name,
            materialCode: String(src.sap_code),
            mioBrainName: src.name,
            purchaseQuantity: byPound ? 1 : src.g_per_unit,
            purchaseUnit: byPound ? 'lb' : 'g',
            purchaseCost: missing ? 0 : src.price_dop,
            costPerGram: missing || !(src.g_per_unit > 0) ? 0 : src.price_dop / src.g_per_unit,
            currentStock: 0,
            parStock: 0,
        };
        if (missing) {
            ingredient.needsReview = true;
            warnings.push({ ingredient: name, problem: 'price missing (0 or 1)' });
        }
        return ingredient;
    }

    /**
     * fromMioBrain(exportJson, { menuName }) returns
     * { ingredients, recipes, menus, warnings }, ready to save in Firestore.
     * Recipes are listed sub-recipes first. Line costs are filled in by
     * Costing.repriceRecipes (R10), so they are left at the current price here.
     */
    function fromMioBrain(data, options) {
        const opts = options || {};
        const warnings = [];
        const ingredients = (data.ingredients || []).map(src => toIngredient(src, warnings));
        // Recipe lines in the export name ingredients by their MioBrain name.
        const ingredientByName = new Map(ingredients.map(i => [i.mioBrainName, i]));
        const subIdByName = new Map((data.subrecipes || []).map(s => [s.name, slug(s.name)]));
        let lineId = 1;

        function toLines(lines, owner) {
            const out = [];
            for (const line of lines || []) {
                if (line.subrecipe) {
                    const id = subIdByName.get(line.subrecipe);
                    if (!id) {
                        warnings.push({ recipe: owner, subrecipe: line.subrecipe, problem: 'unknown sub-recipe, line skipped' });
                        continue;
                    }
                    const sub = data.subrecipes.find(s => s.name === line.subrecipe);
                    out.push({
                        id, name: line.subrecipe, materialCode: 'N/A', isRecipe: true,
                        costPerGram: 0, grams: line.g, yield: sub.yield_g, yieldUnit: 'g',
                        note: line.note || '', recipeIngredientId: lineId++,
                    });
                    continue;
                }
                const ing = ingredientByName.get(line.ingredient);
                if (!ing) {
                    warnings.push({ recipe: owner, ingredient: line.ingredient, problem: 'unknown ingredient, line skipped' });
                    continue;
                }
                const { currentStock, parStock, needsReview, ...copy } = ing;
                out.push({ ...copy, isRecipe: false, grams: line.g, note: line.note || '', recipeIngredientId: lineId++ });
            }
            return out;
        }

        const menuName = opts.menuName || 'Menú';
        const menus = [{ id: 'menu-' + slug(menuName), name: menuName }];

        const subRecipes = (data.subrecipes || []).map(s => ({
            id: subIdByName.get(s.name), name: s.name, yield: s.yield_g, yieldUnit: 'g',
            isFinalDish: false, menuId: null, ingredients: toLines(s.lines, s.name),
            currentStock: 0, parStock: 0,
        }));
        const dishes = (data.dishes || []).map(d => ({
            id: slug((d.outlet ? d.outlet + ' ' : '') + d.dish), name: d.dish, yield: 1, yieldUnit: 'un.',
            isFinalDish: true, menuId: menus[0].id, ingredients: toLines(d.lines, d.dish),
            currentStock: 0, parStock: 0,
        }));

        return { ingredients, recipes: [...subRecipes, ...dishes], menus, warnings };
    }

    return { fromMioBrain, isMissingPrice };
});
