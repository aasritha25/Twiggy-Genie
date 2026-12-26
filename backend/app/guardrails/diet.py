"""Dietary preference validation and dish compatibility checks."""

from typing import Set

SUPPORTED_DIETS: Set[str] = {"veg", "nonveg", "jain", "eggetarian"}

DIET_ALIASES = {
    "veg": "veg",
    "vegetarian": "veg",
    "nonveg": "nonveg",
    "non-veg": "nonveg",
    "non_veg": "nonveg",
    "jain": "jain",
    "eggetarian": "eggetarian",
    "egg": "eggetarian",
}


def normalize_diet(raw_diet: str) -> str:
    """Validate and normalize a user dietary preference."""
    key = (raw_diet or "").strip().lower()
    if key in DIET_ALIASES:
        return DIET_ALIASES[key]
    raise ValueError(
        f"Unsupported diet '{raw_diet}'. Must be one of: {sorted(SUPPORTED_DIETS)}"
    )


def is_dish_diet_compatible(
    user_diet: str,
    dish_veg_type: str,
    dish_jain_friendly: bool,
) -> bool:
    """Enforce veg, nonveg, jain, and eggetarian compatibility using structured fields."""
    diet = normalize_diet(user_diet)
    veg_type = (dish_veg_type or "").strip().lower()

    if diet == "veg":
        return veg_type == "veg"
    if diet == "jain":
        return veg_type == "veg" and bool(dish_jain_friendly)
    if diet == "eggetarian":
        return veg_type in ("veg", "egg")
    if diet == "nonveg":
        return veg_type in ("veg", "egg", "nonveg")
    return False
