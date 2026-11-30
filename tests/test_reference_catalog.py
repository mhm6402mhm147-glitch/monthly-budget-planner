from unittest import TestCase
from unittest.mock import Mock, patch

from src.profiles import THEMES
from src.rates import CURRENCIES
from src.region_tax import COVERAGE, fetch_region, snapshot
from src.taxes import VatTable


class ReferenceCatalogTests(TestCase):
    def test_restored_options(self):
        self.assertEqual(len(set(CURRENCIES)), 154)
        self.assertTrue({"PKR", "INR", "USD", "XAF", "AFN", "VND"} <= set(CURRENCIES))
        self.assertEqual(list(THEMES), ["Teal & Gold", "Dark", "Ocean Blue", "Forest Green",
                                       "Rose & Blush", "Sunset", "System"])

    def test_state_snapshots_support_full_names_and_codes(self):
        self.assertEqual(len(COVERAGE["usStates"]), 51)
        for code, (name, rate) in COVERAGE["usStates"].items():
            self.assertEqual(snapshot("US", code), snapshot("US", name))
            self.assertEqual(snapshot("US", code)["rates"][0]["rate"], rate)
        self.assertEqual(snapshot("US", "Oregon")["rates"][0]["rate"], 0)
        self.assertEqual(snapshot("US", "DC")["rates"][0]["rate"], 6)

    @patch("src.region_tax.download")
    def test_us_live_table(self, download):
        download.return_value = Mock(text="<table><tr><td>New York</td><td>4%</td></tr></table>")
        self.assertEqual(fetch_region("US", "NY", VatTable)["rates"][0]["rate"], 4)

    @patch("src.region_tax.fbr_source")
    @patch("src.region_tax.pdf_text")
    def test_fbr_numeric_section_matches_publication(self, pdf, source):
        pdf.return_value = "There shall be charged a tax known as sales tax at the rate of 2 [eighteen] per cent of the value."
        published = snapshot("PK", "Punjab")
        source.return_value = (published["source"], published["effective"])
        result = fetch_region("PK", "Punjab", VatTable)
        self.assertEqual(result["rates"], published["rates"])

    @patch("src.region_tax.pdf_text")
    def test_cbic_schedule_parser_and_fallback_agree(self, pdf):
        published = snapshot("IN", "Delhi")
        pdf.return_value = "; ".join(f'{item["rate"]} per cent. in respect of goods specified in {item["label"].split(" · ")[1]}'
                                    for item in published["rates"])
        self.assertEqual(fetch_region("IN", "Delhi", VatTable)["rates"], published["rates"])
