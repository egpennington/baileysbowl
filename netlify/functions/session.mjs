// Netlify Function: "remember this device" sessions.
// Secrets (Netlify, Production context only):
//   APP_PASSCODE   - shared passcode
//   SESSION_SECRET - random signing secret; if unset, remembering devices is disabled.
// Rotating either value signs out every remembered device (after a redeploy).

import { createSessionHandler } from "../lib/auth.mjs"

export default createSessionHandler({ env: process.env })

export const config = {
    path: "/api/session",
    // Limits passcode guessing on this endpoint too: 10 requests per minute per IP.
    rateLimit: {
        windowLimit: 10,
        windowSize: 60,
        aggregateBy: ["ip", "domain"],
    },
}
