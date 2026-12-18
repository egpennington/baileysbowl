// Personal cupboard and current-recipe selection logic.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
    CUPBOARD_KEY,
    MAX_CUPBOARD,
    addToCupboard,
    renameInCupboard,
    removeFromCupboard,
    importIntoCupboard,
    loadCupboard,
    saveCupboard,
    selectIngredient,
    deselectIngredient,
    selectAll,
    deselectAll,
    removeIngredientAt,
    dedupeIngredients,
    addIngredientToList,
    DUPLICATE_MESSAGE,
} from "../src/cupboard.js"

const memoryStorage = (initial = {}) => {
    const m = new Map(Object.entries(initial))
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }
}

// ---- Cupboard: add / edit / delete / duplicates / limit ----

test("adds trimmed ingredients", () => {
    assert.deepEqual(addToCupboard([], "  Gochujang  ").cupboard, ["Gochujang"])
})

test("rejects duplicates: trimmed, case-insensitive", () => {
    const start = ["Gochujang"]
    for (const dup of ["gochujang", " GOCHUJANG ", "GoChuJang"]) {
        const r = addToCupboard(start, dup)
        assert.equal(r.error, "Ingredient already added.")
        assert.equal(r.cupboard, start)
    }
})

test("rejects empty and over-long names", () => {
    assert.ok(addToCupboard([], "   ").error)
    assert.ok(addToCupboard([], "x".repeat(51)).error)
    assert.equal(addToCupboard([], "x".repeat(50)).cupboard.length, 1)
})

test("supports up to 150 ingredients, no more", () => {
    let c = []
    for (let i = 0; i < MAX_CUPBOARD; i++) c = addToCupboard(c, `item ${i}`).cupboard
    assert.equal(c.length, 150)
    const r = addToCupboard(c, "one too many")
    assert.match(r.error, /full/)
    assert.equal(r.cupboard.length, 150)
})

test("renames an item; case-only rename of itself allowed; clash rejected", () => {
    const c = ["rice", "egg"]
    assert.deepEqual(renameInCupboard(c, 0, "Jasmine rice").cupboard, ["Jasmine rice", "egg"])
    assert.deepEqual(renameInCupboard(c, 0, "RICE").cupboard, ["RICE", "egg"])
    assert.match(renameInCupboard(c, 0, " Egg ").error, /already/)
    assert.ok(renameInCupboard(c, 0, "").error)
})

test("deletes only the chosen item", () => {
    assert.deepEqual(removeFromCupboard(["rice", "egg", "tofu"], 1), ["rice", "tofu"])
})

test("import adds new items and skips duplicates/invalid", () => {
    const r = importIntoCupboard(["Rice"], ["rice", "egg", " Egg ", "", "kimchi", "x".repeat(60)])
    assert.deepEqual(r.cupboard, ["Rice", "egg", "kimchi"])
    assert.equal(r.added, 2)
    assert.equal(r.skipped, 4)
})

// ---- Persistence ----

test("persists and reloads (simulated close/reopen)", () => {
    const storage = memoryStorage()
    saveCupboard(["rice", "egg"], storage)
    assert.deepEqual(loadCupboard(storage), ["rice", "egg"])
})

test("load tolerates missing, corrupt or wrong-shaped data", () => {
    assert.deepEqual(loadCupboard(memoryStorage()), [])
    assert.deepEqual(loadCupboard(memoryStorage({ [CUPBOARD_KEY]: "{not json" })), [])
    assert.deepEqual(loadCupboard(memoryStorage({ [CUPBOARD_KEY]: '{"a":1}' })), [])
    assert.deepEqual(
        loadCupboard(memoryStorage({ [CUPBOARD_KEY]: JSON.stringify(["rice", 5, null, "RICE", " egg "]) })),
        ["rice", "egg"]
    )
})

test("save survives a storage error", () => {
    assert.doesNotThrow(() => saveCupboard(["rice"], { setItem: () => { throw new Error("quota") } }))
})

// ---- Selection for the current recipe never changes the cupboard ----

test("select/deselect change only the recipe list", () => {
    const cupboard = Object.freeze(["Rice", "Egg", "Tofu"])
    let current = ["kimchi"]
    current = selectIngredient(current, "Rice")
    current = selectIngredient(current, "rice") // already selected (case-insensitive)
    assert.deepEqual(current, ["kimchi", "Rice"])
    current = selectAll(current, cupboard)
    assert.deepEqual(current, ["kimchi", "Rice", "Egg", "Tofu"])
    current = deselectIngredient(current, "egg")
    assert.deepEqual(current, ["kimchi", "Rice", "Tofu"])
    current = deselectAll(current, cupboard)
    assert.deepEqual(current, ["kimchi"], "one-off ingredients not in the cupboard are kept")
    assert.deepEqual(cupboard, ["Rice", "Egg", "Tofu"])
})

test("select all respects the 150-ingredient recipe limit", () => {
    const cupboard = Array.from({ length: 150 }, (_, i) => `c${i}`)
    const current = Array.from({ length: 140 }, (_, i) => `x${i}`)
    assert.equal(selectAll(current, cupboard).length, 150)
})

// ---- Remove (x) from the active ingredient list ----

test("removeIngredientAt removes exactly one item, by position", () => {
    assert.deepEqual(removeIngredientAt(["rice", "egg", "tofu"], 1), ["rice", "tofu"])
    // Legacy lists can hold duplicates: only the clicked one goes
    assert.deepEqual(removeIngredientAt(["egg", "rice", "egg"], 2), ["egg", "rice"])
    assert.deepEqual(removeIngredientAt(["rice"], 5), ["rice"])
})

test("removing from the active list does not touch the cupboard", () => {
    const cupboard = Object.freeze(["rice", "egg"])
    const current = selectAll([], cupboard)
    const after = removeIngredientAt(current, 0)
    assert.deepEqual(after, ["egg"])
    assert.deepEqual(cupboard, ["rice", "egg"])
})

// ---- Duplicate prevention throughout the app ----

test("one friendly duplicate message everywhere", () => {
    assert.equal(DUPLICATE_MESSAGE, "Ingredient already added.")
    assert.equal(addToCupboard(["Rice"], " rice ").error, DUPLICATE_MESSAGE)
    assert.equal(renameInCupboard(["Rice", "egg"], 1, "RICE").error, DUPLICATE_MESSAGE)
    assert.equal(addIngredientToList(["Rice"], "RICE").error, DUPLICATE_MESSAGE)
})

test("complete names only: distinct ingredients are preserved, no fuzzy matching", () => {
    let c = []
    for (const n of ["white rice", "brown rice", "rice", "Rice noodles", "riced cauliflower"]) c = addToCupboard(c, n).cupboard
    assert.deepEqual(c, ["white rice", "brown rice", "rice", "Rice noodles", "riced cauliflower"])
    assert.deepEqual(dedupeIngredients(["white rice", "brown rice", "White Rice ", " BROWN RICE"]), ["white rice", "brown rice"])
})

test("legacy duplicates removed, first occurrence kept exactly as stored", () => {
    const legacy = ["Rice", "egg", " rice", "EGG", "kimchi", "rice "]
    assert.deepEqual(dedupeIngredients(legacy), ["Rice", "egg", "kimchi"])
    assert.deepEqual(legacy, ["Rice", "egg", " rice", "EGG", "kimchi", "rice "], "input not mutated")
    assert.deepEqual(dedupeIngredients([]), [])
})

test("adding to Ingredients on hand blocks duplicates with the message", () => {
    const list = ["Rice", "egg"]
    assert.deepEqual(addIngredientToList(list, "  garlic "), { ingredients: ["Rice", "egg", "garlic"] })
    const dup = addIngredientToList(list, " RICE ")
    assert.equal(dup.error, "Ingredient already added.")
    assert.equal(dup.ingredients, list)
    assert.deepEqual(addIngredientToList(list, "   "), { ingredients: list }, "blank input ignored silently")
    assert.deepEqual(addIngredientToList(list, "brown rice").ingredients, ["Rice", "egg", "brown rice"])
})

test("importing and selecting never create duplicates", () => {
    const imported = importIntoCupboard(["Rice"], ["rice", "Egg", "egg ", "brown rice"])
    assert.deepEqual(imported.cupboard, ["Rice", "Egg", "brown rice"])
    const cupboard = ["Rice", "Egg", "brown rice"]
    let current = ["rice ", "garlic"] // a one-off already matching a cupboard item
    current = selectIngredient(current, "Rice")
    current = selectAll(current, cupboard)
    assert.deepEqual(current, ["rice ", "garlic", "Egg", "brown rice"])
    assert.deepEqual(dedupeIngredients(current), current)
})
