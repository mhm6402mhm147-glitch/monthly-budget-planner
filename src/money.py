"""Parse profile amounts without a dependency on exchange-rate quotes."""
from decimal import Decimal


def to_minor(value):
    amount = Decimal(value) * 100
    if not amount.is_finite() or not 0 <= amount <= 100_000_000_000 or amount != amount.to_integral_value():
        raise ValueError("Enter a non-negative amount with at most two decimal places.")
    return int(amount)


def to_units(minor):
    return Decimal(minor) / 100
