// Saved recipe naming, renaming and duplicate-save prevention.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
    extractRecipeTitle,
    defaultRecipeName,
    displayName,
    findSavedByContent,
    saveRecipe,
    renameSavedRecipe,
} from "../src/recipes.js"

const md = "# Kimchi Fried Rice\n\nA quick dinner.\n\n## Ingredients\n- rice\n- kimchi"

test("title comes from the first markdown heading, cleaned", () => {
    assert.equal(extractRecipeTitle(md), "Kimchi Fried Rice")
    assert.equal(extractRecipeTitle("Intro text\n\n## **Recipe: Spicy Tofu Stew**\n..."), "Spicy Tofu Stew")
    assert.equal(extractRecipeTitle("**Garlic Butter Noodles**\n\nSteps..."), "Garlic Butter Noodles")
    assert.equal(extractRecipeTitle("No heading here, just text."), "")
    assert.equal(extractRecipeTitle(null), "")
    assert.equal(extractRecipeTitle(`# ${"x".repeat(200)}`).length, 80)
})

test("default name is the recipe title, else the old cuisine label", () => {
    assert.equal(defaultRecipeName(md, "Korean"), "Kimchi Fried Rice")
    assert.equal(defaultRecipeName("plain text", "Korean"), "Korean recipe")
    assert.equal(defaultRecipeName("plain text", ""), "Any recipe")
})

test("legacy entries without a name display their title, unmodified", () => {
    const legacy = Object.freeze({ id: 1, recipe: md, cuisine: "Korean", ingredients: [], savedAt: "2025-11-27T12:00:00.000Z" })
    assert.equal(displayName(legacy), "Kimchi Fried Rice")
    assert.equal(displayName({ ...legacy, recipe: "no heading" }), "Korean recipe")
    assert.equal(displayName({ ...legacy, name: "Mom's favourite" }), "Mom's favourite")
})

test("save uses a custom name, or the title when blank", () => {
    const now = new Date("2026-12-17T18:00:00Z")
    const a = saveRecipe([], { recipe: md, cuisine: "Korean", ingredients: ["rice"], name: "  Friday   rice  " }, now)
    assert.equal(a.entry.name, "Friday rice")
    assert.deepEqual(a.entry, {
        id: now.getTime(), recipe: md, cuisine: "Korean", ingredients: ["rice"], savedAt: now.toISOString(), name: "Friday rice",
    })
    const b = saveRecipe([], { recipe: md, cuisine: "Korean", ingredients: [], name: "   " }, now)
    assert.equal(b.entry.name, "Kimchi Fried Rice")
})

test("duplicate saves are detected by content, not name", () => {
    const first = saveRecipe([], { recipe: md, cuisine: "Korean", ingredients: [], name: "One" })
    const again = saveRecipe(first.savedRecipes, { recipe: `  ${md.replace(/\n/g, "\n\n")}  `, cuisine: "Korean", ingredients: [], name: "Different name" })
    assert.equal(again.savedRecipes, first.savedRecipes, "nothing added")
    assert.equal(again.duplicate.name, "One")
    // Same name, different content: allowed
    const other = saveRecipe(first.savedRecipes, { recipe: "# Other dish", cuisine: "Any", ingredients: [], name: "One" })
    assert.equal(other.savedRecipes.length, 2)
})

test("duplicate detection also matches legacy entries", () => {
    const legacy = [{ id: 1, recipe: md, cuisine: "Korean", ingredients: [], savedAt: "2025-11-27T12:00:00.000Z" }]
    assert.equal(findSavedByContent(legacy, md), legacy[0])
    assert.equal(findSavedByContent(legacy, ""), undefined)
})

test("rename changes only the chosen entry's name and keeps all other data", () => {
    const saved = [
        { id: 1, recipe: md, cuisine: "Korean", ingredients: ["rice"], savedAt: "2025-11-27T12:00:00.000Z" },
        { id: 2, recipe: "# B", cuisine: "Any", ingredients: [], savedAt: "2025-11-28T12:00:00.000Z", name: "B" },
    ]
    const renamed = renameSavedRecipe(saved, 1, "  Weeknight rice ")
    assert.deepEqual(renamed[0], { ...saved[0], name: "Weeknight rice" })
    assert.equal(renamed[1], saved[1])
    assert.equal(renameSavedRecipe(saved, 2, "   ")[1].name, "B", "blank rename keeps the current name")
})
