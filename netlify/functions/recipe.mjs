// Netlify Function: server-side proxy for recipe generation.
// Secrets (set in Netlify, scoped to Functions only):
//   ANTHROPIC_API_KEY - Anthropic API key (never prefix with VITE_)
//   APP_PASSCODE      - shared passcode the app sends in the x-app-passcode header

import Anthropic from "@anthropic-ai/sdk"
import { createRecipeHandler } from "../lib/recipe-core.mjs"

const handler = createRecipeHandler({
    env: process.env,
    createClient: (apiKey) => new Anthropic({ apiKey, maxRetries: 1 }),
})

export default handler

export const config = {
    path: "/api/recipe",
    // Netlify returns 429 once an IP exceeds 10 requests per minute.
    rateLimit: {
        windowLimit: 10,
        windowSize: 60,
        aggregateBy: ["ip", "domain"],
    },
}
