"""Allergen normalization, alias mapping, and conservative allergen safety checks."""

from typing import Iterable, List, Optional, Tuple

CANONICAL_ALLERGENS = {
    "peanut",
    "tree_nut",
    "dairy",
    "egg",
    "gluten",
    "soy",
    "shellfish",
}

ALLERGEN_ALIASES = {
    # Peanut
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "peanut_oil": "peanut",
    "moongphali": "peanut",
    # Tree nuts
    "tree_nut": "tree_nut",
    "tree_nuts": "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "nut": "tree_nut",
    "nuts": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "kaju": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "badam": "tree_nut",
    "walnut": "tree_nut",
    "walnuts": "tree_nut",
    "pistachio": "tree_nut",
    "pistachios": "tree_nut",
    "hazelnut": "tree_nut",
    "pecan": "tree_nut",
    # Dairy
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "paneer": "dairy",
    "butter": "dairy",
    "ghee": "dairy",
    "cream": "dairy",
    "curd": "dairy",
    "yogurt": "dairy",
    "dahi": "dairy",
    # Egg
    "egg": "egg",
    "eggs": "egg",
    "anda": "egg",
    # Gluten
    "gluten": "gluten",
    "wheat": "gluten",
    "maida": "gluten",
    "barley": "gluten",
    "rye": "gluten",
    # Soy
    "soy": "soy",
    "soya": "soy",
    "soybean": "soy",
    "soybeans": "soy",
    "soya_sauce": "soy",
    "soy sauce": "soy",
    "tofu": "soy",
    # Shellfish
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
    "crustacean": "shellfish",
    "mollusc": "shellfish",
}


def normalize_allergen(raw: str) -> str:
    """Normalize an allergen string to its canonical form."""
    cleaned = raw.strip().lower().replace("-", "_").replace(" ", "_")
    if cleaned in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[cleaned]
    spaced = raw.strip().lower()
    if spaced in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[spaced]
    return cleaned


def normalize_allergen_list(allergens: Optional[Iterable[str]]) -> List[str]:
    """Normalize and deduplicate a list of allergen strings."""
    if not allergens:
        return []
    seen = []
    for item in allergens:
        if not item or not str(item).strip():
            continue
        norm = normalize_allergen(str(item))
        if norm not in seen:
            seen.append(norm)
    return seen


def check_dish_allergens(
    dish_allergens: Optional[List[str]],
    user_allergens: Optional[Iterable[str]],
) -> Tuple[bool, List[str]]:
    """
    Return (is_safe, conflicting_allergens).
    If the user has any allergens and the dish has missing (None) allergen data,
    conservatively reject the dish.
    """
    norm_user = set(normalize_allergen_list(user_allergens))
    if not norm_user:
        return True, []

    if dish_allergens is None:
        return False, ["unknown_allergen_metadata"]

    norm_dish = set(normalize_allergen_list(dish_allergens))
    conflicts = sorted(norm_user.intersection(norm_dish))
    return len(conflicts) == 0, conflicts
