// Feedback shown directly below the control it relates to. The live region is always
// rendered so screen readers announce each new message; warnings get an icon and contrast.
export default function Notice({ id, notice }) {
    return (
        <div id={id} className="notice-slot" aria-live="polite" aria-atomic="true">
            {notice?.text && (
                <p className={`notice ${notice.tone === "warning" ? "notice-warning" : "notice-info"}`}>
                    {notice.tone === "warning" && (
                        <span className="notice-icon" aria-hidden="true">⚠️</span>
                    )}
                    <span>{notice.text}</span>
                </p>
            )}
        </div>
    );
}

