// ai.js
// Calls the server-side Netlify Functions. No API key ever lives in the browser.
// Authorization: a remembered-device cookie (HttpOnly, set by /api/session) or the
// passcode, which is kept in sessionStorage only for the current tab.

import { dedupeIngredients } from "./cupboard.js"

const RECIPE_ENDPOINT = "/api/recipe"
const SESSION_ENDPOINT = "/api/session"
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

function askPasscode() {
    const passcode = window.prompt("Enter your Bailey's Bowl passcode:")?.trim()
    if (!passcode) throw new Error("A passcode is needed to get a recipe.")
    return passcode
}

async function postRecipe(body, passcode) {
    const headers = { "Content-Type": "application/json" }
    if (passcode) headers["x-app-passcode"] = passcode
    try {
        return await fetch(RECIPE_ENDPOINT, {
            method: "POST",
            headers,
            credentials: "same-origin",
            body,
        })
    } catch {
        throw new Error("Couldn't reach Chef Bailey. Check your connection and try again.")
    }
}

// Remember-device status. Never throws; returns available:false if the service is unreachable.
export async function getDeviceStatus() {
    try {
        const response = await fetch(SESSION_ENDPOINT, { credentials: "same-origin" })
        if (!response.ok) return { available: false, remembered: false, expiresAt: null }
        const data = await response.json()
        return {
            available: data.available === true,
            remembered: data.remembered === true,
            expiresAt: data.expiresAt ?? null,
        }
    } catch {
        return { available: false, remembered: false, expiresAt: null }
    }
}

async function rememberDevice(passcode) {
    try {
        const response = await fetch(SESSION_ENDPOINT, {
            method: "POST",
            headers: { "x-app-passcode": passcode },
            credentials: "same-origin",
        })
        return response.ok
    } catch {
        return false
    }
}

export async function forgetDevice() {
    storePasscode(null)
    const response = await fetch(SESSION_ENDPOINT, {
        method: "DELETE",
        credentials: "same-origin",
    })
    if (!response.ok) throw new Error("Couldn't forget this device. Please try again.")
}

export async function getRecipeFromChefClaude(ingredientsArr, cuisine, { remember = false } = {}) {
    // Never send the same ingredient twice (trim + case-insensitive; first occurrence kept).
    const body = JSON.stringify({ ingredients: dedupeIngredients(ingredientsArr), cuisine })

    // First try with this tab's passcode, or with no passcode so a remembered-device cookie can authorize.
    let response = await postRecipe(body, readPasscode())

    if (response.status === 401) {
        storePasscode(null)
        const passcode = askPasscode()
        let headerPasscode = passcode
        if (remember && (await rememberDevice(passcode))) {
            headerPasscode = null // the cookie now authorizes this device
        } else {
            storePasscode(passcode)
        }
        response = await postRecipe(body, headerPasscode)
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
