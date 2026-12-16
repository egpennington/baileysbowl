// Runs the handler with the REAL Anthropic SDK, but a fake fetch.
// Verifies the exact HTTP request the SDK would send. Nothing leaves this machine.
import { test } from "node:test"
import assert from "node:assert/strict"
import Anthropic from "@anthropic-ai/sdk"
import { createRecipeHandler } from "../netlify/lib/recipe-core.mjs"

const FAKE_KEY = "test-key-not-real"
const PASSCODE = "open-sesame"

function makeSdkHandler(respond) {
    const sent = []
    const fakeFetch = async (url, init) => {
        sent.push({ url: String(url), init })
        const { status, body } = respond()
        return new Response(JSON.stringify(body), {
            status,
            headers: { "content-type": "application/json", "request-id": "req_test" },
        })
    }
    const logs = []
    const handler = createRecipeHandler({
        env: { ANTHROPIC_API_KEY: FAKE_KEY, APP_PASSCODE: PASSCODE },
        createClient: (apiKey) => new Anthropic({ apiKey, fetch: fakeFetch, maxRetries: 0 }),
        logger: { error: (...a) => logs.push(a.join(" ")) },
    })
    return { handler, sent, logs }
}

function post(body) {
    return new Request("https://example.test/api/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-app-passcode": PASSCODE },
        body: JSON.stringify(body),
    })
}

const okMessage = {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 120, output_tokens: 400 },
    content: [
        { type: "thinking", thinking: "", signature: "sig" },
        { type: "text", text: "# Tomato Egg Stir-Fry" },
    ],
}

test("SDK sends the expected request to the Messages API", async () => {
    const { handler, sent } = makeSdkHandler(() => ({ status: 200, body: okMessage }))
    const res = await handler(post({ ingredients: ["tomato", "egg"], cuisine: "Chinese" }))

    assert.equal(res.status, 200)
    assert.equal((await res.json()).recipe, "# Tomato Egg Stir-Fry")

    assert.equal(sent.length, 1)
    const { url, init } = sent[0]
    assert.equal(url, "https://api.anthropic.com/v1/messages")
    assert.equal(init.method, "POST")

    const headers = new Headers(init.headers)
    assert.equal(headers.get("x-api-key"), FAKE_KEY)
    assert.equal(headers.get("anthropic-version"), "2023-06-01")
    assert.equal(headers.get("x-app-passcode"), null, "passcode must not be forwarded")

    const body = JSON.parse(init.body)
    assert.equal(body.model, "claude-haiku-5-5")
    assert.equal(body.max_tokens, 4000)
    assert.deepEqual(body.output_config, { effort: "low" })
    assert.equal(body.temperature, undefined)
    assert.equal(body.messages[0].role, "user")
    assert.ok(!init.body.includes(FAKE_KEY), "key must not appear in the request body")
})

test("SDK credit-balance error becomes a generic 502 with secret-safe logs", async () => {
    const detail = "Your credit balance is too low to access the Anthropic API."
    const { handler, logs } = makeSdkHandler(() => ({
        status: 400,
        body: { type: "error", error: { type: "invalid_request_error", message: detail } },
    }))
    const res = await handler(post({ ingredients: ["rice"] }))
    assert.equal(res.status, 502)
    assert.ok(!(await res.text()).includes("credit"))

    const logged = logs.join("\n")
    assert.match(logged, /status=400 type=invalid_request_error/)
    assert.ok(!logged.includes(detail))
    assert.ok(!logged.includes(FAKE_KEY))
})

test("SDK authentication error (revoked key) becomes a generic 502", async () => {
    const { handler, logs } = makeSdkHandler(() => ({
        status: 401,
        body: { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } },
    }))
    const res = await handler(post({ ingredients: ["rice"] }))
    assert.equal(res.status, 502)
    assert.match(logs.join("\n"), /status=401 type=authentication_error/)
})

test("SDK rate-limit and overload errors become 429", async () => {
    for (const [status, type] of [
        [429, "rate_limit_error"],
        [529, "overloaded_error"],
    ]) {
        const { handler } = makeSdkHandler(() => ({
            status,
            body: { type: "error", error: { type, message: "busy" } },
        }))
        const res = await handler(post({ ingredients: ["rice"] }))
        assert.equal(res.status, 429, `upstream ${status}`)
    }
})
