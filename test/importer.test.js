const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const Costing = require('../costing.js');
const Importer = require('../importer.js');
const salad = require('./fixtures/tg-watercress-salad.json');

const close = (actual, expected, eps = 0.005) =>
    assert.ok(Math.abs(actual - expected) < eps, `expected ${expected}, got ${actual}`);

describe('R11: importing the MioBrain export', () => {
    const data = Importer.fromMioBrain(salad, { menuName: 'TG' });
    const priced = Costing.repriceRecipes(data.recipes, data.ingredients);
    const byName = name => priced.find(r => r.name === name);
    const batchCost = r => Costing.rawMaterialCost(r.ingredients);

    test('R11: imports every ingredient with its SAP code and price per gram', () => {
        assert.equal(data.ingredients.length, 13);
        const arugula = data.ingredients.find(i => i.id === '1000103');
        assert.equal(arugula.materialCode, '1000103');
        close(arugula.costPerGram, 1122 / 680.39, 1e-9);
    });

    test('R11: ingredients are named with the SAP description, in recipes too', () => {
        assert.equal(data.ingredients.find(i => i.id === '1000103').name, 'ARUGULA BABY 1.5LB');
        const dish = data.recipes.find(r => r.isFinalDish);
        assert.deepEqual(dish.ingredients.map(l => l.name),
            ['ARUGULA BABY 1.5LB', 'LECHUGA RADICCIO', 'Slow-Roasted Bugalú', 'Sherry Vinaigrette']);
    });

    test('R11: a SAP unit of exactly 1 lb is kept as lb', () => {
        const radicchio = data.ingredients.find(i => i.id === '1001453');
        assert.equal(radicchio.purchaseUnit, 'lb');
        assert.equal(radicchio.purchaseQuantity, 1);
        assert.equal(radicchio.purchaseCost, 450);
    });

    test('R11: Slow-Roasted Bugalú costs RD$116.69 per 550 g batch', () => {
        const r = byName('Slow-Roasted Bugalú');
        assert.equal(r.yield, 550);
        assert.equal(r.yieldUnit, 'g');
        assert.equal(r.isFinalDish, false);
        close(batchCost(r), 116.69);
    });

    test('R11: Sherry Vinaigrette costs RD$144.04 per 509 g batch', () => {
        close(batchCost(byName('Sherry Vinaigrette')), 144.04);
    });

    test('R11: TG Watercress Salad costs RD$68.38 per side', () => {
        const dish = byName('Watercress Salad');
        assert.equal(dish.isFinalDish, true);
        assert.equal(dish.yield, 1);
        assert.equal(dish.menuId, data.menus[0].id);
        assert.equal(dish.needsReview, false);
        close(batchCost(dish), 68.38);
    });

    test('R11: the menu is created from the option given', () => {
        assert.equal(data.menus.length, 1);
        assert.equal(data.menus[0].name, 'TG');
    });

    test('R11: a price of 0 or 1 is imported as missing and flagged', () => {
        const odd = JSON.parse(JSON.stringify(salad));
        odd.ingredients.find(i => i.name === 'Honey').price_dop = 1;
        odd.ingredients.find(i => i.name === 'Sugar').price_dop = 0;
        const out = Importer.fromMioBrain(odd, { menuName: 'TG' });
        for (const name of ['MIEL DE ABEJAS', 'AZUCAR REFINADA SACO 125 LB']) {
            const ing = out.ingredients.find(i => i.name === name);
            assert.equal(ing.costPerGram, 0);
            assert.equal(ing.needsReview, true);
        }
        assert.deepEqual(out.warnings.map(w => w.ingredient).sort(), ['AZUCAR REFINADA SACO 125 LB', 'MIEL DE ABEJAS']);
    });

    test('R11: a line naming an unknown ingredient is reported, not dropped silently', () => {
        const odd = JSON.parse(JSON.stringify(salad));
        odd.dishes[0].lines.push({ ingredient: 'Watercress', g: 15 });
        const out = Importer.fromMioBrain(odd, { menuName: 'TG' });
        assert.ok(out.warnings.some(w => w.ingredient === 'Watercress'));
    });
});
