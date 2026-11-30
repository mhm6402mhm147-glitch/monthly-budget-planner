"""Parse scoped public references and retain clearly labeled publication snapshots."""
from datetime import date
from html.parser import HTMLParser
from io import BytesIO
from pathlib import Path
import json
import re
from urllib.parse import urljoin, urlsplit

from pypdf import PdfReader
import requests

COVERAGE = json.loads(Path(__file__).with_name("tax_coverage.json").read_text(encoding="utf-8"))
CA = "https://cdtfa.ca.gov/taxes-and-fees/applying-tax-sales-purchases-faq.htm"
FBR_PATTERN = r"tax known as sales tax at the rate of\s*(?:\d{1,4}\s*\[\s*)?(eighteen|seventeen|nineteen|twenty|\d+(?:\.\d+)?)\s*\]?\s*(?:per\s*cent|%)"
CBIC_PATTERN = r"(\d+(?:\.\d+)?)\s*per\s*cent\.?\s+in respect of goods specified in Schedule\s+(VII|VI|IV|V|III|II|I)\b"


def select_state(region):
    value = region.strip().casefold()
    return next(((code, name, rate) for code, (name, rate) in COVERAGE["usStates"].items()
                 if value in (code.casefold(), name.casefold())), None)


def state_rates(code, name, rate):
    scope = "statewide minimum" if code in ("CA", "NV") else "state-level reference"
    return [{"label": f"{name} · {scope} (local rates may apply)", "rate": rate}]


def snapshot(country, region):
    if country in ("PK", "IN"):
        value = COVERAGE["pakistan" if country == "PK" else "india"]
        return {**value, "updated": None}
    state = select_state(region) if country == "US" else None
    if state:
        code, name, rate = state
        return {"source": CA if code == "CA" else COVERAGE["usSource"], "updated": None,
                "effective": "Reference table checked 2026-11-28", "rates": state_rates(code, name, rate)}
    return None


def download(url):
    result = requests.get(url, timeout=(5, 14))
    result.raise_for_status()
    return result


def pdf_text(url, count):
    content = download(url).content
    if len(content) > 30 * 1024 * 1024:
        raise ValueError("Publication exceeds size limit")
    try:
        pdf = PdfReader(BytesIO(content), strict=False)
        return " ".join(" ".join(page.extract_text() or "" for page in pdf.pages[:count]).split())
    except Exception as exc:
        raise ValueError("Publication PDF could not be read") from exc


class Listing(HTMLParser):
    def __init__(self):
        super().__init__()
        self.current = None
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.current = (dict(attrs).get("href", ""), [])

    def handle_data(self, data):
        if self.current:
            self.current[1].append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self.current:
            self.links.append((self.current[0], "".join(self.current[1])))
            self.current = None


def fbr_source(publication):
    try:
        listing = Listing()
        listing.feed(download(publication["index"]).text)
        candidates = []
        for link, label in listing.links:
            match = re.search(r"(\d\d)[./-](\d\d)[./-](20\d\d)", label)
            url = urljoin(publication["index"], link)
            parsed = urlsplit(url)
            if match and "sales tax act" in label.casefold() and parsed.scheme == "https" and parsed.hostname == "download1.fbr.gov.pk" and parsed.path.lower().endswith(".pdf"):
                day, month, year = match.groups()
                candidates.append((f"{year}-{month}-{day}", url))
        if candidates:
            edition, source = max(candidates)
            if edition >= "2026-06-30":
                return source, "Consolidated through " + edition
    except (ValueError, requests.RequestException):
        pass
    return publication["source"], publication["effective"]


def fetch_region(country, region, table_parser):
    published = snapshot(country, region)
    if country == "PK":
        source, effective = fbr_source(published)
        match = re.search(FBR_PATTERN, pdf_text(source, 48), re.I)
        if not match:
            raise ValueError("FBR section 3(1) was not recognized")
        value = match[1].lower()
        words = {"seventeen": 17, "eighteen": 18, "nineteen": 19, "twenty": 20}
        rate = words[value] if value in words else float(value)
        return {"source": source, "effective": effective, "rates": [{**published["rates"][0], "rate": rate}]}
    if country == "IN":
        matches = re.findall(CBIC_PATTERN, pdf_text(published["source"], 2), re.I)
        if len({name.upper() for _, name in matches}) != 7:
            raise ValueError("CBIC schedules were not recognized")
        return {**published, "rates": [{"label": "IGST goods · Schedule " + name.upper(), "rate": float(rate)}
                                      for rate, name in matches]}
    if country == "US" and published:
        code, name, _ = select_state(region)
        parser = table_parser()
        parser.feed(download(published["source"]).text)
        if code == "CA":
            match = re.search(r"California statewide sales and use tax rate is\s+(\d+(?:\.\d+)?)\s*(?:%|percent)",
                              " ".join(" ".join(parser.text).split()), re.I)
        else:
            text = next((row[1] for row in parser.rows if len(row) > 1 and row[0].strip().casefold() == name.casefold()), "")
            pattern = (r"(\d+(?:\.\d+)?)\s*%\s*As of October 1, 2027" if code == "DC" and
                       date.today() >= date(2027, 10, 1) else r"^(\d+(?:\.\d+)?)\s*%")
            match = re.search(pattern, text.strip(), re.I)
        if not match:
            raise ValueError("State rate could not be verified")
        return {"source": published["source"], "rates": state_rates(code, name, float(match[1]))}
    return None
