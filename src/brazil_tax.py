"""2026 household purchase estimates using the published Brazil snapshot."""
from .region_tax import COVERAGE


BRAZIL_2026 = COVERAGE["brazil2026"]


def brazil_estimate(price, local_bps, regime, ipi_base=0, ipi_bps=0):
    """Express prices in minor units and rates in basis points."""
    def portion(base, rate):
        return (base * rate + 5000) // 10000

    local = portion(price, local_bps)
    ipi = portion(ipi_base, ipi_bps)
    base = price - local - ipi
    if base < 0:
        raise ValueError("Tax components exceed the purchase price")
    rates = BRAZIL_2026["federal"][regime]
    pis = portion(base, rates["pisBps"])
    cofins = portion(base, rates["cofinsBps"])
    if pis + cofins > base:
        raise ValueError("Tax components exceed the purchase price")
    return {"local": local, "ipi": ipi, "pis": pis, "cofins": cofins,
            "total": local + ipi + pis + cofins}
