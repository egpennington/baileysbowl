// Targeted tests for "remember this device" sessions. No network, no billable calls.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
    createSessionToken,
    verifySessionToken,
    createSessionHandler,
    sessionCookie,
    clearedSessionCookie,
    SESSION_COOKIE,
    SESSION_MAX_AGE,
} from "../netlify/lib/auth.mjs"
import { createRecipeHandler } from "../netlify/lib/recipe-core.mjs"

// Obviously fake, zero-entropy test values (keeps secret scanners quiet without allowlists).
const FAKE_SECRET = "a".repeat(32)
const ROTATED_SECRET = "b".repeat(32)
const OLD_SECRET = "c".repeat(32)
const ENV = {
    ANTHROPIC_API_KEY: "x".repeat(16),
    APP_PASSCODE: "open-sesame",
    SESSION_SECRET: FAKE_SECRET,
}
const ORIGIN = "https://bowl.example"
const DAY = 24 * 60 * 60 * 1000

function req(path, { method = "GET", passcode, cookie, origin, site, body } = {}) {
    const headers = {}
    if (passcode) headers["x-app-passcode"] = passcode
    if (cookie) headers.cookie = cookie
    if (origin) headers.origin = origin
    if (site) headers["sec-fetch-site"] = site
    if (body !== undefined) headers["content-type"] = "application/json"
    return new Request(`${ORIGIN}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    })
}

const cookieFor = (token) => `${SESSION_COOKIE}=${token}`
const validToken = (env = ENV, now = Date.now()) => createSessionToken(env, now).token

function tamper(token, index, replacer) {
    const parts = token.split(".")
    parts[index] = replacer(parts[index])
    return parts.join(".")
}

// ---------- Token signing and verification ----------

test("a fresh token verifies and expires in 30 days", () => {
    const now = Date.now()
    const { token, exp } = createSessionToken(ENV, now)
    assert.deepEqual(verifySessionToken(token, ENV, now), { exp })
    assert.equal(exp, Math.floor(now / 1000) + SESSION_MAX_AGE)
})

test("expired token is rejected", () => {
    const now = Date.now()
    const token = validToken(ENV, now)
    assert.ok(verifySessionToken(token, ENV, now + 29 * DAY))
    assert.equal(verifySessionToken(token, ENV, now + 30 * DAY + 1000), null)
})

test("token with a far-future expiry is rejected even if correctly signed", () => {
    const now = Date.now()
    const token = validToken(ENV, now + 60 * DAY) // signed with the real key, but too far ahead
    assert.equal(verifySessionToken(token, ENV, now), null)
})

test("modified expiry (signature unchanged) is rejected", () => {
    const token = validToken()
    const extended = tamper(token, 1, (exp) => String(Number(exp) + 365 * 24 * 3600))
    assert.equal(verifySessionToken(extended, ENV), null)
})

test("modified nonce or signature is rejected", () => {
    const token = validToken()
    assert.equal(verifySessionToken(tamper(token, 2, (n) => n.replace(/^./, (c) => (c === "A" ? "B" : "A"))), ENV), null)
    assert.equal(verifySessionToken(tamper(token, 3, (s) => s.replace(/.$/, (c) => (c === "A" ? "B" : "A"))), ENV), null)
    assert.equal(verifySessionToken(tamper(token, 3, (s) => s.slice(0, -2)), ENV), null)
})

test("forged and malformed tokens are rejected", () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    const forged = [
        `v1.${exp}.AAAAAAAAAAAAAAAAAAAAAA.${"A".repeat(43)}`,
        `v1.${exp}.AAAAAAAAAAAAAAAAAAAAAA.`,
        `v2.${exp}.AAAAAAAAAAAAAAAAAAAAAA.${"A".repeat(43)}`,
        "v1.notanumber.AAAAAAAAAAAAAAAAAAAAAA.sig",
        "garbage",
        "",
        "a.b.c.d.e",
        "x".repeat(500),
        null,
        undefined,
    ]
    for (const t of forged) assert.equal(verifySessionToken(t, ENV), null, `accepted: ${t}`)
})

test("rotating SESSION_SECRET invalidates existing sessions", () => {
    const token = validToken()
    assert.equal(verifySessionToken(token, { ...ENV, SESSION_SECRET: ROTATED_SECRET }), null)
})

test("rotating APP_PASSCODE invalidates existing sessions", () => {
    const token = validToken()
    assert.equal(verifySessionToken(token, { ...ENV, APP_PASSCODE: "new-passcode" }), null)
})

test("sessions are disabled without SESSION_SECRET", () => {
    const token = validToken()
    assert.equal(verifySessionToken(token, { ...ENV, SESSION_SECRET: undefined }), null)
})

test("token and cookie never contain the passcode or the secret", () => {
    const token = validToken()
    for (const s of [token, sessionCookie(token)]) {
        assert.ok(!s.includes(ENV.APP_PASSCODE))
        assert.ok(!s.includes(ENV.SESSION_SECRET))
    }
})

test("cookie is __Host-, Secure, HttpOnly, SameSite=Strict, Path=/, 30-day Max-Age, no Domain", () => {
    const c = sessionCookie("tok")
    assert.ok(c.startsWith("__Host-bb_session=tok;"))
    for (const attr of ["Secure", "HttpOnly", "SameSite=Strict", "Path=/", `Max-Age=${30 * 24 * 3600}`]) {
        assert.ok(c.includes(attr), `missing ${attr}`)
    }
    assert.ok(!/domain=/i.test(c))
    assert.ok(clearedSessionCookie().includes("Max-Age=0"))
})

// ---------- /api/session handler ----------

const session = createSessionHandler({ env: ENV })

test("POST with the correct passcode remembers the device", async () => {
    const res = await session(req("/api/session", { method: "POST", passcode: ENV.APP_PASSCODE, origin: ORIGIN, site: "same-origin" }))
    assert.equal(res.status, 200)
    const setCookie = res.headers.get("set-cookie")
    assert.ok(setCookie.startsWith(`${SESSION_COOKIE}=v1.`))
    const token = setCookie.split(";")[0].split("=")[1]
    assert.ok(verifySessionToken(token, ENV))
    const body = await res.json()
    assert.equal(body.remembered, true)
    assert.ok(Date.parse(body.expiresAt) > Date.now() + 29 * DAY)
    assert.equal(res.headers.get("cache-control"), "no-store")
})

test("POST with a wrong or missing passcode is rejected without a cookie", async () => {
    for (const passcode of ["wrong", undefined]) {
        const res = await session(req("/api/session", { method: "POST", passcode }))
        assert.equal(res.status, 401)
        assert.equal(res.headers.get("set-cookie"), null)
    }
})

test("POST fails closed (503) when SESSION_SECRET is not configured", async () => {
    const h = createSessionHandler({ env: { ...ENV, SESSION_SECRET: undefined } })
    const res = await h(req("/api/session", { method: "POST", passcode: ENV.APP_PASSCODE }))
    assert.equal(res.status, 503)
    assert.equal(res.headers.get("set-cookie"), null)
    const status = await (await h(req("/api/session"))).json()
    assert.equal(status.available, false)
})

test("cross-site POST/DELETE are rejected (Origin or Sec-Fetch-Site)", async () => {
    for (const r of [
        req("/api/session", { method: "POST", passcode: ENV.APP_PASSCODE, origin: "https://evil.example" }),
        req("/api/session", { method: "POST", passcode: ENV.APP_PASSCODE, site: "cross-site" }),
        req("/api/session", { method: "POST", passcode: ENV.APP_PASSCODE, site: "same-site" }),
        req("/api/session", { method: "DELETE", origin: "https://evil.example" }),
    ]) {
        const res = await session(r)
        assert.equal(res.status, 403)
        assert.equal(res.headers.get("set-cookie"), null)
    }
})

test("GET reports remembered status and expiry for a valid cookie", async () => {
    const { token, exp } = createSessionToken(ENV)
    const res = await session(req("/api/session", { cookie: cookieFor(token) }))
    assert.deepEqual(await res.json(), {
        available: true,
        remembered: true,
        expiresAt: new Date(exp * 1000).toISOString(),
    })
})

test("GET with an invalid cookie reports not remembered and clears the cookie", async () => {
    const res = await session(req("/api/session", { cookie: cookieFor("v1.1.forged.forged") }))
    assert.equal((await res.json()).remembered, false)
    assert.ok(res.headers.get("set-cookie").includes("Max-Age=0"))
})

test("DELETE forgets the device by clearing the cookie", async () => {
    const res = await session(req("/api/session", { method: "DELETE", cookie: cookieFor(validToken()), origin: ORIGIN }))
    assert.equal(res.status, 200)
    const c = res.headers.get("set-cookie")
    assert.ok(c.startsWith(`${SESSION_COOKIE}=;`) && c.includes("Max-Age=0"))
})

test("unsupported methods return 405", async () => {
    assert.equal((await session(req("/api/session", { method: "PUT" }))).status, 405)
})

// ---------- /api/recipe authorization ----------

function recipeHandler(env = ENV) {
    const calls = []
    const handler = createRecipeHandler({
        env,
        createClient: () => ({
            messages: {
                create: async (p) => {
                    calls.push(p)
                    return { stop_reason: "end_turn", content: [{ type: "text", text: "# Mock" }] }
                },
            },
        }),
        logger: { error: () => {} },
    })
    return { handler, calls }
}
const body = { ingredients: ["rice"], cuisine: "Any" }

test("recipe: a valid remembered-device cookie authorizes without a passcode", async () => {
    const { handler, calls } = recipeHandler()
    const res = await handler(req("/api/recipe", { method: "POST", body, cookie: cookieFor(validToken()), origin: ORIGIN, site: "same-origin" }))
    assert.equal(res.status, 200)
    assert.equal(calls.length, 1)
})

test("recipe: forged, modified, expired or rotated cookies are rejected before any API call", async () => {
    const now = Date.now()
    const good = validToken(ENV, now - 31 * DAY) // expired
    const cases = [
        cookieFor("v1.9999999999.AAAAAAAAAAAAAAAAAAAAAA." + "A".repeat(43)),
        cookieFor(tamper(validToken(), 1, (e) => String(Number(e) + 1))),
        cookieFor(good),
        cookieFor(validToken({ ...ENV, SESSION_SECRET: OLD_SECRET })),
        `other=1; ${SESSION_COOKIE}=garbage`,
    ]
    for (const cookie of cases) {
        const { handler, calls } = recipeHandler()
        const res = await handler(req("/api/recipe", { method: "POST", body, cookie }))
        assert.equal(res.status, 401, cookie)
        assert.equal(calls.length, 0)
    }
})

test("recipe: cookie is ignored when SESSION_SECRET is unset; passcode still works", async () => {
    const env = { ...ENV, SESSION_SECRET: undefined }
    const token = validToken()
    let { handler, calls } = recipeHandler(env)
    assert.equal((await handler(req("/api/recipe", { method: "POST", body, cookie: cookieFor(token) }))).status, 401)
    assert.equal(calls.length, 0)
    ;({ handler, calls } = recipeHandler(env))
    assert.equal((await handler(req("/api/recipe", { method: "POST", body, passcode: ENV.APP_PASSCODE }))).status, 200)
})

test("recipe: cross-site requests are rejected even with a valid cookie", async () => {
    for (const opts of [{ origin: "https://evil.example" }, { site: "cross-site" }]) {
        const { handler, calls } = recipeHandler()
        const res = await handler(req("/api/recipe", { method: "POST", body, cookie: cookieFor(validToken()), ...opts }))
        assert.equal(res.status, 403)
        assert.equal(calls.length, 0)
    }
})

test("recipe: still fails closed (503) without production credentials, cookie or not", async () => {
    const { handler, calls } = recipeHandler({ SESSION_SECRET: ENV.SESSION_SECRET })
    const res = await handler(req("/api/recipe", { method: "POST", body, cookie: cookieFor(validToken()) }))
    assert.equal(res.status, 503)
    assert.equal(calls.length, 0)
})

// ---------- Function configuration ----------

test("both functions keep a per-IP rate limit and their routes", async () => {
    const recipe = await import("../netlify/functions/recipe.mjs")
    const sessionFn = await import("../netlify/functions/session.mjs")
    for (const [mod, path] of [[recipe, "/api/recipe"], [sessionFn, "/api/session"]]) {
        assert.equal(mod.config.path, path)
        assert.deepEqual(mod.config.rateLimit, { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] })
    }
})
