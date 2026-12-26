"""Budget validation and high-value order threshold checks."""

from typing import Optional, Tuple

from app.config import get_settings


def check_budget(total_paise: int, budget_paise: Optional[int]) -> Tuple[bool, Optional[str]]:
    """Verify total_paise does not exceed an active budget_paise."""
    if budget_paise is None or budget_paise <= 0:
        return True, None
    if total_paise > budget_paise:
        return (
            False,
            f"Cart total ₹{total_paise / 100:.2f} exceeds budget ₹{budget_paise / 100:.2f}.",
        )
    return True, None


def requires_high_value_confirmation(total_paise: int) -> bool:
    """Return True when total exceeds ₹2,000 (200,000 paise)."""
    threshold = get_settings().high_value_threshold_paise
    return total_paise > threshold
