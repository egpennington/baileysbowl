// MainSection.jsx
import React from "react";
import ClaudeRecipe from "./ClaudeRecipe";
import IngredientsList from "./IngredientsList";
import { getRecipeFromChefClaude, getDeviceStatus, forgetDevice } from "../src/ai";

// Single source of truth for UI version label
import packageJson from "../package.json"
const APP_VERSION = packageJson.version;

export default function MainSection() {
    // Load ingredients from localStorage
    const [ingredients, setIngredients] = React.useState(() => {
        const saved = localStorage.getItem("baileysbowl-ingredients");
        return saved ? JSON.parse(saved) : [];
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

    function addIngredient(formData) {
        const newIngredient = formData.get("ingredient");
        if (!newIngredient) return;
        setIngredients((prev) => [...prev, newIngredient]);
    }

    // Start new recipe = full reset of current session
    function startNewRecipe() {
        setIngredients([]);
        setRecipe("");
        setCuisine("Any");
        setError("");
    }

    // Save current recipe into saved list
    function saveCurrentRecipe() {
        if (!recipe) return;

        const entry = {
            id: Date.now(),
            recipe,
            cuisine,
            ingredients,
            savedAt: new Date().toISOString(),
        };

        setSavedRecipes((prev) => [entry, ...prev]);
    }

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
                        name="ingredient"
                    />
                    <button>Add ingredient</button>
                </form>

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

                {ingredients.length > 0 && (
                    <IngredientsList
                        ref={recipeSection}
                        ingredients={ingredients}
                        getRecipe={getRecipe}
                        onStartNew={startNewRecipe}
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
                        recipe={recipe}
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
                                        <strong>
                                            {item.cuisine || "Any"} recipe
                                        </strong>
                                        <div className="saved-recipes-meta">
                                            Saved{" "}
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
