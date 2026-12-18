// Notice helpers: a warning gets an icon and warning colours; info is plain.
export const warning = (text) => (text ? { text, tone: "warning" } : null)
export const info = (text) => (text ? { text, tone: "info" } : null)
