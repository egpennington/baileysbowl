// Passcode check and "remember this device" sessions.
// A session is a stateless signed token in an HttpOnly cookie:
//   v1.<expiry unix seconds>.<random nonce>.<HMAC-SHA256 signature>
// The signing key is derived from SESSION_SECRET and APP_PASSCODE, so rotating
// either one invalidates every remembered device. The passcode is never stored.

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { json, isCrossSite, readCookie } from "./http.mjs"

export const SESSION_COOKIE = "__Host-bb_session"
export const SESSION_MAX_AGE = 30 * 24 * 60 * 60 // 30 days, in seconds
const VERSION = "v1"
const COOKIE_ATTRS = "Path=/; Secure; HttpOnly; SameSite=Strict"

export function passcodeMatches(provided, expected) {
    if (typeof provided !== "string" || provided.length === 0 || !expected) return false
    // Hash both sides so lengths match and comparison is constant-time.
    const a = createHash("sha256").update(provided).digest()
    const b = createHash("sha256").update(expected).digest()
    return timingSafeEqual(a, b)
}

export function sessionsEnabled(env) {
    return Boolean(env.SESSION_SECRET && env.APP_PASSCODE)
}

function signingKey(env) {
    const passcodeHash = createHash("sha256").update(env.APP_PASSCODE).digest()
    return createHmac("sha256", env.SESSION_SECRET)
        .update("baileysbowl-session-v1\0")
        .update(passcodeHash)
        .digest()
}

function sign(key, payload) {
    return createHmac("sha256", key).update(payload).digest("base64url")
}

export function createSessionToken(env, now = Date.now()) {
    const exp = Math.floor(now / 1000) + SESSION_MAX_AGE
    const nonce = randomBytes(16).toString("base64url")
    const payload = `${VERSION}.${exp}.${nonce}`
    return { token: `${payload}.${sign(signingKey(env), payload)}`, exp }
}

// Returns { exp } for a valid, unexpired token signed with the current key; otherwise null.
export function verifySessionToken(token, env, now = Date.now()) {
    if (!sessionsEnabled(env) || typeof token !== "string" || token.length > 200) return null
    const parts = token.split(".")
    if (parts.length !== 4) return null
    const [version, expStr, nonce, sig] = parts
    if (version !== VERSION || !/^\d{1,12}$/.test(expStr) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce)) {
        return null
    }

    const expected = Buffer.from(sign(signingKey(env), `${version}.${expStr}.${nonce}`))
    const given = Buffer.from(sig)
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null

    const exp = Number(expStr)
    const nowSec = Math.floor(now / 1000)
    if (exp <= nowSec || exp > nowSec + SESSION_MAX_AGE + 60) return null
    return { exp }
}

export function sessionFromRequest(req, env, now = Date.now()) {
    return verifySessionToken(readCookie(req, SESSION_COOKIE), env, now)
}

export function sessionCookie(token) {
    return `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_MAX_AGE}; ${COOKIE_ATTRS}`
}

export function clearedSessionCookie() {
    return `${SESSION_COOKIE}=; Max-Age=0; ${COOKIE_ATTRS}`
}

// /api/session
//   GET    -> { available, remembered, expiresAt }
//   POST   -> remember this device (requires x-app-passcode); sets the cookie
//   DELETE -> forget this device; clears the cookie
export function createSessionHandler({ env, now = () => Date.now() }) {
    return async function handler(req) {
        if (!["GET", "POST", "DELETE"].includes(req.method)) {
            return json(405, { error: "Method not allowed." })
        }
        if (isCrossSite(req)) {
            return json(403, { error: "Cross-site request rejected." })
        }

        if (req.method === "DELETE") {
            return json(200, { remembered: false }, { "Set-Cookie": clearedSessionCookie() })
        }

        const available = sessionsEnabled(env)

        if (req.method === "GET") {
            const session = sessionFromRequest(req, env, now())
            const hadCookie = readCookie(req, SESSION_COOKIE) !== null
            const headers = !session && hadCookie ? { "Set-Cookie": clearedSessionCookie() } : {}
            return json(
                200,
                {
                    available,
                    remembered: Boolean(session),
                    expiresAt: session ? new Date(session.exp * 1000).toISOString() : null,
                },
                headers
            )
        }

        // POST: remember this device
        if (!available) {
            return json(503, { error: "Remember this device is not configured." })
        }
        if (!passcodeMatches(req.headers.get("x-app-passcode"), env.APP_PASSCODE)) {
            return json(401, { error: "Incorrect passcode." })
        }
        const { token, exp } = createSessionToken(env, now())
        return json(
            200,
            { remembered: true, expiresAt: new Date(exp * 1000).toISOString() },
            { "Set-Cookie": sessionCookie(token) }
        )
    }
}
