// Server-side recipe logic for the Netlify Function.
// Kept separate from the handler so it can be tested with a mocked client.
// Never log request bodies, passcodes or the API key.

import { createHash, timingSafeEqual } from "node:crypto"

export const MODEL = "claude-haiku-5-5"
export const MAX_TOKENS = 4000
export const MAX_BODY_BYTES = 32768
export const MAX_INGREDIENTS = 150
export const MAX_INGREDIENT_LENGTH = 50
export const CUISINES = [
    "Any",
    "Korean",
    "Japanese",
    "Chinese",
    "Mexican",
    "Italian",
    "Vegetarian",
]

export const SYSTEM_PROMPT = `
You are an assistant that receives a list of ingredients that a user has and suggests a recipe they could make with some or all of those ingredients. You don't need to use every ingredient they mention in your recipe. The recipe can include additional ingredients they didn't mention, but try not to include too many extra ingredients.

If the user mentions a cuisine or style (for example: Korean, Japanese, Chinese, Mexican, Italian, Vegetarian), you should choose a recipe that clearly fits that cuisine.

Format your response in markdown to make it easier to render to a web page.
`

function json(status, body) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
        },
    })
}

function passcodeMatches(provided, expected) {
    if (typeof provided !== "string" || provided.length === 0) return false
    // Hash both sides so lengths match and comparison is constant-time.
    const a = createHash("sha256").update(provided).digest()
    const b = createHash("sha256").update(expected).digest()
    return timingSafeEqual(a, b)
}

export function validateRecipeRequest(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { ok: false, error: "Invalid request." }
    }

    const { ingredients, cuisine = "Any" } = body

    if (!Array.isArray(ingredients) || ingredients.length === 0) {
        return { ok: false, error: "Add at least one ingredient." }
    }
    if (ingredients.length > MAX_INGREDIENTS) {
        return { ok: false, error: `Use ${MAX_INGREDIENTS} ingredients or fewer.` }
    }

    const cleaned = []
    for (const item of ingredients) {
        if (typeof item !== "string") {
            return { ok: false, error: "Ingredients must be text." }
        }
        const trimmed = item.trim()
        if (trimmed.length === 0 || trimmed.length > MAX_INGREDIENT_LENGTH) {
            return {
                ok: false,
                error: `Each ingredient must be 1-${MAX_INGREDIENT_LENGTH} characters.`,
            }
        }
        cleaned.push(trimmed)
    }

    if (!CUISINES.includes(cuisine)) {
        return { ok: false, error: "Unknown cuisine." }
    }

    return { ok: true, ingredients: cleaned, cuisine }
}

export function buildUserMessage(ingredients, cuisine) {
    const cuisineLine =
        cuisine && cuisine !== "Any" ? `I would like a ${cuisine} style recipe. ` : ""
    return `${cuisineLine}I have ${ingredients.join(", ")}. Please give me a recipe you'd recommend I make!`
}

// Current models can return thinking blocks before the text, so read by type.
export function extractText(message) {
    if (!message || !Array.isArray(message.content)) return ""
    return message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n")
        .trim()
}

export function createRecipeHandler({ env, createClient, logger = console }) {
    return async function handler(req) {
        if (req.method !== "POST") {
            return json(405, { error: "Method not allowed." })
        }

        const apiKey = env.ANTHROPIC_API_KEY
        const passcode = env.APP_PASSCODE
        // Fail closed: never run without both secrets configured.
        if (!apiKey || !passcode) {
            logger.error("[recipe] Server not configured (missing secret).")
            return json(503, { error: "Recipe service is not configured." })
        }

        if (!passcodeMatches(req.headers.get("x-app-passcode"), passcode)) {
            return json(401, { error: "Incorrect passcode." })
        }

        const raw = await req.text()
        if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
            return json(413, { error: "Request too large." })
        }

        let body
        try {
            body = JSON.parse(raw)
        } catch {
            return json(400, { error: "Invalid request." })
        }

        const result = validateRecipeRequest(body)
        if (!result.ok) {
            return json(400, { error: result.error })
        }

        try {
            const client = createClient(apiKey)
            // Model, token cap and prompt are fixed server-side; the client cannot change them.
            const message = await client.messages.create({
                model: MODEL,
                max_tokens: MAX_TOKENS,
                output_config: { effort: "low" },
                system: SYSTEM_PROMPT,
                messages: [
                    {
                        role: "user",
                        content: buildUserMessage(result.ingredients, result.cuisine),
                    },
                ],
            })

            if (message.stop_reason === "refusal") {
                return json(422, {
                    error: "Chef Bailey couldn't make a recipe from that. Try different ingredients.",
                })
            }

            const recipe = extractText(message)
            if (!recipe) {
                logger.error(`[recipe] Empty response (stop_reason=${message.stop_reason}).`)
                return json(502, { error: "No recipe came back. Please try again." })
            }

            return json(200, { recipe })
        } catch (error) {
            // Log only status and type: never the error body, request or key.
            const status = typeof error?.status === "number" ? error.status : "none"
            const type = error?.error?.error?.type ?? error?.name ?? "unknown"
            logger.error(`[recipe] Upstream error status=${status} type=${type}`)

            if (status === 429 || status === 529) {
                return json(429, { error: "Chef Bailey is busy. Please try again shortly." })
            }
            return json(502, { error: "Recipe service is unavailable. Please try again later." })
        }
    }
}
