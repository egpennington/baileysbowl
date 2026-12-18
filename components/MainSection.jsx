// MainSection.jsx
import React from "react";
import ClaudeRecipe from "./ClaudeRecipe";
import IngredientsList from "./IngredientsList";
import Cupboard from "./Cupboard";
import Notice from "./Notice";
import { warning } from "../src/notice";
import { loadCategories, saveCategories } from "../src/categories";
import { getRecipeFromChefClaude, getDeviceStatus, forgetDevice } from "../src/ai";
import {
    loadCupboard,
    saveCupboard,
    removeIngredientAt,
    dedupeIngredients,
    addIngredientToList,
} from "../src/cupboard";
import {
    MAX_RECIPE_NAME,
    defaultRecipeName,
    displayName,
    findSavedByContent,
    saveRecipe,
    renameSavedRecipe,
} from "../src/recipes";

// Single source of truth for UI version label
import packageJson from "../package.json"
const APP_VERSION = packageJson.version;

export default function MainSection() {
    // Load ingredients from localStorage (legacy duplicates removed; first occurrence kept)
    const [ingredients, setIngredients] = React.useState(() => {
        const saved = localStorage.getItem("baileysbowl-ingredients");
        return saved ? dedupeIngredients(JSON.parse(saved)) : [];
    });

    // Load recipe from localStorage
    const [recipe, setRecipe] = React.useState(() => {
        return localStorage.getItem("baileysbowl-recipe") || "";
    });

    // Load cuisine from localStorage
    const [cuisine, setCuisine] = React.useState(() => {
        return localStorage.getItem("baileysbowl-cuisine") || "Any";
    });

    // Load saved recipes from localStorage
    const [savedRecipes, setSavedRecipes] = React.useState(() => {
        const saved = localStorage.getItem("baileysbowl-saved-recipes");
        return saved ? JSON.parse(saved) : [];
    });

    // Permanent cupboard, kept separate from the current recipe's ingredients
    const [cupboard, setCupboard] = React.useState(() => loadCupboard());
    React.useEffect(() => {
        saveCupboard(cupboard);
    }, [cupboard]);

    // Manual category choices (automatic categories are worked out from the name, not stored)
    const [categories, setCategories] = React.useState(() => loadCategories());
    React.useEffect(() => {
        saveCategories(categories);
    }, [categories]);

    const recipeSection = React.useRef(null);

    // Save ingredients to localStorage
    React.useEffect(() => {
        localStorage.setItem(
            "baileysbowl-ingredients",
            JSON.stringify(ingredients)
        );
    }, [ingredients]);

    // Save cuisine to localStorage
    React.useEffect(() => {
        localStorage.setItem("baileysbowl-cuisine", cuisine);
    }, [cuisine]);

    // Save recipe to localStorage
    React.useEffect(() => {
        if (!recipe) {
            localStorage.removeItem("baileysbowl-recipe");
        } else {
            localStorage.setItem("baileysbowl-recipe", recipe);
        }
    }, [recipe]);

    // Save savedRecipes list to localStorage
    React.useEffect(() => {
        localStorage.setItem(
            "baileysbowl-saved-recipes",
            JSON.stringify(savedRecipes)
        );
    }, [savedRecipes]);

    // Auto-scroll to recipe
    React.useEffect(() => {
        if (recipe !== "" && recipeSection.current !== null) {
            recipeSection.current.scrollIntoView();
        }
    }, [recipe]);

    const [isLoading, setIsLoading] = React.useState(false);
    const [error, setError] = React.useState("");

    // Remember-this-device status comes from the server (the cookie is HttpOnly).
    const [device, setDevice] = React.useState({ available: false, remembered: false, expiresAt: null });
    const [rememberDevice, setRememberDevice] = React.useState(false);

    React.useEffect(() => {
        getDeviceStatus().then(setDevice);
    }, []);

    async function getRecipe() {
        if (isLoading) return;
        setIsLoading(true);
        setError("");
        try {
            const recipeMarkdown = await getRecipeFromChefClaude(
                ingredients,
                cuisine,
                { remember: rememberDevice && device.available && !device.remembered }
            );
            setRecipe(recipeMarkdown);
        } catch (err) {
            setError(err.message || "Something went wrong. Please try again.");
        } finally {
            setIsLoading(false);
            setDevice(await getDeviceStatus());
        }
    }

    async function handleForgetDevice() {
        try {
            await forgetDevice();
            setRememberDevice(false);
        } catch (err) {
            setError(err.message);
        }
        setDevice(await getDeviceStatus());
    }

    const [addNotice, setAddNotice] = React.useState(null);

    function addIngredient(formData) {
        const result = addIngredientToList(ingredients, formData.get("ingredient") ?? "");
        setAddNotice(warning(result.error));
        if (!result.error) setIngredients(result.ingredients);
    }

    // Start new recipe = full reset of current session
    function startNewRecipe() {
        setIngredients([]);
        setRecipe("");
        setCuisine("Any");
        setError("");
    }

    // Save current recipe into saved list (skipped if the same recipe content is already saved)
    function saveCurrentRecipe(name) {
        if (!recipe) return;
        setSavedRecipes((prev) => saveRecipe(prev, { recipe, cuisine, ingredients, name }).savedRecipes);
    }

    // Rename a saved recipe in place
    const [renaming, setRenaming] = React.useState(null); // { id, value }
    function confirmRename() {
        setSavedRecipes((prev) => renameSavedRecipe(prev, renaming.id, renaming.value));
        setRenaming(null);
    }

    const alreadySaved = findSavedByContent(savedRecipes, recipe);

    // Delete a saved recipe by id
    function deleteSavedRecipe(id) {
        setSavedRecipes(prev => prev.filter(item => item.id !== id));
    }

    return (
        <>
            <main>
                <form className="add-ingredient-form" action={addIngredient}>
                    <input
                        type="text"
                        placeholder="e.g. oregeno"
                        aria-label="Add ingredient"
                        aria-describedby="add-ingredient-notice"
                        name="ingredient"
                    />
                    <button>Add ingredient</button>
                </form>
                <Notice id="add-ingredient-notice" notice={addNotice} />

                {/* Cuisine selector */}
                <section className="cuisine-selector">
                    <h2>What are you craving?</h2>
                    <div className="cuisine-selector-row">
                        <label htmlFor="cuisine-select">
                            Choose a cuisine style (optional):
                        </label>
                        <select
                            id="cuisine-select"
                            className="cuisine-select"
                            value={cuisine}
                            onChange={(e) => setCuisine(e.target.value)}
                        >
                            <option value="Any">Any cuisine</option>
                            <option value="Korean">Korean</option>
                            <option value="Japanese">Japanese</option>
                            <option value="Chinese">Chinese</option>
                            <option value="Mexican">Mexican</option>
                            <option value="Italian">Italian</option>
                            <option value="Vegetarian">Vegetarian</option>
                        </select>
                    </div>
                </section>

                <Cupboard
                    cupboard={cupboard}
                    setCupboard={setCupboard}
                    categories={categories}
                    setCategories={setCategories}
                    ingredients={ingredients}
                    setIngredients={setIngredients}
                />

                {ingredients.length > 0 && (
                    <IngredientsList
                        ref={recipeSection}
                        ingredients={ingredients}
                        getRecipe={getRecipe}
                        onStartNew={startNewRecipe}
                        onRemove={(index) => setIngredients((prev) => removeIngredientAt(prev, index))}
                        isLoading={isLoading}
                    />
                )}

                {error && (
                    <p className="recipe-error" role="alert">
                        {error}
                    </p>
                )}

                {recipe && (
                    <ClaudeRecipe
                        key={recipe}
                        recipe={recipe}
                        defaultName={defaultRecipeName(recipe, cuisine)}
                        savedAs={alreadySaved ? displayName(alreadySaved) : null}
                        onSave={saveCurrentRecipe}
                        onClose={() => setRecipe("")}
                    />
                )}

                {/* Saved recipes list */}
                {savedRecipes.length > 0 && (
                    <section className="saved-recipes">
                        <h2>Saved recipes</h2>
                        <ul className="saved-recipes-list">
                            {savedRecipes.map((item) => (
                                <li
                                    key={item.id}
                                    className="saved-recipes-item"
                                >
                                    <div>
                                        {renaming?.id === item.id ? (
                                            <form className="recipe-rename-form" action={confirmRename}>
                                                <input
                                                    type="text"
                                                    value={renaming.value}
                                                    onChange={(e) => setRenaming({ id: item.id, value: e.target.value })}
                                                    aria-label={`Rename ${displayName(item)}`}
                                                    maxLength={MAX_RECIPE_NAME}
                                                    autoFocus
                                                />
                                                <button type="submit" className="secondary-button">Save</button>
                                                <button type="button" className="secondary-button" onClick={() => setRenaming(null)}>
                                                    Cancel
                                                </button>
                                            </form>
                                        ) : (
                                            <strong>{displayName(item)}</strong>
                                        )}
                                        <div className="saved-recipes-meta">
                                            {item.cuisine || "Any"} · Saved{" "}
                                            {new Date(
                                                item.savedAt
                                            ).toLocaleString()}
                                        </div>
                                    </div>

                                    <div className="saved-recipes-actions">
                                        <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={() => setRecipe(item.recipe)}
                                        >
                                            View
                                        </button>
                                        <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={() => setRenaming({ id: item.id, value: displayName(item) })}
                                        >
                                            Rename
                                        </button>
                                        <button
                                            type="button"
                                            className="secondary-button danger-button"
                                            onClick={() => deleteSavedRecipe(item.id)}
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {/* Remember this device (hidden when the server has it disabled) */}
                {device.available && (
                    <section className="device-access">
                        {device.remembered ? (
                            <p>
                                This device is remembered until{" "}
                                {new Date(device.expiresAt).toLocaleDateString()}.{" "}
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={handleForgetDevice}
                                >
                                    Forget this device
                                </button>
                            </p>
                        ) : (
                            <label>
                                <input
                                    type="checkbox"
                                    checked={rememberDevice}
                                    onChange={(e) => setRememberDevice(e.target.checked)}
                                />{" "}
                                Remember this device for 30 days
                            </label>
                        )}
                    </section>
                )}
            </main>

            <footer className="app-footer">
                <p>
                    &copy; {new Date().getFullYear()} penningtonProgramming · Bailey&apos;s Bowl ·{" "}
                    <span className="version-label">v{APP_VERSION}</span>
                </p>
            </footer>
        </>
    );
}
