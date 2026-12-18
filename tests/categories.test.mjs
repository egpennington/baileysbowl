// Ingredient categories: automatic classification, manual overrides, grouping, search.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
    CATEGORIES,
    CATEGORIES_KEY,
    UNCATEGORIZED,
    autoCategory,
    categoryOf,
    setCategory,
    removeCategory,
    groupByCategory,
    loadCategories,
    saveCategories,
    matchesSearch,
} from "../src/categories.js"
import { CUPBOARD_KEY, loadCupboard } from "../src/cupboard.js"

const memoryStorage = (initial = {}) => {
    const m = new Map(Object.entries(initial))
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }
}

test("the eleven suggested categories, Uncategorized last", () => {
    assert.deepEqual(
        CATEGORIES.map((c) => c.label),
        [
            "Meat, poultry & seafood", "Eggs & plant proteins", "Vegetables", "Fruits", "Rice, grains & pasta",
            "Dairy & cheese", "Sauces & condiments", "Oils & vinegars", "Herbs & spices", "Baking ingredients",
            "Miscellaneous / Uncategorized",
        ]
    )
    assert.equal(CATEGORIES.at(-1).id, UNCATEGORIZED)
})

test("classifies common ingredients", () => {
    const expected = {
        "chicken thighs": "meat", "Ground Beef": "meat", shrimp: "meat", spam: "meat",
        eggs: "plant", tofu: "plant", "black beans": "plant", cashews: "plant",
        garlic: "veg", "green onions": "veg", tomatoes: "veg", kimchi: "veg", eggplant: "veg", "bell pepper": "veg",
        blueberries: "fruit", "lemon juice": "fruit", mango: "fruit",
        "white rice": "grains", "brown rice": "grains", "egg noodles": "grains", quinoa: "grains", panko: "grains",
        "feta cheese": "dairy", butter: "dairy", "pepper jack": "dairy",
        "soy sauce": "sauces", gochujang: "sauces", "peanut butter": "sauces", "chicken stock": "sauces",
        "olive oil": "oils", "Toasted sesame oil": "oils", "rice vinegar": "oils",
        "black pepper": "spices", "garlic powder": "spices", gochugaru: "spices", "bay leaves": "spices", oregeno: "spices",
        "all purpose flour": "baking", "baking soda": "baking", "brown sugar": "baking",
    }
    for (const [name, id] of Object.entries(expected)) assert.equal(autoCategory(name), id, name)
})

test("most specific keyword wins; whole words only", () => {
    assert.equal(autoCategory("rice vinegar"), "oils") // not grains
    assert.equal(autoCategory("eggplant"), "veg") // "egg" is not a word in it
    assert.equal(autoCategory("butternut squash"), "veg") // not butter
    assert.equal(autoCategory("chicken broth"), "sauces") // not meat
})

test("unknown ingredients are Uncategorized, never dropped", () => {
    for (const name of ["xanthan gum", "zzz", "   ", "Mystery Mix"]) assert.equal(autoCategory(name), UNCATEGORIZED)
    const groups = groupByCategory(["xanthan gum", "rice"])
    const other = groups.find((g) => g.id === UNCATEGORIZED)
    assert.deepEqual(other.items.map((i) => i.name), ["xanthan gum"])
    assert.equal(groups.reduce((n, g) => n + g.items.length, 0), 2)
})

test("manual category wins and is keyed case-insensitively", () => {
    let o = setCategory({}, "Kimchi", "sauces")
    assert.deepEqual(o, { kimchi: "sauces" })
    assert.equal(categoryOf(" KIMCHI ", o), "sauces")
    assert.equal(categoryOf("garlic", o), "veg", "others unaffected")
    // Choosing the automatic category again clears the manual entry
    o = setCategory(o, "kimchi", "veg")
    assert.deepEqual(o, {})
    // Unknown ingredient manually filed
    assert.equal(categoryOf("xanthan gum", setCategory({}, "xanthan gum", "baking")), "baking")
})

test("setCategory/removeCategory never mutate; invalid ids ignored", () => {
    const o = Object.freeze({ kimchi: "sauces" })
    assert.deepEqual(removeCategory(o, "KIMCHI"), {})
    assert.equal(removeCategory(o, "garlic"), o)
    assert.deepEqual(setCategory(o, "garlic", "not-a-category"), { kimchi: "sauces" })
    assert.deepEqual(o, { kimchi: "sauces" })
})

test("groups in category order, alphabetical within, keeping cupboard positions", () => {
    const cupboard = ["soy sauce", "Zucchini", "garlic", "apple", "carrot", "brown rice", "white rice"]
    const groups = groupByCategory(cupboard, { apple: "veg" })
    const veg = groups.find((g) => g.id === "veg")
    assert.deepEqual(veg.items.map((i) => i.name), ["apple", "carrot", "garlic", "Zucchini"])
    assert.deepEqual(veg.items.map((i) => i.index), [3, 4, 2, 1])
    assert.deepEqual(groups.find((g) => g.id === "grains").items.map((i) => i.name), ["brown rice", "white rice"])
    assert.deepEqual(groups.map((g) => g.id), CATEGORIES.map((c) => c.id))
})

test("category choices persist; bad data falls back to automatic", () => {
    const storage = memoryStorage()
    saveCategories({ kimchi: "sauces" }, storage)
    assert.deepEqual(loadCategories(storage), { kimchi: "sauces" })
    assert.deepEqual(loadCategories(memoryStorage()), {})
    assert.deepEqual(loadCategories(memoryStorage({ [CATEGORIES_KEY]: "{oops" })), {})
    assert.deepEqual(loadCategories(memoryStorage({ [CATEGORIES_KEY]: "[1,2]" })), {})
    assert.deepEqual(loadCategories(memoryStorage({ [CATEGORIES_KEY]: '{"a":"veg","b":"nope","c":5}' })), { a: "veg" })
    assert.doesNotThrow(() => saveCategories({}, { setItem: () => { throw new Error("quota") } }))
})

test("migration: an existing PR #10 cupboard loads unchanged and is categorized on the fly", () => {
    const legacy = ["Rice", "egg", "kimchi", "xanthan gum", "soy sauce"]
    const storage = memoryStorage({ [CUPBOARD_KEY]: JSON.stringify(legacy) })
    const cupboard = loadCupboard(storage)
    assert.deepEqual(cupboard, legacy, "names and order untouched")
    assert.deepEqual(loadCategories(storage), {}, "no category data needed")
    assert.equal(storage.map.get(CUPBOARD_KEY), JSON.stringify(legacy), "stored data not rewritten")
    const groups = groupByCategory(cupboard, loadCategories(storage))
    assert.equal(groups.reduce((n, g) => n + g.items.length, 0), legacy.length)
})

test("search is case-insensitive and keeps distinct names distinct", () => {
    assert.ok(matchesSearch("Brown Rice", "RICE"))
    assert.ok(matchesSearch("white rice", " white "))
    assert.ok(!matchesSearch("white rice", "brown"))
    assert.ok(matchesSearch("anything", "  "), "empty search shows everything")
})
