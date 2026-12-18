import React from "react";
import {
    MAX_CUPBOARD,
    addToCupboard,
    renameInCupboard,
    removeFromCupboard,
    importIntoCupboard,
    includesIngredient,
    sameIngredient,
    selectIngredient,
    deselectIngredient,
    selectAll,
    deselectAll,
    dedupeIngredients,
} from "../src/cupboard";

// My Personal Cupboard: permanent ingredients. Ticking an item adds it to the current
// recipe; unticking removes it from the recipe. Neither changes the cupboard itself.
export default function Cupboard({ cupboard, setCupboard, ingredients, setIngredients }) {
    const [message, setMessage] = React.useState("");
    const [editing, setEditing] = React.useState(null); // { index, value }

    // Current-recipe ingredients not yet in the cupboard (unique, case-insensitive).
    const importable = ingredients.filter(
        (name, i) =>
            !includesIngredient(cupboard, name) &&
            ingredients.findIndex((other) => sameIngredient(other, name)) === i
    );

    function handleAdd(formData) {
        const result = addToCupboard(cupboard, formData.get("cupboard-item") ?? "");
        setMessage(result.error ?? "");
        if (!result.error) setCupboard(result.cupboard);
    }

    function handleImport() {
        const result = importIntoCupboard(cupboard, importable);
        setCupboard(result.cupboard);
        setMessage(
            `Added ${result.added} ingredient${result.added === 1 ? "" : "s"} to your cupboard` +
                (result.skipped ? ` (${result.skipped} skipped: duplicate, too long, or cupboard full).` : ".")
        );
    }

    function handleSaveEdit() {
        const oldName = cupboard[editing.index];
        const result = renameInCupboard(cupboard, editing.index, editing.value);
        if (result.error) return setMessage(result.error);
        const newName = result.cupboard[editing.index];
        setCupboard(result.cupboard);
        // Keep a selected item selected under its new name, without creating a duplicate.
        setIngredients((prev) =>
            dedupeIngredients(prev.map((item) => (sameIngredient(item, oldName) ? newName : item)))
        );
        setEditing(null);
        setMessage("");
    }

    function toggle(name, checked) {
        setIngredients((prev) => (checked ? selectIngredient(prev, name) : deselectIngredient(prev, name)));
    }

    return (
        <details className="cupboard" open>
            <summary>
                <h2>
                    My Personal Cupboard{" "}
                    <span className="cupboard-count">
                        ({cupboard.length}/{MAX_CUPBOARD})
                    </span>
                </h2>
            </summary>

            <form className="cupboard-add" action={handleAdd}>
                <input
                    type="text"
                    name="cupboard-item"
                    placeholder="e.g. gochujang"
                    aria-label="Add to cupboard"
                    maxLength={50}
                />
                <button type="submit" className="secondary-button">Add to cupboard</button>
            </form>

            <div className="cupboard-actions">
                <button type="button" className="secondary-button" disabled={!cupboard.length}
                    onClick={() => setIngredients((prev) => selectAll(prev, cupboard))}>
                    Select all
                </button>
                <button type="button" className="secondary-button" disabled={!cupboard.length}
                    onClick={() => setIngredients((prev) => deselectAll(prev, cupboard))}>
                    Deselect all
                </button>
                {importable.length > 0 && (
                    <button type="button" className="secondary-button" onClick={handleImport}>
                        Import current ingredients ({importable.length})
                    </button>
                )}
            </div>

            {message && <p className="cupboard-message" role="status">{message}</p>}

            {cupboard.length === 0 ? (
                <p className="cupboard-empty">Your cupboard is empty. Add ingredients you usually keep on hand.</p>
            ) : (
                <ul className="cupboard-grid">
                    {cupboard.map((name, index) => (
                        <li key={name} className="cupboard-item">
                            {editing?.index === index ? (
                                <form className="cupboard-edit" action={handleSaveEdit}>
                                    <input
                                        type="text"
                                        value={editing.value}
                                        onChange={(e) => setEditing({ index, value: e.target.value })}
                                        aria-label={`Rename ${name}`}
                                        maxLength={50}
                                        autoFocus
                                    />
                                    <button type="submit" aria-label="Save">✓</button>
                                    <button type="button" aria-label="Cancel" onClick={() => setEditing(null)}>✕</button>
                                </form>
                            ) : (
                                <>
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={includesIngredient(ingredients, name)}
                                            onChange={(e) => toggle(name, e.target.checked)}
                                        />{" "}
                                        {name}
                                    </label>
                                    <span className="cupboard-item-actions">
                                        <button type="button" aria-label={`Edit ${name}`}
                                            onClick={() => { setEditing({ index, value: name }); setMessage(""); }}>
                                            ✎
                                        </button>
                                        <button type="button" aria-label={`Delete ${name} from cupboard`}
                                            onClick={() => setCupboard(removeFromCupboard(cupboard, index))}>
                                            🗑
                                        </button>
                                    </span>
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </details>
    );
}
