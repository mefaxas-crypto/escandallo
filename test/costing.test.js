const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const Costing = require('../costing.js');

const close = (actual, expected, eps = 1e-9) =>
    assert.ok(Math.abs(actual - expected) < eps, `expected ${expected}, got ${actual}`);

describe('unit conversions', () => {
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

describe('cost per gram of a purchased ingredient', () => {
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

describe('recipe lines', () => {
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

    test("'un.' ingredient: current behaviour multiplies by the pack size", () => {
        const eggs = { purchaseUnit: 'un.', purchaseQuantity: 30, costPerGram: 6 };
        // The unit select is ignored for 'un.' ingredients.
        assert.equal(Costing.recipeLineGrams(eggs, 2, 'g'), 60);
    });

    test("'un.' ingredient: using 2 eggs should cost 2 eggs", {
        todo: 'Known bug: 2 eggs from a 30-pack at $6 each cost $360 instead of $12',
    }, () => {
        const eggs = { purchaseUnit: 'un.', purchaseQuantity: 30, costPerGram: 6 };
        const grams = Costing.recipeLineGrams(eggs, 2, 'g');
        assert.equal(Costing.lineCost({ grams, costPerGram: eggs.costPerGram }), 12);
    });
});

describe('sub-recipe costs', () => {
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

describe('inventory cost per stock unit', () => {
    test('ingredient: purchase cost / purchase quantity', () => {
        assert.equal(Costing.costPerStockUnit({ purchaseCost: 250, purchaseQuantity: 5 }), 50);
    });

    test('sub-recipe: total cost / yield', () => {
        const item = { isRecipe: true, yield: 4, ingredients: [{ grams: 1000, costPerGram: 0.02 }] };
        assert.equal(Costing.costPerStockUnit(item), 5);
    });
});

describe('recipe metrics', () => {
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

describe('ITBIS', () => {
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

describe('weekly cost of goods sold', () => {
    test('initial + purchases - final, as % of sales', () => {
        const r = Costing.calculateCogs({ initialInventory: 1000, purchases: 500, finalInventory: 700, totalSales: 2500 });
        assert.equal(r.cogs, 800);
        close(r.costPercent, 32);
    });

    test('no sales gives 0%', () => {
        assert.equal(Costing.calculateCogs({ initialInventory: 1, purchases: 1, finalInventory: 0, totalSales: 0 }).costPercent, 0);
    });
});
