"""Shared test fixtures."""

import pytest

from backend.app.core.rate_limit import limiter


@pytest.fixture(autouse=True)
def clear_rate_limiter():
    """Keep tests independent of request counts from other tests."""
    limiter.hits.clear()
    yield
    limiter.hits.clear()
