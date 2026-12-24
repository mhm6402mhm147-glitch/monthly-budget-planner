"""Onboarding, preset ledgers, portable files and profile preferences."""
import asyncio
from datetime import date
from decimal import Decimal, InvalidOperation
from babel.numbers import parse_decimal, NumberFormatError
from .ledger import convert_minor
from .money import to_minor
from pathlib import Path
import sqlite3

import flet as ft

from .pickers import LANGUAGE_OPTIONS, currency_options, search_picker
from .profiles import COUNTRIES, DEFAULT_COLORS, KINDS, THEMES, export_csv, import_csv, is_color, sections
from .taxes import fetch_tax
from .region_tax import snapshot
from .brazil_tax import BRAZIL_2026, brazil_estimate
from unicodedata import normalize, combining


class ProfileUI:
    def profile_reload(self, db=None):
        self.db = db or self.profiles.database(self.profiles.active)
        self.currency = self.db.setting("currency", "USD")
        self.language = self.db.setting("language", "en")
        self.lead_days = self.db.setting("bill_lead_days", 7)
        self.query = ""
        self.filters = {key: "" for key in self.filters}
        self.active = "dashboard"
        self.render()
        self.page.run_task(self.refresh_tax)

    def switch_profile(self, ident):
        self.profile_reload(self.profiles.switch(ident))

    def network_prompt(self):
        def select(allow):
            self.profiles.registry.set_setting("network_consent", allow)
            self.page.pop_dialog()
            self.render()
            if allow:
                self.page.run_task(self.refresh_tax)
                self.page.run_task(self.refresh_rates, True)
        self.page.show_dialog(ft.AlertDialog(
            modal=True, title=ft.Text(self.t("Permission to refresh rates")),
            content=self.note("Allow online tax and exchange-rate references? Financial records are not sent by rate lookups."),
            actions=[ft.TextButton(self.t("Keep rates offline"), on_click=lambda _: select(False)),
                     ft.FilledButton(self.t("Allow rate refresh"), on_click=lambda _: select(True))],
        ))

    def file_prompt(self, operation):
        def allow(_):
            self.page.pop_dialog()
            self.page.run_task(self.file_action, operation)
        self.page.show_dialog(ft.AlertDialog(
            modal=True, title=ft.Text(self.t("File access")),
            content=self.note("Allow access to the file you choose for import or export?"),
            actions=[ft.TextButton(self.t("Cancel"), on_click=lambda _: self.page.pop_dialog()),
                     ft.FilledButton(self.t("Allow"), on_click=allow)],
        ))

    async def refresh_tax(self):
        if not self.profiles.registry.setting("network_consent", False):
            return
        p = self.profiles.active
        key = (p["country"], p["region"])
        if key in self.tax_pending:
            return
        self.tax_pending.add(key)
        try:
            self.tax[key] = await asyncio.to_thread(fetch_tax, self.profiles.registry, *key)
        finally:
            self.tax_pending.discard(key)
            if self.active == "tax":
                self.render()

    def currency_picker(self, value, change=None):
        return search_picker(self.page, self.t, "Profile currency", currency_options(self.language),
                             value, rtl=self.rtl, on_change=change)

    def language_picker(self, change=None):
        return search_picker(self.page, self.t, "Language", LANGUAGE_OPTIONS, self.language,
                             rtl=self.rtl, on_change=change)

    def profile_controls(self, existing, currency=True, selected_currency=None):
        draft = {**existing}
        country = self.dropdown("Country", [(key, item["name"]) for key, item in COUNTRIES.items()],
                                draft.get("country", "US"))
        region = ft.TextField(label=self.t("State or province"), value=draft.get("region", ""), max_length=80)
        kind = self.dropdown("Profile type", [(name, name) for name in KINDS], draft.get("type", "Personal"))
        name = ft.TextField(label=self.t("Profile name"), value=draft.get("name", ""), max_length=80)
        code = self.currency_picker(selected_currency or self.currency)

        def region_hint():
            region.hint_text = ", ".join(COUNTRIES[country.value].get("regions", "").split(",")[:4])

        def change(_):
            region.value = ""
            region_hint()
            region.update()

        region_hint()
        country.on_select = change
        fields = [name, kind, country, region, *([code] if currency else [])]

        def values():
            if not name.value.strip():
                raise ValueError("Enter a profile name.")
            return name.value.strip(), kind.value, country.value, region.value.strip(), code.data

        return fields, values

    def profile_editor(self, creating=False):
        profile = self.profiles.active
        fields, values = self.profile_controls({} if creating else profile, creating)
        error = ft.Text(color="#943B33")

        def save(_):
            try:
                name, kind, country, region, currency = values()
                if creating:
                    db = self.profiles.create(name, kind, country, region, currency, self.language)
                else:
                    profile.update(name=name, type=kind, country=country, region=region)
                    self.profiles.save()
                    db = self.db
                self.page.pop_dialog()
                self.profile_reload(db)
            except ValueError as exc:
                error.value = self.t(str(exc))
                error.update()

        self.dialog("Create profile" if creating else "Edit profile", [*fields, error], save)

    async def file_action(self, operation):
        try:
            mobile_or_web = self.page.web or (self.page.platform and self.page.platform.is_mobile())
            if operation == "import":
                files = await self.picker.pick_files(file_type=ft.FilePickerFileType.CUSTOM,
                                                    allowed_extensions=["json", "csv"], with_data=True)
                if not files:
                    return
                selected = files[0]
                content = selected.bytes if selected.bytes is not None else Path(selected.path).read_bytes()
                text = bytes(content).decode("utf-8-sig")
                if selected.name.lower().endswith(".json"):
                    count = self.profiles.import_json(text)
                    self.file_status = f"Imported profiles: {count}"
                    self.profile_reload()
                    return
                count = import_csv(self.db, text, self.currency)
                self.file_status = f"Imported transactions: {count}"
            else:
                data = self.profiles.export() if operation == "json" else export_csv(self.db, self.currency)
                content = data.encode("utf-8")
                target = await self.picker.save_file(
                    file_name=f"budget-planner.{operation}", file_type=ft.FilePickerFileType.CUSTOM,
                    allowed_extensions=[operation], src_bytes=content,
                )
                if target is None:
                    return
                # Desktop Flet already writes src_bytes. Mobile uses the OS picker.
                self.file_status = "File saved." if not mobile_or_web else "File sent to the system save picker."
        except (OSError, ValueError, RuntimeError, TypeError, KeyError, AttributeError, sqlite3.Error) as exc:
            self.file_status = "File operation failed: " + str(exc)
        self.render()

    def onboarding(self):
        step = self.setup_step
        labels = ["Name your profile", "Choose a profile type", "Choose your country",
                  "Choose your state or province", "Choose your profile currency", "Choose your language",
                  "Choose your colors", "Explore the demo"]
        fields, _ = self.profile_controls(self.setup_values, selected_currency=self.setup_currency)
        error = ft.Text(color="#943B33")
        language = self.language_picker()
        theme = self.dropdown("Color scheme", [(name, name) for name in THEMES], self.setup_theme)
        controls = {
            0: [fields[0]], 1: [fields[1]], 2: [fields[2]], 3: [fields[3]],
            4: [fields[4]], 5: [language], 6: [theme],
            7: [self.note("The demo is a separate USD profile. You can return to it from the profile selector."),
                ft.Text("Income $3,550 · Expenses $2,131 · Net $1,419")],
        }[step]

        def advance(_):
            if step == 0 and not fields[0].value.strip():
                error.value = self.t("Enter a profile name.")
                error.update()
                return
            if step == 5:
                self.language = language.data
            elif step == 6:
                self.setup_theme = theme.value
            elif step == len(labels) - 1:
                self.finish_setup()
                return
            else:
                key = ("name", "type", "country", "region", "currency")[step]
                if key == "currency":
                    self.setup_currency = fields[4].data
                elif key == "country" and self.setup_values[key] != fields[step].value:
                    self.setup_values["region"] = ""
                if key != "currency":
                    self.setup_values[key] = fields[step].value
            self.setup_step += 1
            self.render()

        def back(_):
            self.setup_step -= 1
            self.render()

        fields[2].on_select = lambda _: None
        return [self.title(labels[step]), self.note(f"{step + 1} / {len(labels)}"), *controls, error,
                ft.Row([*([ft.TextButton(self.t("Back"), on_click=back)] if step else []),
                        ft.FilledButton(self.t("Open full demo" if step == len(labels) - 1 else "Continue"),
                                        on_click=advance)], wrap=True)]

    def finish_setup(self):
        demo = self.profiles.active
        data = self.setup_values
        theme = dict(zip(("primary", "accent", "background"), THEMES[self.setup_theme]))
        self.profiles.create(data["name"].strip(), data["type"], data["country"], data["region"],
                             self.setup_currency, self.language, {**theme, "scheme": self.setup_theme, "sections": {}})
        self.profiles.state["onboarded"] = True
        db = self.profiles.switch(demo["id"])
        db.set_setting("language", self.language)
        self.profile_reload(db)
        if self.profiles.registry.setting("network_consent", None) is None:
            self.network_prompt()

    def profiles_settings(self):
        profile = self.profiles.active
        options = [(item["id"], item["name"]) for item in self.profiles.state["profiles"]]
        return [
            self.panel("Profiles", [
                self.dropdown("Active profile", options, profile["id"], self.switch_profile),
                ft.Row([ft.TextButton(self.t("Create profile"), on_click=lambda _: self.profile_editor(True)),
                        ft.TextButton(self.t("Edit profile"), on_click=lambda _: self.profile_editor())], wrap=True),
            ]),
            self.panel("Review legacy amounts", [
                self.note("Earlier versions could save converted USD amounts. Updates preserve the numbers in a USD profile. The original entry may be unavailable."),
                self.note("Use original statements to correct affected values using Edit. Use separate profiles for different currencies."),
                self.dropdown("Go to records to edit", [(key, label) for key, label in self.section_nav()
                              if key in {"transactions", "subscriptions", "bills", "budgets", "debts", "goals", "accounts", "paychecks"}],
                              change=self.navigate),
            ]),
            self.panel("Permissions", [
                ft.TextButton(self.t("Change network permission"), on_click=lambda _: self.network_prompt())
            ]),
            self.panel("Files", [
                ft.Row([ft.TextButton(self.t(name), on_click=lambda _, op=op: self.file_prompt(op))
                        for name, op in (("Export JSON", "json"), ("Export CSV", "csv"), ("Import JSON or CSV", "import"))], wrap=True),
                ft.Text(self.t(self.file_status)),
            ]),
            self.panel("Color scheme", [
                self.dropdown("Preset colors", [(name, name) for name in THEMES], change=self.apply_theme),
                ft.TextButton(self.t("Custom section colors"), on_click=lambda _: self.color_editor()),
            ]),
        ]

    def apply_theme(self, name):
        if name in THEMES:
            profile = self.profiles.active
            profile["colors"] = {**profile["colors"], "scheme": name, **dict(zip(("primary", "accent", "background"), THEMES[name]))}
            self.profiles.save()
            self.render()

    def color_editor(self):
        profile = self.profiles.active
        theme = profile["colors"]
        options = [(key, label) for key, label in self.section_nav()]
        primary = ft.TextField(label=self.t("Primary color"), value=theme["primary"])
        accent = ft.TextField(label=self.t("Accent color"), value=theme["accent"])
        background = ft.TextField(label=self.t("Background"), value=theme["background"])
        color = ft.TextField(label=self.t("Section color"), value=theme["primary"])
        preview = ft.Container(height=20, bgcolor=color.value, border_radius=6)

        def channels():
            return [int(color.value[offset:offset + 2], 16) for offset in (1, 3, 5)]

        def sync_color(_=None):
            if is_color(color.value):
                preview.bgcolor = color.value
                for slider, value in zip(sliders, channels()):
                    slider.value = value
                self.page.update()

        def slider_color(_):
            color.value = "#" + "".join(f"{int(slider.value):02x}" for slider in sliders)
            preview.bgcolor = color.value
            self.page.update()

        sliders = [ft.Slider(min=0, max=255, divisions=255, value=value, on_change_end=slider_color)
                   for value in channels()]
        color.on_change = sync_color
        palette = ft.Column([color, preview, *(ft.Row([ft.Text(label, width=46), ft.Container(slider, expand=True)])
                                             for label, slider in zip(("Red", "Green", "Blue"), sliders))], tight=True)
        whole_profile = ft.Column([primary, accent, background], tight=True)
        palette.visible = False

        def show_target(value):
            whole_profile.visible = value == "profile"
            palette.visible = not whole_profile.visible
            if palette.visible:
                color.value = theme["sections"].get(value, theme["primary"])
                sync_color()
            self.page.update()

        target = self.dropdown("Section color", [("profile", "Whole profile"), *options], "profile", show_target)
        error = ft.Text(color="#943B33")

        def save(_):
            values = ([primary.value, accent.value, background.value] if target.value == "profile" else [color.value])
            if any(not is_color(value) for value in values):
                error.value = "Enter a color as #RRGGBB."
                error.update()
                return
            if target.value == "profile":
                profile["colors"] = {**theme, "scheme": "Custom", **dict(zip(("primary", "accent", "background"), values))}
            else:
                profile["colors"] = {**theme, "sections": {**theme["sections"], target.value: color.value}}
            self.profiles.save()
            self.page.pop_dialog()
            self.render()

        self.dialog("Color scheme", [target, whole_profile, palette, error], save)

    def preset_items(self):
        return sections(self.profiles.active, self.db.rows("presets"))

    def show_preset(self, key):
        self.preset = key
        self.navigate("presets")

    def preset_screen(self):
        section = next((row for row in self.preset_items() if row[0] == self.preset), None)
        if section is None:
            return [self.title("Select a preset section")]
        key, label, group = section
        rows = [row for row in self.db.rows("presets") if row["section"] == key]

        def edit(row=None):
            self.editor("presets", "Record", [
                ("name", "Name"), ("date", "Date"), ("amount", "Amount"),
                ("status", "Status", ("Planned", "In progress", "Completed")), ("notes", "Notes")
            ], row, defaults={"section": key, "date": date.today().isoformat(), "status": "Planned", "notes": ""})

        profile = self.profiles.active
        location = " · ".join(filter(None, [group, COUNTRIES.get(profile["country"], {}).get("name"), profile["region"]]))
        key = (profile["country"], profile["region"])
        rates, _ = self.tax.get(key, (self.profiles.registry.setting("tax_reference:" + ":".join(key)) or snapshot(*key), False))
        if key[0] == "BR":
            rates = snapshot(*key)
        estimator = bool(rates and rates["rates"] and group != "Previous presets" and self.preset.startswith(("tax/", "regional/")))
        return [self.title(label, location),
                *([self.panel("Estimate consumption tax", self.tax_estimate(rates["rates"], rates.get("requiresSelection", False)))] if estimator else []),
                self.panel("Records", [self.note(self.t("Total") + " " + self.money(sum(row["amount"] for row in rows))),
                    *[self.row(row["name"], " · ".join(filter(None, [row["date"], self.t(row["status"]), row["notes"]])),
                               self.money(row["amount"]), self.actions("presets", row, edit)) for row in rows]],
                    self.add_button("Record", edit))]

    def tax_estimate(self, rates, requires_selection=False):
        profile = self.profiles.active
        if profile["country"] == "BR":
            return self.brazil_tax_estimate(profile["region"])
        choices = [(str(index), f"{row['label']} · {row['rate']}%") for index, row in enumerate(rates)]
        base = ft.TextField(label=self.t("Taxable amount"), keyboard_type=ft.KeyboardType.NUMBER)
        result = ft.Text("")

        def calculate(_=None):
            try:
                if not (base.value or "").strip() or not selected.value:
                    result.value = ""
                else:
                    amount = to_minor(parse_decimal(base.value.strip(), locale=self.language))
                    rate = Decimal(str(rates[int(selected.value)]["rate"])) / 100
                    tax = convert_minor(amount, rate)
                    result.value = (self.t("Estimated tax") + ": " + self.money(tax) + " · " +
                                    self.t("Total including tax") + ": " + self.money(amount + tax))
            except (NumberFormatError, InvalidOperation, ValueError, OverflowError):
                result.value = self.t("Enter a valid amount.")
            result.update()

        selected = self.dropdown("State or territory" if requires_selection else "Applicable rate",
                                 choices, None if requires_selection else "0", calculate)
        base.on_change = calculate
        return [base, selected, result]

    def brazil_tax_estimate(self, region):
        data = BRAZIL_2026
        region = region.strip()
        states = data["states"]
        sao_paulo_state = next(row for row in states if row["abbreviation"] == "SP")

        def state_key(value):
            key = "".join(char for char in normalize("NFD", value.casefold()) if not combining(char))
            return key[:-6] if key.endswith(" state") else key

        def match_state(value):
            key = state_key(value)
            if not key:
                return None
            return next((row for row in states
                         if state_key(row["name"]) == key or row["abbreviation"].casefold() == key), None)

        def rate_text(row):
            return format(Decimal(row["icmsBps"]) / 100, "f")

        default_state = match_state(region) or sao_paulo_state

        def selected_state():
            return next((row for row in states if row["abbreviation"] == state_select.value), sao_paulo_state)

        def select_state(value):
            state_select.value = value
            icms.value = rate_text(next((row for row in states if row["abbreviation"] == value), sao_paulo_state))
            calculate()

        def number_field(label, value=""):
            return ft.TextField(label=self.t(label), value=value, keyboard_type=ft.KeyboardType.NUMBER,
                                expand=True, on_change=calculate)

        def hundredths(field, maximum):
            value = parse_decimal(field.value.strip(), locale=self.language) * 100
            if not value.is_finite() or not 0 <= value <= maximum or value != value.to_integral_value():
                raise ValueError("Invalid amount")
            return int(value)

        def calculate(_=None):
            goods = supply.value == "goods"
            icms.visible = ipi_base.visible = ipi_rate.visible = goods
            state_select.visible = goods
            iss.visible = not goods
            if goods:
                current = selected_state()
                if not region and current["abbreviation"] == "SP":
                    note = "São Paulo is the example when no state is selected. Its general internal ICMS rate is 18%."
                else:
                    note = f"{current['name']} general internal ICMS rate is preset at {rate_text(current)}%."
                state.value = self.t(note)
                if current.get("note"):
                    state.value += " " + self.t(current["note"])
                state.value += " " + self.t("Enter IPI only if separately charged and already included in the purchase price.")
            else:
                state.value = self.t("Municipal ISS generally ranges from 2% to 5%. Enter the rate applicable to the service.")
            result.value, breakdown.value = "", ""
            try:
                if price.value.strip():
                    amount = hundredths(price, 100_000_000_000)
                    rate = hundredths(icms if goods else iss, 10000 if goods else data["issBps"][1])
                    ipi_applies = goods and (ipi_base.value.strip() or ipi_rate.value.strip())
                    base = hundredths(ipi_base, 100_000_000_000) if ipi_applies else 0
                    product_rate = hundredths(ipi_rate, 100000) if ipi_applies else 0
                    tax = brazil_estimate(amount, rate, regime.value, base, product_rate)
                    result.value = (self.t("Estimated tax") + ": " + self.money(tax["total"]) + " · " +
                                    self.t("Total including tax") + ": " + self.money(amount))
                    local_label = "ICMS" if goods else "ISS"
                    breakdown.value = " · ".join(f"{label} {self.money(tax[item])}" for label, item in
                                                 ((local_label, "local"), ("PIS", "pis"), ("COFINS", "cofins")))
                    if ipi_applies:
                        breakdown.value += " · IPI " + self.money(tax["ipi"])
            except (NumberFormatError, InvalidOperation, ValueError, OverflowError):
                result.value = self.t("Enter an applicable rate and valid amounts to see the estimate.")
            form.update()

        price = number_field("Purchase price including tax")
        supply = self.dropdown("Supply type", [("goods", "Goods or ICMS-taxed supply"), ("services", "Municipal ISS service")], "goods", calculate)
        state_select = self.dropdown("State", [(row["abbreviation"], f"{row['name']} · {rate_text(row)}%") for row in states],
                                     default_state["abbreviation"], select_state)
        icms = number_field("Applicable ICMS rate (%)", rate_text(default_state))
        iss = number_field("Applicable municipal ISS rate (%)")
        iss.visible = False
        regime = self.dropdown("PIS/COFINS regime", [
            ("noncumulative", self.t("Non-cumulative") + " · 1.65% / 7.60%"),
            ("cumulative", self.t("Cumulative") + " · 0.65% / 3.00%"),
            ("excluded", "Exclude from this estimate"),
        ], "noncumulative", calculate)
        ipi_base = number_field("IPI taxable base (optional)")
        ipi_rate = number_field("IPI product rate from TIPI (%)")
        if not region and default_state["abbreviation"] == "SP":
            state_note = "São Paulo is the example when no state is selected. Its general internal ICMS rate is 18%."
        else:
            state_note = f"{default_state['name']} general internal ICMS rate is preset at {rate_text(default_state)}%."
        state = self.note(self.t(state_note)
                          + (" " + self.t(default_state["note"]) if default_state.get("note") else "")
                          + " " + self.t("Enter IPI only if separately charged and already included in the purchase price."))
        result, breakdown = ft.Text(), ft.Text()
        form = ft.Column([price, supply, state_select, icms, iss, regime, ipi_base, ipi_rate, state, result, breakdown])
        return [
            self.note("2026 estimate on a tax-inclusive purchase price. Enter the price paid or shown on the invoice."),
            form,
            self.note("The model excludes ICMS or ISS and separately charged IPI from the PIS/COFINS base. Credits, exemptions, special regimes and local surcharges can change the result."),
            self.note("2026 CBS (0.9%) and IBS (0.1%) are reform test rates and are excluded from the estimate."),
            ft.ExpansionTile(title=ft.Text(self.t("Official sources") + " · " + data["checked"]),
                             controls=[ft.TextButton(source["label"], url=source["url"]) for source in data["references"]]),
        ]

    def tax_screen(self):
        p = self.profiles.active
        key = (p["country"], p["region"])
        country = COUNTRIES.get(p["country"], {})
        saved, live = self.tax.get(key, (self.profiles.registry.setting("tax_reference:" + ":".join(key)) or snapshot(*key), False))
        status = ("Published IGST schedule · check amendments" if p["country"] == "IN" else "Live rates") if live else ("Showing cached rates" if saved.get("updated") else "Published reference · live check unavailable") if saved else (
            "Checking published rates…" if key in self.tax_pending else "Automatic rates unavailable for this jurisdiction.")
        if key[0] == "BR":
            saved, status = snapshot(*key), "2026 published tax snapshot"
        controls = [self.note(status)]
        if country:
            controls.append(ft.TextButton(country["authority"], url=country["url"]))
        if saved:
            if saved["rates"]:
                controls.extend(self.tax_estimate(saved["rates"], saved.get("requiresSelection", False)))
            if key[0] != "BR" and not saved.get("requiresSelection"):
                controls.extend(ft.Text(f"{rate['label']}: {rate['rate']}%") for rate in saved["rates"])
            if key[0] != "BR":
                controls.append(ft.TextButton(self.t("Source"), url=saved["source"]))
                controls.extend(ft.Text(str(label)) for label in (saved.get("effective"), saved.get("updated")) if label)
        return [self.title("Tax references", " · ".join(filter(None, [country.get("name"), p["region"]]))),
                self.panel("Tax references", controls),
                self.note("Consumption tax estimate. Check eligibility and effective dates with the relevant authority.")]
