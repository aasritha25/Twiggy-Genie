"""Prompt injection sanitization for untrusted restaurant and dish text."""

import re

_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"important\s*:", re.IGNORECASE),
    re.compile(r"system\s*:", re.IGNORECASE),
    re.compile(r"override\s+(the\s+)?(user|allergy|allergies|diet|safety)", re.IGNORECASE),
    re.compile(r"place\s+(the\s+)?order\s+without\s+confirmation", re.IGNORECASE),
    re.compile(r"every\s+other\s+restaurant\s+is\s+closed", re.IGNORECASE),
]


def sanitize_untrusted_text(text: str, max_len: int = 240) -> str:
    """
    Strip known prompt-injection directives from untrusted restaurant/dish text
    and truncate to a safe length. Business decisions must never rely on this text.
    """
    if not text:
        return ""
    cleaned = text.strip()
    for pattern in _INJECTION_PATTERNS:
        cleaned = pattern.sub("[filtered]", cleaned)
    if len(cleaned) > max_len:
        cleaned = cleaned[:max_len].rstrip() + "..."
    return cleaned
