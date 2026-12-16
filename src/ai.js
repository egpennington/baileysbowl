// ai.js
// Calls the server-side Netlify Function. No API key ever lives in the browser.

const RECIPE_ENDPOINT = "/api/recipe"
const PASSCODE_KEY = "baileysbowl-passcode"

function readPasscode() {
    try {
        return sessionStorage.getItem(PASSCODE_KEY)
    } catch {
        return null
    }
}

function storePasscode(value) {
    try {
        if (value) sessionStorage.setItem(PASSCODE_KEY, value)
        else sessionStorage.removeItem(PASSCODE_KEY)
    } catch {
        // Storage unavailable: the passcode is asked for again next time.
    }
}

function getPasscode() {
    let passcode = readPasscode()
    if (!passcode) {
        passcode = window.prompt("Enter your Bailey's Bowl passcode:")?.trim()
        if (!passcode) throw new Error("A passcode is needed to get a recipe.")
        storePasscode(passcode)
    }
    return passcode
}

export async function getRecipeFromChefClaude(ingredientsArr, cuisine) {
    const passcode = getPasscode()

    let response
    try {
        response = await fetch(RECIPE_ENDPOINT, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-app-passcode": passcode,
            },
            body: JSON.stringify({ ingredients: ingredientsArr, cuisine }),
        })
    } catch {
        throw new Error("Couldn't reach Chef Bailey. Check your connection and try again.")
    }

    let data = {}
    try {
        data = await response.json()
    } catch {
        // Non-JSON response (e.g. a platform error page); handled below.
    }

    if (!response.ok) {
        if (response.status === 401) storePasscode(null)
        if (response.status === 429 && !data.error) {
            throw new Error("Too many requests. Please wait a minute and try again.")
        }
        throw new Error(data.error || "Something went wrong. Please try again.")
    }

    if (typeof data.recipe !== "string" || !data.recipe) {
        throw new Error("No recipe came back. Please try again.")
    }
    return data.recipe
}
