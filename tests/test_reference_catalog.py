import requests
from unittest import TestCase
from unittest.mock import Mock, patch

from src.brazil_tax import BRAZIL_2026, brazil_estimate
from src.profiles import THEMES
from src.rates import CURRENCIES
from src.region_tax import COVERAGE, fetch_region, snapshot
from src.taxes import VatTable


class ReferenceCatalogTests(TestCase):
    def test_restored_options(self):
        self.assertEqual(len(set(CURRENCIES)), 154)
        self.assertTrue({"PKR", "INR", "USD", "XAF", "AFN", "VND"} <= set(CURRENCIES))
        self.assertEqual(list(THEMES)[:7], ["Teal & Gold", "Dark", "Ocean Blue", "Forest Green",
                                       "Rose & Blush", "Sunset", "System"])
        self.assertEqual(len(THEMES), 11)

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


class OfflineTaxCoverageTests(TestCase):
    def test_every_profile_country_has_a_published_estimate(self):
        from src.profiles import COUNTRIES
        from src.taxes import fetch_tax

        registry = Mock()
        registry.setting.return_value = None
        with patch.dict("os.environ", {"BUDGET_TAX_FEED_URL": "https://reference.example"}), \
             patch("src.taxes.requests.get", side_effect=requests.ConnectionError):
            self.assertEqual(len(COUNTRIES), 41)
            for code in COUNTRIES:
                with self.subTest(country=code):
                    entry, live = fetch_tax(registry, code, "")
                    self.assertFalse(live)
                    self.assertFalse(entry["updated"])
                    self.assertTrue(entry["rates"])
                    self.assertTrue(entry["effective"])
        registry.set_setting.assert_not_called()

    def test_added_rates_and_subnational_selection(self):
        expected = dict(CH=8.1, NO=25, NZ=15, AE=5, SA=15, CN=13, JP=10, KR=10, SG=9,
                        BR=18, MX=16, ZA=15, NG=7.5, KE=16, BD=15, TR=20)
        for code, rate in expected.items():
            self.assertEqual(snapshot(code, "")["rates"][0]["rate"], rate)
        self.assertIn(BRAZIL_2026["checked"], snapshot("BR", "")["effective"])
        self.assertEqual(snapshot("BR", "São Paulo")["rates"][0]["rate"], 18)
        self.assertEqual(snapshot("CA", "Nova Scotia")["rates"][0]["rate"], 14)
        self.assertEqual(snapshot("US", "CA")["rates"][0]["rate"], 7.25)
        self.assertEqual(len(snapshot("US", "")["rates"]), 51)
        self.assertTrue(snapshot("US", "")["requiresSelection"])

    @patch("src.region_tax.download")
    def test_retrieved_rates_and_date_sensitive_context(self, download):
        download.return_value.text = "<p>Normal rate: 8,1 %</p>"
        self.assertEqual(fetch_region("CH", "", VatTable)["rates"][0]["rate"], 8.1)
        self.assertIsNone(fetch_region("BR", "", VatTable))
        download.assert_called_once()

    def test_brazil_uses_current_snapshot_even_with_a_stale_transition_cache(self):
        from src.taxes import fetch_tax

        registry = Mock()
        registry.setting.return_value = {"rates": [{"label": "CBS", "rate": 0.9}]}
        with patch("src.taxes.requests.get") as request:
            for state in ("", "São Paulo", "SP"):
                entry, live = fetch_tax(registry, "BR", state)
                self.assertFalse(live)
                self.assertEqual(entry["rates"][0]["rate"], 18)
            request.assert_not_called()

    def test_brazil_estimates_use_taxes_included_in_the_price(self):
        self.assertEqual(brazil_estimate(10000, 1800, "noncumulative"),
                         {"local": 1800, "ipi": 0, "pis": 135, "cofins": 623, "total": 2558})
        self.assertEqual(brazil_estimate(10000, 1800, "cumulative")["total"], 2099)
        self.assertEqual(brazil_estimate(10000, 500, "noncumulative")["total"], 1379)
        self.assertEqual(brazil_estimate(10000, 1800, "noncumulative", 5000, 1000)["total"], 3012)
        with self.assertRaises(ValueError):
            brazil_estimate(1000, 1800, "noncumulative", 10000, 10000)

    def test_brazil_state_table_has_all_27_states_with_corrected_rates(self):
        expected = {
            "AC": 1900, "AL": 2050, "AP": 1800, "AM": 2000, "BA": 2050, "CE": 2000,
            "DF": 2000, "ES": 1700, "GO": 1900, "MA": 2300, "MT": 1700, "MS": 1700,
            "MG": 1800, "PA": 1900, "PB": 2000, "PR": 1950, "PE": 2050, "PI": 2250,
            "RJ": 2000, "RN": 2000, "RS": 1700, "RO": 1950, "RR": 2000, "SC": 1700,
            "SP": 1800, "SE": 1900, "TO": 2000,
        }
        states = BRAZIL_2026["states"]
        self.assertEqual(len(states), 27)
        self.assertEqual({row["abbreviation"]: row["icmsBps"] for row in states}, expected)
        self.assertEqual([row["name"] for row in states],
                         ["Acre", "Alagoas", "Amapá", "Amazonas", "Bahia", "Ceará", "Distrito Federal",
                          "Espírito Santo", "Goiás", "Maranhão", "Mato Grosso", "Mato Grosso do Sul",
                          "Minas Gerais", "Pará", "Paraíba", "Paraná", "Pernambuco", "Piauí",
                          "Rio de Janeiro", "Rio Grande do Norte", "Rio Grande do Sul", "Rondônia",
                          "Roraima", "Santa Catarina", "São Paulo", "Sergipe", "Tocantins"])
        self.assertEqual(BRAZIL_2026["icmsBps"], 1800)
        self.assertEqual(BRAZIL_2026["checked"], "2026-12-07")
        self.assertTrue(any("barbieriadvogados.com/tabela-icms-2026" in ref["url"]
                            for ref in BRAZIL_2026["references"]))

    def test_brazil_state_estimate_spot_checks(self):
        # $100 of goods, non-cumulative regime, no IPI; totals in minor units.
        self.assertEqual(brazil_estimate(10000, 2300, "noncumulative"),
                         {"local": 2300, "ipi": 0, "pis": 127, "cofins": 585, "total": 3012})  # Maranhão 23%
        self.assertEqual(brazil_estimate(10000, 1900, "noncumulative"),
                         {"local": 1900, "ipi": 0, "pis": 134, "cofins": 616, "total": 2650})  # Acre 19%
        self.assertEqual(brazil_estimate(10000, 2000, "noncumulative"),
                         {"local": 2000, "ipi": 0, "pis": 132, "cofins": 608, "total": 2740})  # Roraima 20%
        self.assertEqual(brazil_estimate(10000, 1800, "noncumulative")["total"], 2558)  # São Paulo 18% still $25.58
