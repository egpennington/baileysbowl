// Personal cupboard: a permanent, de-duplicated ingredient list kept in localStorage.
// Separate from the current recipe's ingredients ("baileysbowl-ingredients").

export const CUPBOARD_KEY = "baileysbowl-cupboard"
export const MAX_CUPBOARD = 300 // stored ingredients (device only)
export const MAX_INGREDIENTS = 150 // server limit for one recipe request
export const MAX_NAME_LENGTH = 50 // server limit per ingredient

// Duplicate check: the complete name, compared with trim() and toLowerCase().
// No fuzzy matching: "white rice" and "brown rice" are different ingredients.
export const normalize = (name) => String(name).trim().toLowerCase()
export const DUPLICATE_MESSAGE = "Ingredient already added."
// Names the ingredient already in the list, as it is stored there.
export const duplicateMessage = (name) => `Ingredient already added: "${String(name).trim()}".`
const findIngredient = (list, name) => list.find((item) => sameIngredient(item, name))
export const RECIPE_FULL_MESSAGE = `A recipe can use up to ${MAX_INGREDIENTS} ingredients. Remove one first.`

export function sameIngredient(a, b) {
    return normalize(a) === normalize(b)
}

export function includesIngredient(list, name) {
    return list.some((item) => sameIngredient(item, name))
}

function validate(name) {
    const trimmed = typeof name === "string" ? name.trim() : ""
    if (!trimmed) return { error: "Enter an ingredient." }
    if (trimmed.length > MAX_NAME_LENGTH) {
        return { error: `Keep ingredients to ${MAX_NAME_LENGTH} characters or fewer.` }
    }
    return { value: trimmed }
}

export function addToCupboard(cupboard, name) {
    const { value, error } = validate(name)
    if (error) return { cupboard, error }
    if (includesIngredient(cupboard, value)) return { cupboard, error: duplicateMessage(findIngredient(cupboard, value)) }
    if (cupboard.length >= MAX_CUPBOARD) {
        return { cupboard, error: `Your cupboard is full (${MAX_CUPBOARD} ingredients).` }
    }
    return { cupboard: [...cupboard, value] }
}

export function renameInCupboard(cupboard, index, name) {
    const { value, error } = validate(name)
    if (error) return { cupboard, error }
    const clash = cupboard.find((item, i) => i !== index && sameIngredient(item, value))
    if (clash !== undefined) return { cupboard, error: duplicateMessage(clash) }
    return { cupboard: cupboard.map((item, i) => (i === index ? value : item)) }
}

export function removeFromCupboard(cupboard, index) {
    return cupboard.filter((_, i) => i !== index)
}

// Import names (e.g. the current recipe's ingredients), skipping invalid entries and duplicates.
export function importIntoCupboard(cupboard, names) {
    let next = cupboard
    let added = 0
    let skipped = 0
    for (const name of names) {
        const result = addToCupboard(next, name)
        if (result.error) skipped++
        else {
            next = result.cupboard
            added++
        }
    }
    return { cupboard: next, added, skipped }
}

// Load defensively: bad or missing data gives an empty, valid cupboard.
export function loadCupboard(storage = globalThis.localStorage) {
    let parsed
    try {
        parsed = JSON.parse(storage.getItem(CUPBOARD_KEY) ?? "[]")
    } catch {
        return []
    }
    if (!Array.isArray(parsed)) return []
    return importIntoCupboard([], parsed.filter((x) => typeof x === "string")).cupboard
}

export function saveCupboard(cupboard, storage = globalThis.localStorage) {
    try {
        storage.setItem(CUPBOARD_KEY, JSON.stringify(cupboard))
    } catch {
        // Storage unavailable or full: the in-memory cupboard still works this session.
    }
}

// Remove duplicates, keeping the first occurrence unchanged (used for legacy data and requests).
export function dedupeIngredients(list) {
    const seen = new Set()
    return list.filter((item) => {
        const key = normalize(item)
        if (seen.has(key)) return false
        seen.add(key)
        return true
    })
}

// ---- Current recipe selection (never changes the cupboard) ----

// Add a typed ingredient to the current recipe ("Ingredients on hand").
export function addIngredientToList(ingredients, name) {
    const trimmed = typeof name === "string" ? name.trim() : ""
    if (!trimmed) return { ingredients }
    if (includesIngredient(ingredients, trimmed)) {
        return { ingredients, error: duplicateMessage(findIngredient(ingredients, trimmed)) }
    }
    if (ingredients.length >= MAX_INGREDIENTS) return { ingredients, error: RECIPE_FULL_MESSAGE }
    return { ingredients: [...ingredients, trimmed] }
}

export function selectIngredient(ingredients, name) {
    if (includesIngredient(ingredients, name) || ingredients.length >= MAX_INGREDIENTS) return ingredients
    return [...ingredients, name.trim()]
}

// Select several cupboard items at once (one item, a category, search results or everything).
// All or nothing: if the group would take the recipe past the limit, nothing is selected and
// the error explains why, so no ingredient is ever silently left out.
export function selectMany(ingredients, names) {
    const toAdd = dedupeIngredients(names.filter((name) => !includesIngredient(ingredients, name)))
    if (ingredients.length + toAdd.length > MAX_INGREDIENTS) {
        const room = Math.max(0, MAX_INGREDIENTS - ingredients.length)
        return {
            ingredients,
            error:
                `A recipe can use up to ${MAX_INGREDIENTS} ingredients. ${ingredients.length} are selected, ` +
                `so ${room === 0 ? "no more fit" : `only ${room} more fit`}; this would add ${toAdd.length}. ` +
                `Nothing was changed. Deselect some ingredients or select a smaller group.`,
        }
    }
    return { ingredients: [...ingredients, ...toAdd.map((name) => name.trim())], added: toAdd.length }
}

// Deselect several cupboard items at once (one-off ingredients not in the list are kept).
export function deselectMany(ingredients, names) {
    return ingredients.filter((item) => !includesIngredient(names, item))
}

export function deselectIngredient(ingredients, name) {
    return ingredients.filter((item) => !sameIngredient(item, name))
}

export function selectAll(ingredients, cupboard) {
    let next = ingredients
    for (const name of cupboard) next = selectIngredient(next, name)
    return next
}

export function deselectAll(ingredients, cupboard) {
    return ingredients.filter((item) => !includesIngredient(cupboard, item))
}

// Remove exactly one entry from the current recipe list, by position.
export function removeIngredientAt(ingredients, index) {
    return ingredients.filter((_, i) => i !== index)
}
