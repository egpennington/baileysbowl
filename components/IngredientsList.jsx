import React from "react";
import { MAX_INGREDIENTS } from "../src/cupboard";
import { matchesSearch } from "../src/categories";

export default function IngredientsList(props) {
  const [query, setQuery] = React.useState("");
  const total = props.ingredients.length;
  const overLimit = total > MAX_INGREDIENTS;

  // Search only filters what is shown; each item keeps its real position for removal.
  const shown = props.ingredients
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => matchesSearch(item, query));

  return (
    <>
      <section className="on-hand">
        <h2>
          Ingredients on hand{" "}
          <span className="ingredient-count">
            ({total} / {MAX_INGREDIENTS} for this recipe)
          </span>
          :
        </h2>

        <input
          type="search"
          className="search-input"
          placeholder="Search ingredients on hand"
          aria-label="Search ingredients on hand"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.trim() && (
          <p className="search-summary" aria-live="polite">
            Showing {shown.length} of {total}. Search does not change what is selected.
          </p>
        )}

        <ul className="ingredients-list" aria-live="polite">
          {shown.map(({ item, index }) => (
            <li key={`${index}-${item}`}>
              <span className="item-name">{item}</span>
              <button
                type="button"
                className="remove-ingredient icon-button"
                aria-label={`Remove ${item}`}
                title="Remove"
                onClick={() => props.onRemove(index)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </section>

      {total > 3 && (
        <div className="get-recipe-container">
          <div ref={props.ref} className="get-recipe-text">
            <h3>Ready for a recipe?</h3>
            <p>Generate a recipe from your list of ingredients.</p>
            <p className="pantry-note">
              Your ingredients are saved automatically on this device.
            </p>
            {overLimit && (
              <p className="notice notice-warning">
                <span className="notice-icon" aria-hidden="true">⚠️</span>
                <span>
                  A recipe can use up to {MAX_INGREDIENTS} ingredients. Remove {total - MAX_INGREDIENTS} to
                  continue.
                </span>
              </p>
            )}
          </div>

          <div className="recipe-buttons">
            <button onClick={props.getRecipe} disabled={props.isLoading || overLimit}>
              {props.isLoading ? "Chef Bailey is cooking…" : "Get a recipe"}
            </button>

            <button
              type="button"
              className="secondary-button"
              onClick={props.onStartNew}
            >
              Start new recipe
            </button>
          </div>
        </div>
      )}
    </>
  );
}
