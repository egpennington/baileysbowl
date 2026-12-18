import React from "react";
import Notice from "./Notice";
import { warning, info } from "../src/notice";
import {
    MAX_CUPBOARD,
    MAX_INGREDIENTS,
    MAX_NAME_LENGTH,
    addToCupboard,
    renameInCupboard,
    removeFromCupboard,
    importIntoCupboard,
    includesIngredient,
    sameIngredient,
    selectMany,
    deselectMany,
    dedupeIngredients,
} from "../src/cupboard";
import {
    CATEGORIES,
    categoryOf,
    setCategory,
    removeCategory,
    groupByCategory,
    matchesSearch,
} from "../src/categories";

// Phones start with categories collapsed so the cupboard stays compact.
const startCollapsed = () =>
    typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches
        ? new Set(CATEGORIES.map((c) => c.id))
        : new Set();

// My Personal Cupboard: permanent ingredients, grouped by category. Ticking an item adds it to
// the current recipe; unticking removes it from the recipe. Neither changes the cupboard itself.
export default function Cupboard({ cupboard, setCupboard, categories, setCategories, ingredients, setIngredients }) {
    const [addNotice, setAddNotice] = React.useState(null);
    const [notice, setNotice] = React.useState(null); // selection / import feedback
    const [editing, setEditing] = React.useState(null); // { index, value, category, notice }
    const [query, setQuery] = React.useState("");
    const [collapsed, setCollapsed] = React.useState(startCollapsed);

    // Current-recipe ingredients not yet in the cupboard (unique, case-insensitive).
    const importable = ingredients.filter(
        (name, i) =>
            !includesIngredient(cupboard, name) &&
            ingredients.findIndex((other) => sameIngredient(other, name)) === i
    );

    const searching = query.trim() !== "";
    const groups = groupByCategory(cupboard, categories)
        .map((group) => ({ ...group, shown: group.items.filter((item) => matchesSearch(item.name, query)) }))
        .filter((group) => group.shown.length > 0);
    const shownNames = groups.flatMap((group) => group.shown.map((item) => item.name));
    const selectedInCupboard = cupboard.filter((name) => includesIngredient(ingredients, name)).length;

    function handleAdd(formData) {
        const result = addToCupboard(cupboard, formData.get("cupboard-item") ?? "");
        setAddNotice(warning(result.error));
        if (!result.error) setCupboard(result.cupboard);
    }

    function handleImport() {
        const result = importIntoCupboard(cupboard, importable);
        setCupboard(result.cupboard);
        setNotice(
            info(
                `Added ${result.added} ingredient${result.added === 1 ? "" : "s"} to your cupboard` +
                    (result.skipped ? ` (${result.skipped} skipped: duplicate, too long, or cupboard full).` : ".")
            )
        );
    }

    // Select a group (one item, a category, search results or everything): all or nothing.
    function select(names) {
        const result = selectMany(ingredients, names);
        setNotice(warning(result.error));
        if (!result.error) setIngredients(result.ingredients);
    }

    function deselect(names) {
        setNotice(null);
        setIngredients((prev) => deselectMany(prev, names));
    }

    function startEdit(name, index) {
        setEditing({ index, value: name, category: categoryOf(name, categories), notice: null });
    }

    function handleSaveEdit() {
        const oldName = cupboard[editing.index];
        const result = renameInCupboard(cupboard, editing.index, editing.value);
        if (result.error) return setEditing({ ...editing, notice: warning(result.error) });
        const newName = result.cupboard[editing.index];
        setCupboard(result.cupboard);
        // The manual category follows the ingredient to its new name.
        setCategories((prev) => setCategory(removeCategory(prev, oldName), newName, editing.category));
        // Keep a selected item selected under its new name, without creating a duplicate.
        setIngredients((prev) =>
            dedupeIngredients(prev.map((item) => (sameIngredient(item, oldName) ? newName : item)))
        );
        setEditing(null);
    }

    function handleDelete(name, index) {
        setCupboard(removeFromCupboard(cupboard, index));
        setCategories((prev) => removeCategory(prev, name));
        setNotice(null);
    }

    function toggleCategory(id, open) {
        if (searching) return; // search keeps matching categories open
        setCollapsed((prev) => {
            if (open === !prev.has(id)) return prev;
            const next = new Set(prev);
            if (open) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    return (
        <details className="cupboard" open>
            <summary>
                <h2>
                    My Personal Cupboard{" "}
                    <span className="cupboard-count">
                        ({cupboard.length} / {MAX_CUPBOARD} stored)
                    </span>
                </h2>
            </summary>

            <form className="cupboard-add" action={handleAdd}>
                <input
                    type="text"
                    name="cupboard-item"
                    placeholder="e.g. gochujang"
                    aria-label="Add to cupboard"
                    aria-describedby="cupboard-add-notice"
                    maxLength={MAX_NAME_LENGTH}
                />
                <button type="submit" className="secondary-button">Add to cupboard</button>
            </form>
            <Notice id="cupboard-add-notice" notice={addNotice} />

            {cupboard.length > 0 && (
                <div className="cupboard-toolbar">
                    <input
                        type="search"
                        className="search-input"
                        placeholder="Search cupboard"
                        aria-label="Search cupboard"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    <p className="selection-summary">
                        {selectedInCupboard} of {cupboard.length} selected · recipe uses {ingredients.length} /{" "}
                        {MAX_INGREDIENTS}
                    </p>
                </div>
            )}

            <div className="cupboard-actions" role="group" aria-label="Whole cupboard">
                <span className="actions-label">Whole cupboard:</span>
                <button type="button" className="secondary-button" disabled={!cupboard.length}
                    onClick={() => select(cupboard)}>
                    Select all
                </button>
                <button type="button" className="secondary-button" disabled={!cupboard.length}
                    onClick={() => deselect(cupboard)}>
                    Deselect all
                </button>
                {importable.length > 0 && (
                    <button type="button" className="secondary-button" onClick={handleImport}>
                        Import current ingredients ({importable.length})
                    </button>
                )}
            </div>

            {searching && (
                <div className="cupboard-actions search-actions" role="group" aria-label="Search results">
                    <span className="actions-label">Search results ({shownNames.length}):</span>
                    <button type="button" className="secondary-button" disabled={!shownNames.length}
                        onClick={() => select(shownNames)}>
                        Select {shownNames.length} shown
                    </button>
                    <button type="button" className="secondary-button" disabled={!shownNames.length}
                        onClick={() => deselect(shownNames)}>
                        Deselect {shownNames.length} shown
                    </button>
                </div>
            )}

            <Notice id="cupboard-notice" notice={notice} />

            {cupboard.length === 0 && (
                <p className="cupboard-empty">Your cupboard is empty. Add ingredients you usually keep on hand.</p>
            )}
            {searching && shownNames.length === 0 && (
                <p className="cupboard-empty">No cupboard ingredients match “{query.trim()}”.</p>
            )}

            {groups.map((group) => {
                const names = group.items.map((item) => item.name);
                const selected = names.filter((name) => includesIngredient(ingredients, name)).length;
                return (
                    <details
                        key={group.id}
                        className="category"
                        open={searching || !collapsed.has(group.id)}
                        onToggle={(e) => toggleCategory(group.id, e.currentTarget.open)}
                    >
                        <summary>
                            <span className="category-name">{group.label}</span>{" "}
                            <span className="category-count">
                                {searching
                                    ? `${group.shown.length} of ${names.length} shown`
                                    : `${selected} / ${names.length} selected`}
                            </span>
                        </summary>

                        {!searching && (
                            <div className="category-actions">
                                <button type="button" className="link-button"
                                    aria-label={`Select all ${group.label}`}
                                    onClick={() => select(names)}>
                                    Select category
                                </button>
                                <button type="button" className="link-button"
                                    aria-label={`Deselect all ${group.label}`}
                                    onClick={() => deselect(names)}>
                                    Deselect category
                                </button>
                            </div>
                        )}

                        <ul className="cupboard-grid">
                            {group.shown.map(({ name, index }) =>
                                editing?.index === index ? (
                                    <li key={name} className="cupboard-item editing">
                                        <form className="cupboard-edit" action={handleSaveEdit}>
                                            <input
                                                type="text"
                                                value={editing.value}
                                                onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                                                aria-label={`Rename ${name}`}
                                                aria-describedby="cupboard-edit-notice"
                                                maxLength={MAX_NAME_LENGTH}
                                                autoFocus
                                            />
                                            <select
                                                value={editing.category}
                                                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                                                aria-label={`Category for ${name}`}
                                            >
                                                {CATEGORIES.map((c) => (
                                                    <option key={c.id} value={c.id}>{c.label}</option>
                                                ))}
                                            </select>
                                            <button type="submit" className="icon-button" aria-label="Save">✓</button>
                                            <button type="button" className="icon-button" aria-label="Cancel"
                                                onClick={() => setEditing(null)}>✕</button>
                                        </form>
                                        <Notice id="cupboard-edit-notice" notice={editing.notice} />
                                    </li>
                                ) : (
                                    <li key={name} className="cupboard-item">
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={includesIngredient(ingredients, name)}
                                                onChange={(e) => (e.target.checked ? select([name]) : deselect([name]))}
                                            />
                                            <span className="item-name">{name}</span>
                                        </label>
                                        <span className="cupboard-item-actions">
                                            <button type="button" className="icon-button" aria-label={`Edit ${name}`}
                                                onClick={() => startEdit(name, index)}>
                                                ✎
                                            </button>
                                            <button type="button" className="icon-button"
                                                aria-label={`Delete ${name} from cupboard`}
                                                onClick={() => handleDelete(name, index)}>
                                                🗑
                                            </button>
                                        </span>
                                    </li>
                                )
                            )}
                        </ul>
                    </details>
                );
            })}
        </details>
    );
}
