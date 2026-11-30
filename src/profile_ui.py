"""Onboarding, preset ledgers, portable files and profile preferences."""
import asyncio
from datetime import date
from pathlib import Path
import sqlite3

import flet as ft

from .pickers import LANGUAGE_OPTIONS, currency_options, search_picker
from .profiles import COUNTRIES, DEFAULT_COLORS, KINDS, THEMES, export_csv, import_csv, is_color, sections
from .taxes import fetch_tax
from .region_tax import snapshot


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
        return [self.title(label, location),
                self.panel("Records", [self.note(self.t("Total") + " " + self.money(sum(row["amount"] for row in rows))),
                    *[self.row(row["name"], " · ".join(filter(None, [row["date"], self.t(row["status"]), row["notes"]])),
                               self.money(row["amount"]), self.actions("presets", row, edit)) for row in rows]],
                    self.add_button("Record", edit))]

    def tax_screen(self):
        p = self.profiles.active
        key = (p["country"], p["region"])
        country = COUNTRIES.get(p["country"], {})
        saved, live = self.tax.get(key, (snapshot(*key), False))
        status = ("Published IGST schedule · check amendments" if p["country"] == "IN" else "Live rates") if live else ("Showing cached rates" if saved.get("updated") else "Published reference · live check unavailable") if saved else (
            "Checking published rates…" if key in self.tax_pending else "Automatic rates unavailable for this jurisdiction.")
        controls = [self.note(status)]
        if country:
            controls.append(ft.TextButton(country["authority"], url=country["url"]))
        if saved:
            controls.extend(ft.Text(f"{rate['label']}: {rate['rate']}%") for rate in saved["rates"])
            controls.append(ft.TextButton(self.t("Source"), url=saved["source"]))
            controls.extend(ft.Text(str(label)) for label in (saved.get("effective"), saved.get("updated")) if label)
        return [self.title("Tax references", " · ".join(filter(None, [country.get("name"), p["region"]]))),
                self.panel("Tax references", controls),
                self.note("Reference only. Check eligibility and effective dates with the relevant authority.")]
