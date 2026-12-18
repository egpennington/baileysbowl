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
    duplicateMessage,
    selectMany,
    deselectMany,
    MAX_INGREDIENTS,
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
        assert.equal(r.error, 'Ingredient already added: "Gochujang".')
        assert.equal(r.cupboard, start)
    }
})

test("rejects empty and over-long names", () => {
    assert.ok(addToCupboard([], "   ").error)
    assert.ok(addToCupboard([], "x".repeat(51)).error)
    assert.equal(addToCupboard([], "x".repeat(50)).cupboard.length, 1)
})

test("cupboard holds 150, then up to 300 ingredients, no more", () => {
    assert.equal(MAX_CUPBOARD, 300)
    assert.equal(MAX_INGREDIENTS, 150, "recipe request limit unchanged")
    let c = []
    for (let i = 0; i < 150; i++) c = addToCupboard(c, `item ${i}`).cupboard
    assert.equal(c.length, 150)
    assert.equal(addToCupboard(c, "item 150").error, undefined, "151st item accepted")
    for (let i = 150; i < MAX_CUPBOARD; i++) c = addToCupboard(c, `item ${i}`).cupboard
    assert.equal(c.length, 300)
    const r = addToCupboard(c, "one too many")
    assert.match(r.error, /full \(300/)
    assert.equal(r.cupboard.length, 300)
})

test("a 300-item cupboard persists and reloads in full", () => {
    const storage = memoryStorage()
    const c = Array.from({ length: 300 }, (_, i) => `item ${i}`)
    saveCupboard(c, storage)
    assert.deepEqual(loadCupboard(storage), c)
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
    assert.equal(duplicateMessage(" Rice "), 'Ingredient already added: "Rice".')
    // Names the ingredient as already stored, not as typed
    assert.equal(addToCupboard(["Rice"], " rice ").error, duplicateMessage("Rice"))
    assert.equal(renameInCupboard(["Rice", "egg"], 1, "RICE").error, duplicateMessage("Rice"))
    assert.equal(addIngredientToList(["Rice"], "RICE").error, duplicateMessage("Rice"))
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
    assert.equal(dup.error, 'Ingredient already added: "Rice".')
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

// ---- 150-ingredient recipe limit: explained, never silent ----

test("selectMany adds a whole group, skipping ones already selected", () => {
    const r = selectMany(["rice"], ["Rice", "egg", "tofu", "EGG"])
    assert.deepEqual(r.ingredients, ["rice", "egg", "tofu"])
    assert.equal(r.added, 2)
    assert.equal(r.error, undefined)
})

test("selectMany is all-or-nothing at the 150 limit, with an explanation", () => {
    const current = Array.from({ length: 140 }, (_, i) => `x${i}`)
    const group = Array.from({ length: 11 }, (_, i) => `c${i}`)
    const r = selectMany(current, group)
    assert.equal(r.ingredients, current, "nothing changed")
    assert.match(r.error, /up to 150 ingredients/)
    assert.match(r.error, /140 are selected/)
    assert.match(r.error, /only 10 more fit/)
    assert.match(r.error, /would add 11/)
    assert.equal(selectMany(current, group.slice(0, 10)).ingredients.length, 150, "exactly 150 allowed")
    const full = selectMany(Array.from({ length: 150 }, (_, i) => `x${i}`), ["one more"])
    assert.match(full.error, /no more fit/)
    // Re-selecting already-selected items at the limit is fine (adds nothing)
    assert.equal(selectMany(Array.from({ length: 150 }, (_, i) => `x${i}`), ["X1"]).error, undefined)
})

test("selecting all of a 300-item cupboard is refused, not truncated", () => {
    const cupboard = Array.from({ length: 300 }, (_, i) => `c${i}`)
    const r = selectMany([], cupboard)
    assert.deepEqual(r.ingredients, [])
    assert.match(r.error, /would add 300/)
})

test("deselectMany removes only the given names; one-offs stay", () => {
    assert.deepEqual(deselectMany(["Rice", "garlic", "egg"], ["rice", "EGG"]), ["garlic"])
})

test("typing a 151st ingredient on hand is refused with an explanation", () => {
    const full = Array.from({ length: 150 }, (_, i) => `x${i}`)
    const r = addIngredientToList(full, "one more")
    assert.equal(r.ingredients, full)
    assert.match(r.error, /up to 150 ingredients/)
    assert.equal(addIngredientToList(full.slice(1), "one more").ingredients.length, 150)
})
