const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const Costing = require('../costing.js');

const close = (actual, expected, eps = 1e-9) =>
    assert.ok(Math.abs(actual - expected) < eps, `expected ${expected}, got ${actual}`);

describe('R1: unit conversions', () => {
    test('converts each unit to grams', () => {
        assert.equal(Costing.toGrams(2, 'kg'), 2000);
        assert.equal(Costing.toGrams(1, 'lb'), 453.592);
        assert.equal(Costing.toGrams(1, 'oz'), 28.3495);
        assert.equal(Costing.toGrams(500, 'g'), 500);
        assert.equal(Costing.toGrams(1.5, 'l'), 1500);
        assert.equal(Costing.toGrams(250, 'ml'), 250);
        assert.equal(Costing.toGrams(3, 'un.'), 3);
    });

    test('unknown or missing unit gives 0 grams', () => {
        assert.equal(Costing.toGrams(5, 'cup'), 0);
        assert.equal(Costing.toGrams(5, undefined), 0);
    });

    test('conversion table cannot be changed by callers', () => {
        assert.ok(Object.isFrozen(Costing.CONVERSIONS));
    });
});

describe('R1: cost per gram of a purchased ingredient', () => {
    test('kg purchase', () => {
        // 5 kg of flour for $250 -> $0.05/g
        close(Costing.calculateCostPerGram(5, 'kg', 250), 0.05);
    });

    test('lb purchase', () => {
        close(Costing.calculateCostPerGram(1, 'lb', 453.592), 1);
    });

    test('liters are treated as 1 g per ml', () => {
        close(Costing.calculateCostPerGram(2, 'l', 100), 0.05);
    });

    test("'un.' gives cost per unit", () => {
        // 30 eggs for $180 -> $6 each
        assert.equal(Costing.calculateCostPerGram(30, 'un.', 180), 6);
    });

    test("'un.' with no quantity counts as 1 unit", () => {
        assert.equal(Costing.calculateCostPerGram(0, 'un.', 50), 50);
    });

    test('zero quantity or unknown unit gives 0, not Infinity', () => {
        assert.equal(Costing.calculateCostPerGram(0, 'kg', 100), 0);
        assert.equal(Costing.calculateCostPerGram(3, 'cup', 100), 0);
    });
});

describe('R4: recipe lines', () => {
    const flour = { purchaseUnit: 'kg', purchaseQuantity: 5, costPerGram: 0.05 };

    test('converts the entered quantity to grams', () => {
        assert.equal(Costing.recipeLineGrams(flour, 0.25, 'kg'), 250);
        assert.equal(Costing.recipeLineGrams(flour, 2, 'oz'), 56.699);
    });

    test('line cost is grams x cost per gram', () => {
        close(Costing.lineCost({ grams: 250, costPerGram: 0.05 }), 12.5);
    });

    test('raw material cost sums all lines and handles a missing list', () => {
        const lines = [
            { grams: 250, costPerGram: 0.05 },
            { grams: 100, costPerGram: 0.2 },
        ];
        close(Costing.rawMaterialCost(lines), 32.5);
        assert.equal(Costing.rawMaterialCost(undefined), 0);
        assert.equal(Costing.rawMaterialCost([]), 0);
    });

    // R2: an ingredient bought by the unit is used by the unit.
    test("R2: 'un.' ingredient: the entered quantity is a count of units", () => {
        const eggs = { purchaseUnit: 'un.', purchaseQuantity: 30, costPerGram: 6 };
        // The unit select is ignored for 'un.' ingredients.
        assert.equal(Costing.recipeLineGrams(eggs, 2, 'un.'), 2);
        assert.equal(Costing.recipeLineGrams(eggs, 2, 'g'), 2);
    });

    test("R2: using 2 eggs from a 30-pack at RD$6 each costs RD$12", () => {
        const eggs = { purchaseUnit: 'un.', purchaseQuantity: 30, costPerGram: 6 };
        const grams = Costing.recipeLineGrams(eggs, 2, 'un.');
        assert.equal(Costing.lineCost({ grams, costPerGram: eggs.costPerGram }), 12);
    });

    test('R2: half an egg is allowed', () => {
        const eggs = { purchaseUnit: 'un.', purchaseQuantity: 30, costPerGram: 6 };
        assert.equal(Costing.lineCost({ grams: Costing.recipeLineGrams(eggs, 0.5, 'un.'), costPerGram: 6 }), 3);
    });

    test('isCountLine: only purchased ingredients bought in un. are counted', () => {
        assert.equal(Costing.isCountLine({ purchaseUnit: 'un.' }), true);
        assert.equal(Costing.isCountLine({ purchaseUnit: 'kg' }), false);
        assert.equal(Costing.isCountLine({ isRecipe: true, yieldUnit: 'un.' }), false);
        assert.equal(Costing.isCountLine(undefined), false);
    });
});

describe('R3: recipes saved before the un. fix', () => {
    // Old lines stored count x pack size: 2 eggs from a 30-pack were saved as 60.
    const oldEggLine = { id: 'egg', purchaseUnit: 'un.', purchaseQuantity: 30, costPerGram: 6, grams: 60 };
    const flourLine = { id: 'flour', purchaseUnit: 'kg', purchaseQuantity: 5, costPerGram: 0.05, grams: 250 };

    test('an old un. line is turned back into its count and flagged for review', () => {
        const recipe = Costing.upgradeRecipe({ name: 'Flan', ingredients: [oldEggLine, flourLine] });
        const egg = recipe.ingredients[0];
        assert.equal(egg.grams, 2);
        assert.equal(egg.countBased, true);
        assert.equal(egg.needsReview, true);
        assert.equal(recipe.needsReview, true);
        close(Costing.rawMaterialCost(recipe.ingredients), 12 + 12.5);
    });

    test('R3: a pack size of 1 changes nothing, so the line is not flagged', () => {
        const single = { id: 'romaine', purchaseUnit: 'un.', purchaseQuantity: 1, costPerGram: 255, grams: 0.25 };
        const recipe = Costing.upgradeRecipe({ ingredients: [single] });
        assert.equal(recipe.ingredients[0].grams, 0.25);
        assert.equal(recipe.ingredients[0].countBased, true);
        assert.equal(recipe.ingredients[0].needsReview, undefined);
        assert.equal(recipe.needsReview, false);
    });

    test('weight lines are left alone', () => {
        const recipe = Costing.upgradeRecipe({ ingredients: [flourLine] });
        assert.deepEqual(recipe.ingredients[0], flourLine);
        assert.equal(recipe.needsReview, false);
    });

    test('lines saved after the fix are not divided again', () => {
        const newEgg = { ...oldEggLine, grams: 2, countBased: true };
        const recipe = Costing.upgradeRecipe({ ingredients: [newEgg] });
        assert.equal(recipe.ingredients[0].grams, 2);
        assert.equal(recipe.needsReview, false);
    });

    test('the saved recipe object is not changed', () => {
        const saved = { ingredients: [{ ...oldEggLine }] };
        Costing.upgradeRecipe(saved);
        assert.equal(saved.ingredients[0].grams, 60);
    });

    test('a missing pack size counts as 1, and a missing list is fine', () => {
        const recipe = Costing.upgradeRecipe({ ingredients: [{ purchaseUnit: 'un.', grams: 3, costPerGram: 1 }] });
        assert.equal(recipe.ingredients[0].grams, 3);
        assert.deepEqual(Costing.upgradeRecipe({}).ingredients, []);
    });

    test('clearReviewFlags removes the flags once the recipe is saved', () => {
        const flagged = Costing.upgradeRecipe({ ingredients: [oldEggLine] });
        const cleared = Costing.clearReviewFlags(flagged);
        assert.equal(cleared.needsReview, undefined);
        assert.equal(cleared.ingredients[0].needsReview, undefined);
        assert.equal(cleared.ingredients[0].countBased, true);
        assert.equal(cleared.ingredients[0].grams, 2);
    });
});

describe("R10: recipes cost at today's price", () => {
    // Flour went from RD$0.05/g to RD$0.08/g after the recipe was saved.
    const flour = { id: 'flour', purchaseUnit: 'kg', purchaseQuantity: 5, costPerGram: 0.08, isRecipe: false };
    const eggs = { id: 'egg', purchaseUnit: 'un.', purchaseQuantity: 30, costPerGram: 7, isRecipe: false };
    const flourLine = { id: 'flour', purchaseUnit: 'kg', costPerGram: 0.05, grams: 250, isRecipe: false };
    const eggLine = { id: 'egg', purchaseUnit: 'un.', costPerGram: 6, grams: 2, countBased: true, isRecipe: false };

    test('R10: a line uses the current ingredient cost', () => {
        const [cake] = Costing.repriceRecipes([{ id: 'cake', ingredients: [flourLine, eggLine] }], [flour, eggs]);
        assert.equal(cake.ingredients[0].costPerGram, 0.08);
        assert.equal(cake.ingredients[1].costPerGram, 7);
        close(Costing.rawMaterialCost(cake.ingredients), 20 + 14);
        assert.equal(cake.needsReview, false);
    });

    test('R10: the saved recipes are not changed', () => {
        const saved = [{ id: 'cake', ingredients: [{ ...flourLine }] }];
        Costing.repriceRecipes(saved, [flour]);
        assert.equal(saved[0].ingredients[0].costPerGram, 0.05);
    });

    test('R10: a sub-recipe line uses the sub-recipe at current prices', () => {
        // Dough: 1000 g flour, yields 1 kg. At today's price it costs RD$0.08/g.
        const dough = { id: 'dough', yield: 1, yieldUnit: 'kg', ingredients: [{ ...flourLine, grams: 1000 }] };
        const doughLine = { id: 'dough', isRecipe: true, costPerGram: 0.05, grams: 500 };
        const pizza = { id: 'pizza', ingredients: [doughLine] };
        // Order should not matter: the dish can come before its sub-recipe.
        const priced = Costing.repriceRecipes([pizza, dough], [flour]);
        close(priced[0].ingredients[0].costPerGram, 0.08);
        close(Costing.rawMaterialCost(priced[0].ingredients), 40);
    });

    test('R10: a deleted ingredient keeps its saved cost and is flagged', () => {
        const [cake] = Costing.repriceRecipes([{ id: 'cake', ingredients: [flourLine, eggLine] }], [eggs]);
        assert.equal(cake.ingredients[0].costPerGram, 0.05);
        assert.equal(cake.ingredients[0].priceMissing, true);
        assert.equal(cake.ingredients[0].needsReview, true);
        assert.equal(cake.needsReview, true);
    });

    test('R10: a purchase unit switched between un. and weight is flagged', () => {
        const eggsByKg = { ...eggs, purchaseUnit: 'kg', costPerGram: 0.1 };
        const [cake] = Costing.repriceRecipes([{ id: 'cake', ingredients: [eggLine] }], [eggsByKg]);
        assert.equal(cake.ingredients[0].costPerGram, 6);
        assert.equal(cake.ingredients[0].unitChanged, true);
        assert.equal(cake.needsReview, true);
    });

    test('R10: a change between weight units is fine (lb to kg)', () => {
        const flourByLb = { ...flour, purchaseUnit: 'lb' };
        const [cake] = Costing.repriceRecipes([{ id: 'cake', ingredients: [flourLine] }], [flourByLb]);
        assert.equal(cake.ingredients[0].costPerGram, 0.08);
        assert.equal(cake.needsReview, false);
    });

    test('R10: a sub-recipe that uses itself does not loop forever', () => {
        const a = { id: 'a', yield: 1, yieldUnit: 'kg', ingredients: [{ id: 'b', isRecipe: true, costPerGram: 0.01, grams: 100 }] };
        const b = { id: 'b', yield: 1, yieldUnit: 'kg', ingredients: [{ id: 'a', isRecipe: true, costPerGram: 0.02, grams: 100 }] };
        const priced = Costing.repriceRecipes([a, b], []);
        assert.equal(priced.length, 2);
        assert.ok(priced.some(r => r.needsReview));
    });

    test('R10: old R3 review flags are kept', () => {
        const flagged = { id: 'cake', needsReview: true, ingredients: [{ ...eggLine, needsReview: true }] };
        const [cake] = Costing.repriceRecipes([flagged], [eggs]);
        assert.equal(cake.needsReview, true);
        assert.equal(cake.ingredients[0].needsReview, true);
    });

    test('R10: clearReviewFlags also drops the price flags', () => {
        const [cake] = Costing.repriceRecipes([{ id: 'cake', ingredients: [flourLine] }], []);
        const line = Costing.clearReviewFlags(cake).ingredients[0];
        assert.equal(line.priceMissing, undefined);
        assert.equal(line.needsReview, undefined);
    });
});

describe('R5: sub-recipe costs', () => {
    // A sauce: 1000 g tomato at $0.02/g + 100 g oil at $0.10/g = $30
    const sauceIngredients = [
        { grams: 1000, costPerGram: 0.02 },
        { grams: 100, costPerGram: 0.1 },
    ];

    test('yield by weight: cost / yield in grams', () => {
        const sauce = { yield: 1, yieldUnit: 'kg', ingredients: sauceIngredients };
        assert.equal(Costing.recipeYieldGrams(sauce), 1000);
        close(Costing.subRecipeCostPerGram(sauce), 0.03);
    });

    test('yield by volume: liters count as 1000 g', () => {
        const sauce = { yield: 1.5, yieldUnit: 'l', ingredients: sauceIngredients };
        close(Costing.subRecipeCostPerGram(sauce), 0.02);
    });

    test("yield in 'un.': cost / total ingredient grams", () => {
        const sauce = { yield: 10, yieldUnit: 'un.', ingredients: sauceIngredients };
        assert.equal(Costing.recipeYieldGrams(sauce), 1100);
        close(Costing.subRecipeCostPerGram(sauce), 30 / 1100);
    });

    test('missing yield unit or empty recipe gives 0', () => {
        assert.equal(Costing.subRecipeCostPerGram({ yield: 1, yieldUnit: '', ingredients: sauceIngredients }), 0);
        assert.equal(Costing.subRecipeCostPerGram({ yield: 1, yieldUnit: 'kg' }), 0);
        assert.equal(Costing.subRecipeCostPerGram({ yield: 0, yieldUnit: 'kg', ingredients: sauceIngredients }), 0);
    });

    test('a sub-recipe used inside a dish costs the right share', () => {
        const sauce = { yield: 1, yieldUnit: 'kg', ingredients: sauceIngredients };
        const sauceCpg = Costing.subRecipeCostPerGram(sauce);
        const dish = {
            yield: 1,
            ingredients: [
                { grams: Costing.toGrams(150, 'g'), costPerGram: sauceCpg }, // 150 g sauce = $4.50
                { grams: 200, costPerGram: 0.05 }, // pasta = $10
            ],
        };
        close(Costing.calculateRecipeMetrics(dish).costoMp, 14.5);
    });

    test('sub-recipe of a sub-recipe', () => {
        const base = { yield: 500, yieldUnit: 'g', ingredients: [{ grams: 500, costPerGram: 0.04 }] }; // $20
        const mid = {
            yield: 1, yieldUnit: 'kg',
            ingredients: [
                { grams: 250, costPerGram: Costing.subRecipeCostPerGram(base) }, // $10
                { grams: 750, costPerGram: 0.02 }, // $15
            ],
        };
        close(Costing.subRecipeCostPerGram(mid), 0.025);
    });
});

describe('R6: inventory cost per stock unit', () => {
    test('ingredient: purchase cost / purchase quantity', () => {
        assert.equal(Costing.costPerStockUnit({ purchaseCost: 250, purchaseQuantity: 5 }), 50);
    });

    test('sub-recipe: total cost / yield', () => {
        const item = { isRecipe: true, yield: 4, ingredients: [{ grams: 1000, costPerGram: 0.02 }] };
        assert.equal(Costing.costPerStockUnit(item), 5);
    });
});

describe('R7: recipe metrics', () => {
    // $40 of ingredients, 4 portions
    const dish = { yield: 4, ingredients: [{ grams: 800, costPerGram: 0.05 }] };

    test('uses the app defaults (5% imprevistos, 30% cost)', () => {
        const m = Costing.calculateRecipeMetrics(dish, { imprevistosPercent: '5', costPercent: '30' });
        close(m.costoMp, 40);
        close(m.costoPp, 10);
        close(m.imprevistosValue, 2);
        close(m.totalCosto, 42);
        assert.equal(m.costPercent, 30);
        close(m.precioSugerido, 140);
    });

    test('missing yield counts as 1 portion', () => {
        const m = Costing.calculateRecipeMetrics({ ingredients: dish.ingredients });
        close(m.costoPp, 40);
    });

    test('empty or invalid cost % falls back to 100%', () => {
        for (const costPercent of ['', '0', 'abc', undefined]) {
            const m = Costing.calculateRecipeMetrics(dish, { costPercent });
            assert.equal(m.costPercent, 100);
            close(m.precioSugerido, 40);
        }
    });

    test('empty recipe costs nothing', () => {
        const m = Costing.calculateRecipeMetrics({}, { imprevistosPercent: 5, costPercent: 30 });
        assert.equal(m.totalCosto, 0);
        assert.equal(m.precioSugerido, 0);
    });
});

describe('R12: each recipe keeps its own targets', () => {
    test('R12: defaults are 5% imprevistos and a 30% target', () => {
        assert.deepEqual(Costing.DEFAULT_SETTINGS, { imprevistosPercent: 5, costPercent: 30 });
        assert.ok(Object.isFrozen(Costing.DEFAULT_SETTINGS));
    });

    test('R12: a recipe without saved values uses the defaults', () => {
        assert.deepEqual(Costing.recipeSettings({ name: 'old dish' }), { imprevistosPercent: 5, costPercent: 30 });
    });

    test('R12: saved values win', () => {
        assert.deepEqual(Costing.recipeSettings({ imprevistosPercent: 8, costPercent: 25 }),
            { imprevistosPercent: 8, costPercent: 25 });
    });

    test('R12: 0% imprevistos is a real choice, but a 0% target is not', () => {
        assert.deepEqual(Costing.recipeSettings({ imprevistosPercent: 0, costPercent: 0 }),
            { imprevistosPercent: 0, costPercent: 30 });
    });

    test('R12: empty, negative or invalid values use the defaults', () => {
        assert.deepEqual(Costing.recipeSettings({ imprevistosPercent: '', costPercent: 'abc' }),
            { imprevistosPercent: 5, costPercent: 30 });
        assert.deepEqual(Costing.recipeSettings({ imprevistosPercent: -2, costPercent: -10 }),
            { imprevistosPercent: 5, costPercent: 30 });
    });

    test('R12: numbers typed as text are accepted', () => {
        assert.deepEqual(Costing.recipeSettings({ imprevistosPercent: '3', costPercent: '28.5' }),
            { imprevistosPercent: 3, costPercent: 28.5 });
    });

    test('R12: the suggested price uses the dish\'s own target', () => {
        // RD$68.38 raw cost, no imprevistos, 20% target -> RD$341.90
        const dish = { yield: 1, imprevistosPercent: 0, costPercent: 20, ingredients: [{ grams: 1, costPerGram: 68.38 }] };
        const m = Costing.calculateRecipeMetrics(dish, Costing.recipeSettings(dish));
        close(m.precioSugerido, 341.9);
    });
});

describe('R8: ITBIS', () => {
    test('18% on the suggested price', () => {
        const { tax, precioFactura } = Costing.calculateItbis(140, '18');
        close(tax, 25.2);
        close(precioFactura, 165.2);
    });

    test('accepts numbers as well as input strings', () => {
        close(Costing.calculateItbis(100, 18).tax, 18);
    });

    test('empty or invalid percentage means no tax', () => {
        for (const pct of ['', 'abc', undefined]) {
            const { tax, precioFactura } = Costing.calculateItbis(100, pct);
            assert.equal(tax, 0);
            assert.equal(precioFactura, 100);
        }
    });

    test('full flow: ingredients to invoice price', () => {
        const dish = { yield: 1, ingredients: [{ grams: 300, costPerGram: 0.1 }] }; // $30
        const { precioSugerido } = Costing.calculateRecipeMetrics(dish, { imprevistosPercent: 0, costPercent: 30 });
        close(precioSugerido, 100);
        close(Costing.calculateItbis(precioSugerido, 18).precioFactura, 118);
    });
});

describe('R9: weekly cost of goods sold', () => {
    test('initial + purchases - final, as % of sales', () => {
        const r = Costing.calculateCogs({ initialInventory: 1000, purchases: 500, finalInventory: 700, totalSales: 2500 });
        assert.equal(r.cogs, 800);
        close(r.costPercent, 32);
    });

    test('no sales gives 0%', () => {
        assert.equal(Costing.calculateCogs({ initialInventory: 1, purchases: 1, finalInventory: 0, totalSales: 0 }).costPercent, 0);
    });
});
