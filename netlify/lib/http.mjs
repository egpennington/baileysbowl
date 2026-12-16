// Shared HTTP helpers for the Netlify Functions.

export function json(status, body, extraHeaders = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            ...extraHeaders,
        },
    })
}

// Reject requests a browser marks as cross-site. Non-browser clients send neither header;
// they cannot carry the victim's cookie, so they are not a CSRF risk.
export function isCrossSite(req) {
    const site = req.headers.get("sec-fetch-site")
    if (site && site !== "same-origin" && site !== "none") return true
    const origin = req.headers.get("origin")
    if (origin && origin !== new URL(req.url).origin) return true
    return false
}

export function readCookie(req, name) {
    const header = req.headers.get("cookie")
    if (!header) return null
    for (const part of header.split(";")) {
        const i = part.indexOf("=")
        if (i !== -1 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
    }
    return null
}
