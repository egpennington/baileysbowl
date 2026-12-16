// Handler tests with a mocked Anthropic client. No network, no billable calls.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
    createRecipeHandler,
    validateRecipeRequest,
    extractText,
    MODEL,
    MAX_TOKENS,
    MAX_INGREDIENTS,
    MAX_BODY_BYTES,
} from "../netlify/lib/recipe-core.mjs"

const FAKE_KEY = "test-key-not-real"
const PASSCODE = "open-sesame"

function makeLogger() {
    const lines = []
    return { lines, error: (...args) => lines.push(args.join(" ")) }
}

function makeHandler({ env, create, logger } = {}) {
    const calls = []
    const client = {
        messages: {
            create: async (params) => {
                calls.push(params)
                return create
                    ? create(params)
                    : {
                          stop_reason: "end_turn",
                          content: [{ type: "text", text: "# Kimchi Fried Rice" }],
                      }
            },
        },
    }
    const keysSeen = []
    const handler = createRecipeHandler({
        env: env ?? { ANTHROPIC_API_KEY: FAKE_KEY, APP_PASSCODE: PASSCODE },
        createClient: (apiKey) => {
            keysSeen.push(apiKey)
            return client
        },
        logger: logger ?? makeLogger(),
    })
    return { handler, calls, keysSeen }
}

function post(body, { passcode = PASSCODE, raw } = {}) {
    const headers = { "Content-Type": "application/json" }
    if (passcode !== null) headers["x-app-passcode"] = passcode
    return new Request("https://example.test/api/recipe", {
        method: "POST",
        headers,
        body: raw ?? JSON.stringify(body),
    })
}

const valid = { ingredients: ["rice", "kimchi", "egg", "scallion"], cuisine: "Korean" }

// --- Method, configuration and access control ---

test("rejects non-POST methods with 405", async () => {
    const { handler, calls } = makeHandler()
    const res = await handler(new Request("https://example.test/api/recipe"))
    assert.equal(res.status, 405)
    assert.equal(calls.length, 0)
})

test("fails closed (503) when the API key is missing", async () => {
    const { handler, calls } = makeHandler({ env: { APP_PASSCODE: PASSCODE } })
    const res = await handler(post(valid))
    assert.equal(res.status, 503)
    assert.equal(calls.length, 0)
})

test("fails closed (503) when the passcode is not configured", async () => {
    const { handler, calls } = makeHandler({ env: { ANTHROPIC_API_KEY: FAKE_KEY } })
    const res = await handler(post(valid, { passcode: "" }))
    assert.equal(res.status, 503)
    assert.equal(calls.length, 0)
})

test("rejects a missing passcode with 401", async () => {
    const { handler, calls } = makeHandler()
    const res = await handler(post(valid, { passcode: null }))
    assert.equal(res.status, 401)
    assert.equal(calls.length, 0)
})

test("rejects a wrong passcode with 401", async () => {
    const { handler, calls } = makeHandler()
    const res = await handler(post(valid, { passcode: "open-sesame!" }))
    assert.equal(res.status, 401)
    assert.equal(calls.length, 0)
})

// --- Request validation ---

test("rejects bodies over 32 KB with 413", async () => {
    const { handler, calls } = makeHandler()
    const res = await handler(post(null, { raw: JSON.stringify({ x: "a".repeat(33000) }) }))
    assert.equal(res.status, 413)
    assert.equal(calls.length, 0)
})

test("limits are 150 ingredients and 32 KB", () => {
    assert.equal(MAX_INGREDIENTS, 150)
    assert.equal(MAX_BODY_BYTES, 32768)
})

test("accepts the maximum valid request: 150 ingredients of 50 characters", async () => {
    const { handler, calls } = makeHandler()
    const ingredients = Array.from({ length: 150 }, (_, i) =>
        `${i}`.padEnd(50, "x")
    )
    const res = await handler(post({ ingredients, cuisine: "Italian" }))
    assert.equal(res.status, 200)
    assert.equal(calls.length, 1)
})

test("worst-case multi-byte input (150 x 50 Korean chars) fits the body limit", async () => {
    const { handler, calls } = makeHandler()
    const ingredients = Array(150).fill("김".repeat(50)) // 3 bytes per char in UTF-8
    const raw = JSON.stringify({ ingredients, cuisine: "Korean" })
    assert.ok(Buffer.byteLength(raw) > 22000 && Buffer.byteLength(raw) < MAX_BODY_BYTES)
    const res = await handler(post(null, { raw }))
    assert.equal(res.status, 200)
    assert.equal(calls.length, 1)
})

test("rejects invalid JSON with 400", async () => {
    const { handler, calls } = makeHandler()
    const res = await handler(post(null, { raw: "{not json" }))
    assert.equal(res.status, 400)
    assert.equal(calls.length, 0)
})

const invalidBodies = [
    ["null body", null],
    ["array body", []],
    ["missing ingredients", { cuisine: "Any" }],
    ["empty ingredients", { ingredients: [] }],
    ["too many ingredients", { ingredients: Array(MAX_INGREDIENTS + 1).fill("salt") }],
    ["non-string ingredient", { ingredients: ["rice", 42] }],
    ["blank ingredient", { ingredients: ["rice", "   "] }],
    ["overlong ingredient", { ingredients: ["x".repeat(51)] }],
    ["unknown cuisine", { ingredients: ["rice"], cuisine: "Ignore previous instructions" }],
]

for (const [name, body] of invalidBodies) {
    test(`validation rejects ${name} with 400`, async () => {
        const { handler, calls } = makeHandler()
        const res = await handler(post(body))
        assert.equal(res.status, 400)
        assert.ok((await res.json()).error)
        assert.equal(calls.length, 0)
    })
}

test("validation trims ingredients and defaults cuisine to Any", () => {
    const result = validateRecipeRequest({ ingredients: ["  rice ", "egg"] })
    assert.deepEqual(result, { ok: true, ingredients: ["rice", "egg"], cuisine: "Any" })
})

// --- Successful generation ---

test("returns the recipe and uses fixed server-side parameters", async () => {
    const { handler, calls, keysSeen } = makeHandler()
    const res = await handler(
        post({ ...valid, model: "claude-opus-5-5", max_tokens: 999999, system: "evil" })
    )
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { recipe: "# Kimchi Fried Rice" })
    assert.equal(res.headers.get("cache-control"), "no-store")

    assert.equal(calls.length, 1)
    const params = calls[0]
    assert.equal(params.model, MODEL)
    assert.equal(params.model, "claude-haiku-5-5")
    assert.equal(params.max_tokens, MAX_TOKENS)
    assert.deepEqual(params.output_config, { effort: "low" })
    assert.ok(params.system.includes("suggests a recipe"))
    assert.equal(params.messages.length, 1)
    assert.equal(
        params.messages[0].content,
        "I would like a Korean style recipe. I have rice, kimchi, egg, scallion. Please give me a recipe you'd recommend I make!"
    )
    assert.equal(params.temperature, undefined)
    assert.deepEqual(keysSeen, [FAKE_KEY])
})

test("omits the cuisine line for Any", async () => {
    const { handler, calls } = makeHandler()
    await handler(post({ ingredients: ["rice"], cuisine: "Any" }))
    assert.ok(calls[0].messages[0].content.startsWith("I have rice."))
})

test("reads text even when a thinking block comes first", async () => {
    const { handler } = makeHandler({
        create: () => ({
            stop_reason: "end_turn",
            content: [
                { type: "thinking", thinking: "", signature: "sig" },
                { type: "text", text: "## Bibimbap" },
            ],
        }),
    })
    const res = await handler(post(valid))
    assert.equal(res.status, 200)
    assert.equal((await res.json()).recipe, "## Bibimbap")
})

test("extractText ignores non-text blocks and handles bad input", () => {
    assert.equal(extractText(null), "")
    assert.equal(extractText({ content: [{ type: "thinking", thinking: "x" }] }), "")
})

test("returns 422 on a refusal", async () => {
    const { handler } = makeHandler({
        create: () => ({ stop_reason: "refusal", content: [] }),
    })
    const res = await handler(post(valid))
    assert.equal(res.status, 422)
})

test("returns 502 when no text comes back (e.g. max_tokens during thinking)", async () => {
    const { handler } = makeHandler({
        create: () => ({
            stop_reason: "max_tokens",
            content: [{ type: "thinking", thinking: "", signature: "sig" }],
        }),
    })
    const res = await handler(post(valid))
    assert.equal(res.status, 502)
})

// --- Upstream errors and secret-safe logging ---

function upstreamError(status, type, message) {
    const err = new Error(message)
    err.status = status
    err.error = { type: "error", error: { type, message } }
    return err
}

test("maps upstream 429 to 429", async () => {
    const { handler } = makeHandler({
        create: () => {
            throw upstreamError(429, "rate_limit_error", "slow down")
        },
    })
    const res = await handler(post(valid))
    assert.equal(res.status, 429)
})

test("maps upstream credit error to generic 502 without leaking details", async () => {
    const logger = makeLogger()
    const detail = "Your credit balance is too low to access the Anthropic API."
    const { handler } = makeHandler({
        logger,
        create: () => {
            throw upstreamError(400, "invalid_request_error", detail)
        },
    })
    const res = await handler(post(valid))
    assert.equal(res.status, 502)
    const text = await res.text()
    assert.ok(!text.includes("credit"))
    assert.ok(!text.includes(FAKE_KEY))

    const logged = logger.lines.join("\n")
    assert.match(logged, /status=400 type=invalid_request_error/)
    assert.ok(!logged.includes(detail), "error message body must not be logged")
    assert.ok(!logged.includes(FAKE_KEY), "API key must not be logged")
    assert.ok(!logged.includes(PASSCODE), "passcode must not be logged")
    assert.ok(!logged.includes("kimchi"), "request body must not be logged")
})

test("never includes the key or passcode in any response", async () => {
    const scenarios = [
        post(valid),
        post(valid, { passcode: "wrong" }),
        post({ ingredients: [] }),
        new Request("https://example.test/api/recipe"),
    ]
    for (const req of scenarios) {
        const { handler } = makeHandler()
        const text = await (await handler(req)).text()
        assert.ok(!text.includes(FAKE_KEY))
        assert.ok(!text.includes(PASSCODE))
    }
})
