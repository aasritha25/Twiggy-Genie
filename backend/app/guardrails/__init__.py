"""Safety guardrails package."""

from app.guardrails.allergens import (
    CANONICAL_ALLERGENS,
    check_dish_allergens,
    normalize_allergen,
    normalize_allergen_list,
)
from app.guardrails.budget import check_budget, requires_high_value_confirmation
from app.guardrails.diet import SUPPORTED_DIETS, is_dish_diet_compatible, normalize_diet
from app.guardrails.sanitizer import sanitize_untrusted_text

__all__ = [
    "CANONICAL_ALLERGENS",
    "SUPPORTED_DIETS",
    "check_budget",
    "check_dish_allergens",
    "is_dish_diet_compatible",
    "normalize_allergen",
    "normalize_allergen_list",
    "normalize_diet",
    "requires_high_value_confirmation",
    "sanitize_untrusted_text",
]
