// Tests the browser client (src/ai.js) with stubbed fetch, storage and prompt.
import { test, beforeEach } from "node:test"
import assert from "node:assert/strict"

const store = new Map() // sessionStorage stand-in
const persistent = new Map() // localStorage stand-in; must never hold the passcode
let promptAnswer = null
let promptCalls = 0
let fetchCalls = []
let routes = {}

function setGlobal(name, value) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}
const storage = (m) => ({
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
})
setGlobal("sessionStorage", storage(store))
setGlobal("localStorage", storage(persistent))
setGlobal("window", {
    prompt: () => {
        promptCalls++
        return promptAnswer
    },
})
setGlobal("fetch", async (url, init = {}) => {
    const method = init.method ?? "GET"
    fetchCalls.push({ url, method, headers: init.headers ?? {}, init })
    const handler = routes[`${method} ${url}`]
    if (!handler) throw new Error(`unexpected fetch ${method} ${url}`)
    return handler(init)
})

const { getRecipeFromChefClaude, getDeviceStatus, forgetDevice } = await import("../src/ai.js")

const jsonResponse = (status, body) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

// Server stand-in: authorizes recipe by correct passcode header or a "cookie" flag.
let cookieSet = false
const PASS = "open-sesame"
function serverRoutes() {
    return {
        "POST /api/recipe": (init) =>
            init.headers["x-app-passcode"] === PASS || cookieSet
                ? jsonResponse(200, { recipe: "# Soup" })
                : jsonResponse(401, { error: "Incorrect passcode." }),
        "POST /api/session": (init) => {
            if (init.headers["x-app-passcode"] !== PASS) return jsonResponse(401, { error: "Incorrect passcode." })
            cookieSet = true
            return jsonResponse(200, { remembered: true, expiresAt: "2027-01-15T00:00:00.000Z" })
        },
        "DELETE /api/session": () => {
            cookieSet = false
            return jsonResponse(200, { remembered: false })
        },
        "GET /api/session": () =>
            jsonResponse(200, { available: true, remembered: cookieSet, expiresAt: cookieSet ? "2027-01-15T00:00:00.000Z" : null }),
    }
}

beforeEach(() => {
    store.clear()
    persistent.clear()
    promptAnswer = null
    promptCalls = 0
    fetchCalls = []
    cookieSet = false
    routes = serverRoutes()
})

const recipeCalls = () => fetchCalls.filter((c) => c.url === "/api/recipe")
const noPasscodeAnywhere = () =>
    !store.has("baileysbowl-passcode") && ![...persistent.values()].some((v) => v.includes(PASS))

test("first tries without a passcode so a remembered-device cookie can authorize", async () => {
    cookieSet = true
    assert.equal(await getRecipeFromChefClaude(["leek"], "Any"), "# Soup")
    assert.equal(promptCalls, 0)
    assert.equal(recipeCalls().length, 1)
    assert.equal(recipeCalls()[0].headers["x-app-passcode"], undefined)
    assert.equal(recipeCalls()[0].init.credentials, "same-origin")
    assert.deepEqual(JSON.parse(recipeCalls()[0].init.body), { ingredients: ["leek"], cuisine: "Any" })
})

test("on 401 asks for the passcode, retries, and keeps it in sessionStorage only", async () => {
    promptAnswer = `  ${PASS}  `
    assert.equal(await getRecipeFromChefClaude(["rice"], "Any"), "# Soup")
    assert.equal(promptCalls, 1)
    assert.equal(recipeCalls()[1].headers["x-app-passcode"], PASS)
    assert.equal(store.get("baileysbowl-passcode"), PASS)
    assert.equal(persistent.size, 0)
})

test("reuses this tab's passcode without prompting", async () => {
    store.set("baileysbowl-passcode", PASS)
    await getRecipeFromChefClaude(["rice"], "Any")
    assert.equal(promptCalls, 0)
    assert.equal(recipeCalls().length, 1)
    assert.equal(recipeCalls()[0].headers["x-app-passcode"], PASS)
})

test("remember: creates a session, then authorizes by cookie and stores no passcode", async () => {
    promptAnswer = PASS
    assert.equal(await getRecipeFromChefClaude(["rice"], "Any", { remember: true }), "# Soup")
    const sessionPost = fetchCalls.find((c) => c.url === "/api/session" && c.method === "POST")
    assert.equal(sessionPost.headers["x-app-passcode"], PASS)
    assert.equal(sessionPost.init.credentials, "same-origin")
    assert.equal(recipeCalls().at(-1).headers["x-app-passcode"], undefined, "retry uses the cookie, not the passcode")
    assert.ok(noPasscodeAnywhere(), "passcode must not be persisted when remembering")
})

test("remember: falls back to the passcode if remembering is unavailable", async () => {
    routes["POST /api/session"] = () => jsonResponse(503, { error: "Remember this device is not configured." })
    promptAnswer = PASS
    assert.equal(await getRecipeFromChefClaude(["rice"], "Any", { remember: true }), "# Soup")
    assert.equal(recipeCalls().at(-1).headers["x-app-passcode"], PASS)
    assert.equal(store.get("baileysbowl-passcode"), PASS)
})

test("remember with a wrong passcode sets no session and reports the error", async () => {
    promptAnswer = "wrong"
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any", { remember: true }), /Incorrect passcode/)
    assert.equal(cookieSet, false)
    assert.ok(noPasscodeAnywhere())
})

test("cancelled prompt stops after the single unauthenticated attempt", async () => {
    promptAnswer = null
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /passcode is needed/)
    assert.equal(recipeCalls().length, 1)
})

test("a stale tab passcode is cleared and re-asked once", async () => {
    store.set("baileysbowl-passcode", "old-rotated")
    promptAnswer = PASS
    assert.equal(await getRecipeFromChefClaude(["rice"], "Any"), "# Soup")
    assert.equal(promptCalls, 1)
    assert.equal(store.get("baileysbowl-passcode"), PASS)
})

test("ignores a passcode found in localStorage", async () => {
    persistent.set("baileysbowl-passcode", PASS)
    promptAnswer = "typed"
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /Incorrect passcode/)
    assert.equal(recipeCalls()[0].headers["x-app-passcode"], undefined)
})

test("forgetDevice clears the session cookie and this tab's passcode", async () => {
    cookieSet = true
    store.set("baileysbowl-passcode", PASS)
    await forgetDevice()
    assert.equal(cookieSet, false)
    assert.equal(store.has("baileysbowl-passcode"), false)
    const del = fetchCalls.find((c) => c.method === "DELETE")
    assert.equal(del.url, "/api/session")
    assert.equal(del.init.credentials, "same-origin")
})

test("getDeviceStatus reports server state and degrades safely", async () => {
    cookieSet = true
    assert.deepEqual(await getDeviceStatus(), { available: true, remembered: true, expiresAt: "2027-01-15T00:00:00.000Z" })
    routes["GET /api/session"] = async () => { throw new TypeError("Failed to fetch") }
    assert.deepEqual(await getDeviceStatus(), { available: false, remembered: false, expiresAt: null })
    routes["GET /api/session"] = () => new Response("Not found", { status: 404 })
    assert.equal((await getDeviceStatus()).available, false)
})

test("surfaces server validation messages", async () => {
    store.set("baileysbowl-passcode", PASS)
    routes["POST /api/recipe"] = () => jsonResponse(400, { error: "Unknown cuisine." })
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Thai"), /Unknown cuisine/)
    assert.equal(store.get("baileysbowl-passcode"), PASS, "passcode kept on non-401 errors")
})

test("handles Netlify's plain 429 rate-limit response", async () => {
    routes["POST /api/recipe"] = () => new Response("Too Many Requests", { status: 429 })
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /Too many requests/)
})

test("handles network failure", async () => {
    routes["POST /api/recipe"] = async () => { throw new TypeError("Failed to fetch") }
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /Couldn't reach Chef Bailey/)
})

test("rejects a success response without a recipe", async () => {
    routes["POST /api/recipe"] = () => jsonResponse(200, {})
    await assert.rejects(getRecipeFromChefClaude(["rice"], "Any"), /No recipe came back/)
})

test("never talks to Anthropic directly", async () => {
    cookieSet = true
    await getRecipeFromChefClaude(["rice"], "Any")
    assert.ok(fetchCalls.every((c) => !String(c.url).includes("anthropic.com")))
})

test("outgoing recipe request is de-duplicated (trim + case-insensitive, first kept)", async () => {
    cookieSet = true
    await getRecipeFromChefClaude(["Rice", "egg", " rice ", "EGG", "white rice", "brown rice", "White Rice"], "Any")
    assert.deepEqual(JSON.parse(recipeCalls()[0].init.body).ingredients, ["Rice", "egg", "white rice", "brown rice"])
})
