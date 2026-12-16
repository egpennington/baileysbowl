// Tests the browser client (src/ai.js) with stubbed fetch, localStorage and prompt.
import { test, beforeEach } from "node:test"
import assert from "node:assert/strict"

const store = new Map() // sessionStorage stand-in
const persistent = new Map() // localStorage stand-in; must never hold the passcode
let promptAnswer = null
let promptCalls = 0
let fetchCalls = []
let fetchImpl = null

function setGlobal(name, value) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}

setGlobal("sessionStorage", {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
})
setGlobal("localStorage", {
    getItem: (k) => (persistent.has(k) ? persistent.get(k) : null),
    setItem: (k, v) => persistent.set(k, String(v)),
    removeItem: (k) => persistent.delete(k),
})
setGlobal("window", {
    prompt: () => {
        promptCalls++
        return promptAnswer
    },
})
setGlobal("fetch", async (url, init) => {
    fetchCalls.push({ url, init })
    return fetchImpl(url, init)
})

const { getRecipeFromChefClaude } = await import("../src/ai.js")

function jsonResponse(status, body) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
    })
}

beforeEach(() => {
    store.clear()
    promptAnswer = null
    promptCalls = 0
    fetchCalls = []
    fetchImpl = async () => jsonResponse(200, { recipe: "# Soup" })
})

test("posts ingredients and cuisine to the proxy with the passcode header", async () => {
    store.set("baileysbowl-passcode", "open-sesame")
    const recipe = await getRecipeFromChefClaude(["leek", "potato"], "Any")

    assert.equal(recipe, "# Soup")
    assert.equal(fetchCalls.length, 1)
    const { url, init } = fetchCalls[0]
    assert.equal(url, "/api/recipe")
    assert.equal(init.method, "POST")
    assert.equal(init.headers["x-app-passcode"], "open-sesame")
    assert.deepEqual(JSON.parse(init.body), { ingredients: ["leek", "potato"], cuisine: "Any" })
    assert.equal(promptCalls, 0)
})

test("never talks to Anthropic directly", async () => {
    store.set("baileysbowl-passcode", "p")
    await getRecipeFromChefClaude(["rice"], "Any")
    assert.ok(!String(fetchCalls[0].url).includes("anthropic.com"))
})

test("asks for the passcode once and remembers it", async () => {
    promptAnswer = "  open-sesame  "
    await getRecipeFromChefClaude(["rice"], "Any")
    await getRecipeFromChefClaude(["rice"], "Any")
    assert.equal(promptCalls, 1)
    assert.equal(store.get("baileysbowl-passcode"), "open-sesame")
})

test("keeps the passcode in sessionStorage only, never localStorage", async () => {
    persistent.clear()
    promptAnswer = "open-sesame"
    await getRecipeFromChefClaude(["rice"], "Any")
    assert.equal(store.get("baileysbowl-passcode"), "open-sesame")
    assert.equal(persistent.size, 0)
})

test("ignores a passcode found in localStorage", async () => {
    persistent.set("baileysbowl-passcode", "old-persistent")
    promptAnswer = "fresh"
    await getRecipeFromChefClaude(["rice"], "Any")
    assert.equal(promptCalls, 1)
    assert.equal(fetchCalls[0].init.headers["x-app-passcode"], "fresh")
    persistent.clear()
})

test("throws without calling the server if the passcode prompt is cancelled", async () => {
    promptAnswer = null
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /passcode is needed/)
    assert.equal(fetchCalls.length, 0)
})

test("clears a rejected passcode on 401 and surfaces the message", async () => {
    store.set("baileysbowl-passcode", "wrong")
    fetchImpl = async () => jsonResponse(401, { error: "Incorrect passcode." })
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /Incorrect passcode/)
    assert.equal(store.has("baileysbowl-passcode"), false)
})

test("surfaces server validation messages", async () => {
    store.set("baileysbowl-passcode", "p")
    fetchImpl = async () => jsonResponse(400, { error: "Unknown cuisine." })
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Thai"), /Unknown cuisine/)
    assert.equal(store.get("baileysbowl-passcode"), "p", "passcode kept on non-401 errors")
})

test("handles Netlify's plain 429 rate-limit response", async () => {
    store.set("baileysbowl-passcode", "p")
    fetchImpl = async () => new Response("Too Many Requests", { status: 429 })
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /Too many requests/)
})

test("handles network failure", async () => {
    store.set("baileysbowl-passcode", "p")
    fetchImpl = async () => {
        throw new TypeError("Failed to fetch")
    }
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /Couldn't reach Chef Bailey/)
})

test("rejects a success response without a recipe", async () => {
    store.set("baileysbowl-passcode", "p")
    fetchImpl = async () => jsonResponse(200, {})
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /No recipe came back/)
})
