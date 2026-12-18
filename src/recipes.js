// Saved recipe naming and duplicate detection.
// Saved entries: { id, recipe, cuisine, ingredients, savedAt, name? }.
// Older entries have no name; their display name is derived, and they are not rewritten.

export const MAX_RECIPE_NAME = 80

function clean(text) {
    return text
        .replace(/[*_`~]/g, "")
        .replace(/^recipe\s*[:\-–—]\s*/i, "")
        .replace(/\s+/g, " ")
        .trim()
}

// Title of a generated recipe: its first markdown heading, else a short bold first line.
export function extractRecipeTitle(markdown) {
    if (typeof markdown !== "string") return ""
    const lines = markdown.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    const heading = lines.find((l) => /^#{1,6}\s+\S/.test(l))
    if (heading) return clean(heading.replace(/^#{1,6}\s+/, "")).slice(0, MAX_RECIPE_NAME)
    const first = lines[0] ?? ""
    if (/^\*\*.+\*\*$/.test(first)) return clean(first).slice(0, MAX_RECIPE_NAME)
    return ""
}

export function defaultRecipeName(recipe, cuisine) {
    return extractRecipeTitle(recipe) || `${cuisine || "Any"} recipe`
}

export function displayName(entry) {
    return entry.name || defaultRecipeName(entry.recipe, entry.cuisine)
}

export function cleanRecipeName(name, fallback) {
    const trimmed = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : ""
    return (trimmed || fallback).slice(0, MAX_RECIPE_NAME)
}

// Duplicate saves are judged by recipe content (whitespace-insensitive), not by name.
const contentKey = (recipe) => String(recipe ?? "").replace(/\s+/g, " ").trim()

export function findSavedByContent(savedRecipes, recipe) {
    const key = contentKey(recipe)
    if (!key) return undefined
    return savedRecipes.find((entry) => contentKey(entry.recipe) === key)
}

export function saveRecipe(savedRecipes, { recipe, cuisine, ingredients, name }, now = new Date()) {
    const existing = findSavedByContent(savedRecipes, recipe)
    if (existing) return { savedRecipes, duplicate: existing }
    const entry = {
        id: now.getTime(),
        recipe,
        cuisine,
        ingredients,
        savedAt: now.toISOString(),
        name: cleanRecipeName(name, defaultRecipeName(recipe, cuisine)),
    }
    return { savedRecipes: [entry, ...savedRecipes], entry }
}

export function renameSavedRecipe(savedRecipes, id, name) {
    return savedRecipes.map((entry) =>
        entry.id === id ? { ...entry, name: cleanRecipeName(name, displayName(entry)) } : entry
    )
}
