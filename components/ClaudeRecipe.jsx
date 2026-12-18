import React from "react";
import ReactMarkdown from "react-markdown";
import { MAX_RECIPE_NAME } from "../src/recipes";

// savedAs: the saved name if this exact recipe is already saved (prevents duplicate saves).
export default function ClaudeRecipe({ recipe, defaultName, savedAs, onSave, onClose }) {
  const [naming, setNaming] = React.useState(false);
  const [name, setName] = React.useState(defaultName ?? "");

  function startNaming() {
    setName(defaultName ?? "");
    setNaming(true);
  }

  function confirmSave() {
    onSave(name);
    setNaming(false);
  }

  return (
    <section className="suggested-recipe-container" aria-live="polite">
      <header className="recipe-header">
        <h2>Chef Bailey Recommends:</h2>

        <div className="recipe-header-actions">
          {onSave && savedAs && (
            <span className="saved-as">Saved as “{savedAs}”</span>
          )}

          {onSave && !savedAs && !naming && (
            <button type="button" className="secondary-button" onClick={startNaming}>
              Save this recipe
            </button>
          )}

          {onClose && (
            <button type="button" className="secondary-button" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </header>

      {onSave && !savedAs && naming && (
        <form className="recipe-name-form" action={confirmSave}>
          <label>
            Recipe name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_RECIPE_NAME}
              autoFocus
            />
          </label>
          <button type="submit" className="secondary-button">Save</button>
          <button type="button" className="secondary-button" onClick={() => setNaming(false)}>
            Cancel
          </button>
        </form>
      )}

      <ReactMarkdown>{recipe}</ReactMarkdown>
    </section>
  );
}
