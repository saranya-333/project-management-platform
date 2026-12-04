"""Pagination calculation helpers."""

import math


def compute_total_pages(total: int, limit: int) -> int:
    """Calculate total page count for a given total record count and page size."""
    if total <= 0 or limit <= 0:
        return 0
    return math.ceil(total / limit)
