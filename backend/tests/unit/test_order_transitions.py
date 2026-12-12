import pytest

from app.core.exceptions import ConflictError
from app.services.order_service import ALLOWED_TRANSITIONS, compute_booster_earnings_cents, validate_transition

def test_allowed_transitions_match_spec():
    assert ALLOWED_TRANSITIONS["awaiting_payment"] == {"paid", "cancelled"}
    assert ALLOWED_TRANSITIONS["paid"] == {"assigned", "refunded"}
    assert ALLOWED_TRANSITIONS["assigned"] == {"in_progress", "refunded"}
    assert ALLOWED_TRANSITIONS["in_progress"] == {"completed", "refunded"}
    assert ALLOWED_TRANSITIONS["completed"] == {"refunded"}
    assert ALLOWED_TRANSITIONS["cancelled"] == set()
    assert ALLOWED_TRANSITIONS["refunded"] == set()

def test_valid_transitions_succeed():
    validate_transition("awaiting_payment", "paid")
    validate_transition("awaiting_payment", "cancelled")
    validate_transition("paid", "assigned")
    validate_transition("assigned", "in_progress")
    validate_transition("in_progress", "completed")
    for paid_state in ("paid", "assigned", "in_progress", "completed"):
        validate_transition(paid_state, "refunded")

def test_forbidden_transitions_raise_conflict():
    invalid_pairs = [
        ("awaiting_payment", "assigned"),
        ("awaiting_payment", "in_progress"),
        ("awaiting_payment", "completed"),
        ("awaiting_payment", "refunded"),
        ("paid", "in_progress"),
        ("paid", "completed"),
        ("paid", "cancelled"),
        ("assigned", "completed"),
        ("assigned", "cancelled"),
        ("in_progress", "cancelled"),
        ("completed", "cancelled"),
        ("completed", "in_progress"),
        ("cancelled", "paid"),
        ("cancelled", "refunded"),
        ("refunded", "paid"),
    ]
    for src, dst in invalid_pairs:
        with pytest.raises(ConflictError):
            validate_transition(src, dst)

def test_booster_earnings_cent_rounding():
    assert compute_booster_earnings_cents(10000, 70) == 7000
    assert compute_booster_earnings_cents(6250, 70) == 4375
    assert compute_booster_earnings_cents(1001, 33) == 330
    assert compute_booster_earnings_cents(0, 70) == 0
