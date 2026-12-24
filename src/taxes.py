"""Public authority tax references with validated and dated caching."""
from datetime import datetime, timezone
from html.parser import HTMLParser
from math import isfinite
from urllib.parse import urlparse
import os
import re

import requests
from .profiles import COUNTRIES
from .region_tax import snapshot, fetch_region, has_regional_feed


class VatTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.cells = []
        self.rows = []
        self.cell = None
        self.text = []
        self.skipped = False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skipped = True
        if tag == "tr":
            self.cells = []
        if tag in ("td", "th"):
            self.cell = []

    def handle_data(self, data):
        if self.skipped:
            return
        self.text.append(data)
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skipped = False
        if tag in ("td", "th") and self.cell is not None:
            self.cells.append("".join(self.cell).strip())
            self.cell = None
        if tag == "tr":
            self.rows.append(self.cells)


def fetch_tax(registry, country, region):
    key = "tax_reference:" + country + ":" + region
    reference = snapshot(country, region)
    if reference and (country == "BR" or reference.get("requiresSelection")):
        return reference, False
    try:
        provider = os.environ.get("BUDGET_TAX_FEED_URL")
        if provider:
            response = requests.get(provider, params={"country": country, "region": region}, timeout=(4, 6))
            response.raise_for_status()
            value = response.json()
        elif has_regional_feed(country, region):
            value = fetch_region(country, region, VatTable)
        elif country == "GB":
            source = COUNTRIES[country]
            response = requests.get(source["feed"], timeout=(4, 6))
            response.raise_for_status()
            table = VatTable()
            table.feed(response.json()["details"]["body"])
            rates = [
                {"label": "UK VAT · " + cells[0], "rate": float(cells[1][:-1])}
                for cells in table.rows if len(cells) >= 2 and
                re.fullmatch(r"(standard|reduced|zero) rate", cells[0], re.I) and
                re.fullmatch(r"\d+(\.\d+)?%", cells[1])
            ]
            value = {"rates": rates, "source": source["url"]}
        elif COUNTRIES.get(country, {}).get("euVat"):
            source = COUNTRIES[country]["euVat"]
            response = requests.get(source, timeout=(4, 6))
            response.raise_for_status()
            document = VatTable()
            document.feed(response.text)
            code = "EL" if country == "GR" else country
            rates = [{"label": cells[1] + " · standard VAT", "rate": float(cells[2].replace(",", "."))}
                     for cells in document.rows if len(cells) == 6 and cells[0] == code and
                     re.fullmatch(r"\d+(?:[.,]\d+)?", cells[2])]
            value = {"rates": rates, "source": source}
        else:
            rule = next((item for item in COUNTRIES.get(country, {}).get("sourceRules", []) if
                         not item.get("regions") or any(name.casefold() == region.strip().casefold() for name in item["regions"])), None)
            if not rule:
                raise ValueError("Automated feed unavailable")
            response = requests.get(rule["url"], timeout=(4, 6))
            response.raise_for_status()
            document = VatTable()
            document.feed(response.text)
            match = re.search(rule["pattern"], " ".join(" ".join(document.text).split()), re.I)
            if not match:
                raise ValueError("Published rate could not be verified")
            value = {"source": rule["url"], "rates": [{"label": rule["label"], "rate": float(match[1])}]}
        rates = value["rates"]
        source = value["source"]
        if not isinstance(rates, list) or not rates or len(rates) > 100 or urlparse(source).scheme != "https":
            raise ValueError("Invalid tax source")
        if not all(isinstance(item["label"], str) and type(item["rate"]) in (int, float)
                   and isfinite(item["rate"]) and 0 <= item["rate"] <= 100 for item in rates):
            raise ValueError("Invalid tax rate")
        result = {"rates": rates, "source": source, "updated": datetime.now(timezone.utc).isoformat(), "effective": value.get("effective")}
        registry.set_setting(key, result)
        return result, True
    except (requests.RequestException, ValueError, TypeError, KeyError, AttributeError):
        return registry.setting(key) or snapshot(country, region), False
