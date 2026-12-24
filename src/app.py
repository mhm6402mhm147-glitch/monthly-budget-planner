"""Flet screens for the native Monthly Budget Planner."""

import asyncio
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import sqlite3

import flet as ft
from babel.dates import format_date
from babel.numbers import (
    format_currency,
    format_percent,
    parse_decimal,
)

from .analytics import analyze, bill_alerts, categories, due_date, month_shift, totals
from .database import Database
from .profiles import Profiles
from .profile_ui import ProfileUI
from .i18n import LANGUAGES, RTL, translate
from .rates import CURRENCIES, FALLBACK_AS_OF, Rates
from .ledger import monthly_target
from math import cos, sin, tau
from .transaction_category import choices as transaction_categories, add_custom
from .money import to_minor, to_units

TEAL = "#0F4C5C"
GOLD = "#E9C46A"
DARK = "#103842"
INK = "#15333A"
MUTED = "#51676B"
PAPER = "#F1F5F2"
LINE = "#DBE6E1"
RED = "#943B33"
DecimalStep = Decimal("0.01")

PRIMARY = (
    ("dashboard", "Dashboard", ft.Icons.DASHBOARD_OUTLINED),
    ("transactions", "Transactions", ft.Icons.SWAP_HORIZ),
    ("settings", "Settings", ft.Icons.SETTINGS_OUTLINED),
    ("budgets", "Remaining Budget", ft.Icons.ACCOUNT_BALANCE_WALLET_OUTLINED),
)
SECONDARY = (
    ("bills", "Bills Tracker", ft.Icons.RECEIPT_LONG),
    ("paychecks", "Paycheck Planner", ft.Icons.PAYMENTS_OUTLINED),
    ("subscriptions", "Subscriptions", ft.Icons.AUTORENEW),
    ("debts", "Debt Payoff", ft.Icons.TRENDING_DOWN),
    ("goals", "Savings Goals", ft.Icons.SAVINGS_OUTLINED),
    ("accounts", "Net Worth", ft.Icons.ACCOUNT_BALANCE_OUTLINED),
    ("analytics", "Analytics", ft.Icons.INSIGHTS),
)
METHODS = ("Bank transfer", "Card", "Cash", "Other")
MONEY_FIELDS = {
    "amount",
    "amount_minor",
    "target",
    "essentials",
    "savings",
    "other",
}
NUMBER_FIELDS = {"day"}


def main(page: ft.Page):
    Planner(page, Database()).start()


class Planner(ProfileUI):
    def __init__(self, page, db):
        self.page = page
        self.profiles = Profiles(db)
        self.db = db = self.profiles.database(self.profiles.active)
        self.rates = Rates(self.profiles.registry)
        self.file_status = ""
        self.tax = {}
        self.tax_pending = set()
        self.setup_step = 0
        self.setup_values = {"name": "", "type": "Personal", "country": "US", "region": ""}
        self.setup_currency = "USD"
        self.setup_theme = "Teal & Gold"
        self.preset = ""
        self.primary = TEAL
        self.accent = GOLD
        self.active = "dashboard"
        self.month = date.today().isoformat()[:7]
        self.language = db.setting("language", "en")
        self.currency = db.setting("currency", "USD")
        self.lead_days = db.setting("bill_lead_days", 7)
        self.query = ""
        self.filters = {"type": "", "category": "", "payment_method": ""}
        self.loading_rates = False
        self.quote = self.rates.quote(self.currency)

    @property
    def rtl(self):
        return self.language in RTL

    def t(self, label, **values):
        return translate(self.language, label, **values)

    def money(self, cents):
        value = to_units(cents)
        if cents % 100 == 0:
            return format_currency(
                value, self.currency, "¤#,##0", locale=self.language, currency_digits=False
            )
        return format_currency(value, self.currency, locale=self.language, currency_digits=False)

    def start(self):
        self.page.bgcolor = PAPER
        self.page.padding = 0
        self.page.spacing = 0
        self.page.theme_mode = ft.ThemeMode.LIGHT
        self.page.on_platform_brightness_change = lambda _: self.render()
        self.page.fonts = {"Planner Sans": "fonts/NotoSans-Regular.ttf", "Planner RTL": "fonts/NotoSansArabic-Regular.ttf", "Planner Hindi": "fonts/NotoSansDevanagari-Regular.ttf"}
        self.page.fonts = {**self.page.fonts, "Jameel Noori Nastaliq": "fonts/JameelNooriNastaliq.ttf"}
        self.page.theme = ft.Theme(color_scheme_seed=TEAL, font_family="Planner Sans")
        self.picker = ft.FilePicker()
        self.page.services.append(self.picker)
        self.render()
        self.page.run_task(self.refresh_rates, True)
        self.page.run_task(self.refresh_tax)
        if self.profiles.state["onboarded"] and self.profiles.registry.setting("network_consent", None) is None:
            self.network_prompt()
        def on_lifecycle(event):
            if event.state in (ft.AppLifecycleState.RESUME, ft.AppLifecycleState.RESTART):
                self.page.run_task(self.refresh_tax)
                self.page.run_task(self.refresh_rates, True)
        self.page.on_app_lifecycle_state_change = on_lifecycle

    async def refresh_rates(self, force=False):
        if not self.profiles.registry.setting("network_consent", False) or self.loading_rates:
            return
        self.loading_rates = True
        if self.active == "settings":
            self.render()
        try:
            await asyncio.to_thread(self.rates.refresh, force)
        finally:
            self.loading_rates = False
            self.render()

    def navigate(self, route):
        self.active = route
        self.render()

    def section_nav(self):
        return [(key, label) for key, label, _ in (*PRIMARY, *SECONDARY)] + [
            ("tax", "Tax references"), *((key, label) for key, label, _ in self.preset_items())
        ]

    def render(self):
        p = self.page
        p.title = self.t("Monthly Budget Planner")
        p.rtl = self.rtl
        profile = self.profiles.active
        colors = profile["colors"]
        color_key = self.preset if self.active == "presets" else self.active
        self.primary = colors["sections"].get(color_key, colors["primary"])
        self.accent = colors["accent"]
        scheme = colors.get("scheme")
        dark = scheme in ("Dark", "Midnight Indigo") or (scheme == "System" and getattr(p, "platform_brightness", None) == ft.Brightness.DARK)
        p.theme_mode = ft.ThemeMode.SYSTEM if scheme == "System" else ft.ThemeMode.DARK if dark else ft.ThemeMode.LIGHT
        self.surface = "#202d40" if dark else "white"
        self.surface_accent = "#283b50" if dark else "#FFF4D7"
        self.ink = "#E6F0F7" if dark else INK
        self.muted = "#C3D0DC" if dark else MUTED
        p.bgcolor = "#111927" if dark and scheme == "System" else colors["background"]
        p.theme = ft.Theme(color_scheme_seed=self.primary, font_family="Jameel Noori Nastaliq" if self.language == "ur" else "Planner RTL" if self.rtl else "Planner Hindi" if self.language == "hi" else "Planner Sans")
        if not self.profiles.state["onboarded"]:
            p.appbar = None
            p.controls = [ft.SafeArea(ft.ListView(self.onboarding(), expand=True, spacing=14, padding=16), expand=True)]
            p.update()
            return
        self.quote = self.rates.quote(self.currency)
        menu = ft.PopupMenuButton(
            content=ft.Row(
                [
                    ft.Icon(ft.Icons.MENU, color=self.accent, size=19),
                    ft.Text(
                        self.t("More sections"),
                        color="white",
                        size=12,
                        weight=ft.FontWeight.BOLD,
                    ),
                ],
                spacing=5,
                tight=True,
            ),
            tooltip=self.t("More sections"),
            items=[
                ft.PopupMenuItem(
                    content=self.t(label), icon=icon, on_click=self.go(route)
                )
                for route, label, icon in SECONDARY
            ] + [ft.PopupMenuItem(content=self.t("Tax references"), icon=ft.Icons.RECEIPT_LONG, on_click=self.go("tax"))] +
            [ft.PopupMenuItem(content=self.t(label) + " · " + self.t(group),
                              on_click=lambda _, key=key: self.show_preset(key)) for key, label, group in self.preset_items()],
        )
        p.appbar = ft.AppBar(
            title=ft.Text(
                p.title, size=16, weight=ft.FontWeight.BOLD, color="white", max_lines=2
            ),
            bgcolor=DARK,
            actions=[menu],
            actions_padding=ft.Padding.only(right=8, left=8),
            center_title=False,
            automatically_imply_leading=False,
        )
        screen = {
            "dashboard": self.dashboard,
            "transactions": self.transactions,
            "budgets": self.budgets,
            "bills": self.bills,
            "subscriptions": self.subscriptions,
            "paychecks": self.paychecks,
            "debts": lambda: self.targets("debts"),
            "goals": lambda: self.targets("goals"),
            "accounts": self.accounts,
            "analytics": self.analytics,
            "settings": self.settings,
            "presets": self.preset_screen,
            "tax": self.tax_screen,
        }[self.active]
        body = ft.ListView(
            [self.dropdown("Active profile", [(p["id"], p["name"]) for p in self.profiles.state["profiles"]],
                            profile["id"], self.switch_profile),
             self.month_bar(), *screen()], expand=True, spacing=14, padding=16
        )
        footer = ft.Container(
            bgcolor=DARK,
            padding=ft.Padding.symmetric(horizontal=4, vertical=4),
            content=ft.Row(
                [
                    ft.TextButton(
                        expand=True,
                        height=65,
                        style=ft.ButtonStyle(
                            padding=2,
                            bgcolor="#20505B" if self.active == route else DARK,
                        ),
                        on_click=self.go(route),
                        content=ft.Column(
                            [
                                ft.Icon(
                                    icon,
                                    color=self.accent if self.active == route else "#E2EEEE",
                                    size=20,
                                ),
                                ft.Text(
                                    self.t(label),
                                    color=self.accent if self.active == route else "white",
                                    size=10,
                                    text_align=ft.TextAlign.CENTER,
                                    max_lines=2,
                                ),
                            ],
                            tight=True,
                            spacing=3,
                            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
                            alignment=ft.MainAxisAlignment.CENTER,
                        ),
                    )
                    for route, label, icon in PRIMARY
                ],
                spacing=2,
            ),
        )
        p.controls = [
            ft.SafeArea(
                ft.Column([body, footer], expand=True, spacing=0, rtl=self.rtl),
                expand=True,
                avoid_intrusions_top=False,
            )
        ]
        p.update()

    def go(self, route):
        return lambda _: self.navigate(route)

    def month_bar(self):
        previous = ft.Icons.CHEVRON_RIGHT if self.rtl else ft.Icons.CHEVRON_LEFT
        following = ft.Icons.CHEVRON_LEFT if self.rtl else ft.Icons.CHEVRON_RIGHT
        return ft.Row(
            [
                ft.IconButton(
                    previous,
                    tooltip=self.t("Previous month"),
                    on_click=lambda _: self.shift(-1),
                ),
                ft.TextButton(
                    self.month_title(),
                    expand=True,
                    on_click=lambda _: self.pick_month(),
                ),
                ft.IconButton(
                    following,
                    tooltip=self.t("Next month"),
                    on_click=lambda _: self.shift(1),
                ),
                ft.Container(
                    ft.Text(
                        self.currency, size=12, weight=ft.FontWeight.BOLD, color=self.primary
                    ),
                    bgcolor="#DFECE6",
                    padding=7,
                    border_radius=7,
                ),
            ],
            spacing=4,
        )

    def month_title(self, month=None):
        return format_date(
            due_date(month or self.month, 1), "LLLL y", locale=self.language
        )

    def day_title(self, day):
        return format_date(day, "MMM d", locale=self.language)

    def shift(self, offset):
        proposed = month_shift(self.month, offset)
        if 1000 <= int(proposed[:4]) <= 9998:
            self.month = proposed
            self.render()

    def pick_month(self):
        value = ft.TextField(
            label=self.t("Budget month"),
            value=self.month,
            hint_text="YYYY-MM",
            autofocus=True,
        )
        error = ft.Text(color=RED)

        def save(_):
            try:
                month = date.fromisoformat(value.value.strip() + "-01").isoformat()[:7]
                if not 1000 <= int(month[:4]) <= 9998:
                    raise ValueError
            except ValueError:
                error.value = self.t("Invalid date or amount.")
                self.page.update()
                return
            self.month = month
            self.page.pop_dialog()
            self.render()

        self.dialog("Choose month", [value, error], save)

    def note(self, label):
        return ft.Text(self.t(label), color=self.muted, size=13)

    def title(self, label, subtitle=None):
        controls = [
            ft.Text(self.t(label), size=30, color=self.ink, weight=ft.FontWeight.BOLD)
        ]
        if subtitle:
            controls.append(self.note(subtitle))
        return ft.Column(controls, spacing=4)

    def panel(self, title, controls, action=None):
        header = ft.Row(
            [
                ft.Text(
                    self.t(title),
                    expand=True,
                    size=17,
                    color=self.ink,
                    weight=ft.FontWeight.BOLD,
                )
            ]
            + ([action] if action else []),
            spacing=5,
        )
        return ft.Container(
            ft.Column([header, *controls], spacing=10),
            bgcolor=self.surface,
            padding=15,
            border=ft.Border.all(1, LINE),
            border_radius=16,
        )

    def cards(self, entries):
        cards = []
        for index, (label, value) in enumerate(entries):
            cards.append(
                ft.Container(
                    ft.Column(
                        [
                            self.note(label),
                            ft.Text(
                                value, size=21, color=self.ink, weight=ft.FontWeight.BOLD
                            ),
                        ],
                        spacing=5,
                    ),
                    bgcolor=self.surface_accent if index == len(entries) - 1 else self.surface,
                    padding=13,
                    border=ft.Border.all(1, LINE),
                    border_radius=14,
                    col={"xs": 6, "md": 3 if len(entries) == 4 else 4},
                )
            )
        return ft.ResponsiveRow(cards, spacing=8, run_spacing=8)

    def row(self, title, subtitle="", trailing=None, actions=()):
        details = ft.Column(
            [
                ft.Text(title, color=self.ink, size=14, weight=ft.FontWeight.BOLD),
                ft.Text(subtitle, color=self.muted, size=12, visible=bool(subtitle)),
            ],
            spacing=2,
            expand=True,
        )
        return ft.Container(
            ft.Column(
                [
                    ft.Row(
                        [details]
                        + (
                            [
                                ft.Text(
                                    trailing,
                                    color=self.primary,
                                    size=14,
                                    weight=ft.FontWeight.BOLD,
                                    text_align=ft.TextAlign.END,
                                )
                            ]
                            if trailing is not None
                            else []
                        ),
                        alignment=ft.MainAxisAlignment.SPACE_BETWEEN,
                    ),
                    *(
                        [
                            ft.Row(
                                list(actions),
                                wrap=True,
                                spacing=3,
                                alignment=ft.MainAxisAlignment.END,
                            )
                        ]
                        if actions
                        else []
                    ),
                ],
                spacing=2,
            ),
            padding=ft.Padding.symmetric(vertical=6),
            border=ft.Border(bottom=ft.BorderSide(1, LINE)),
        )

    def bar(self, label, amount, maximum):
        ratio = min(1.0, abs(amount) / maximum) if maximum else 0
        return ft.Column(
            [
                ft.Row(
                    [
                        ft.Text(self.t(label), color=self.ink, expand=True),
                        ft.Text(self.money(amount), color=self.ink),
                    ]
                ),
                ft.ProgressBar(
                    value=ratio, color=RED if amount < 0 else self.primary, bgcolor="#E3ECE7"
                ),
            ],
            spacing=5,
        )

    def add_button(self, label, callback):
        return ft.IconButton(
            ft.Icons.ADD_CIRCLE_OUTLINE,
            icon_color=self.primary,
            tooltip=self.t("Add: {item}", item=self.t(label)),
            on_click=lambda _: callback(),
        )

    def actions(self, table, entry, edit, *extra):
        return [
            *extra,
            ft.IconButton(
                ft.Icons.EDIT_OUTLINED,
                tooltip=self.t("Edit"),
                on_click=lambda _: edit(entry),
            ),
            ft.IconButton(
                ft.Icons.DELETE_OUTLINE,
                icon_color=RED,
                tooltip=self.t("Delete"),
                on_click=lambda _: self.confirm(
                    "Delete this entry?", lambda: self.db.delete(table, entry["id"])
                ),
            ),
        ]

    def confirm(self, message, callback, detail=None, action_label=None):
        def action(_):
            self.page.pop_dialog()
            callback()
            self.render()

        self.page.show_dialog(
            ft.AlertDialog(
                modal=True,
                rtl=self.rtl,
                title=self.t(message),
                content=self.note(detail) if detail else None,
                actions=[
                    ft.TextButton(
                        self.t("Cancel"), on_click=lambda _: self.page.pop_dialog()
                    ),
                    ft.FilledButton(
                        self.t(action_label or ("Delete" if detail is None else "Create fresh demo")),
                        bgcolor=RED,
                        color="white",
                        on_click=action,
                    ),
                ],
            )
        )

    def dialog(self, title, controls, save):
        self.page.show_dialog(
            ft.AlertDialog(
                modal=True,
                rtl=self.rtl,
                title=title if isinstance(title, ft.Control) else self.t(title),
                content=ft.Container(
                    width=460,
                    height=min(420, len(controls) * 63 + 16),
                    content=ft.ListView(controls, spacing=11),
                ),
                actions=[
                    ft.TextButton(
                        self.t("Cancel"), on_click=lambda _: self.page.pop_dialog()
                    ),
                    ft.FilledButton(
                        self.t("Save"), bgcolor=self.primary, color="white", on_click=save
                    ),
                ],
            )
        )

    def dropdown(self, label, options, value=None, change=None):
        def selected(event):
            if change:
                change(event.control.value)

        return ft.Dropdown(
            label=self.t(label),
            value=value,
            menu_height=300,
            expand=True,
            options=[
                ft.DropdownOption(key=str(key), text=self.t(text))
                for key, text in options
            ],
            on_select=selected,
        )

    def category_field(self, initial):
        names = transaction_categories(self.db, self.profiles.active["type"])
        selected = initial
        add = "add-category"

        def options():
            return [ft.DropdownOption(key="", text=self.t("Uncategorized")),
                    ft.DropdownOption(key=add, text=self.t("Add new category")),
                    *(ft.DropdownOption(key="name:" + name, text=self.t(name))
                      for name in sorted(names, key=lambda name: self.t(name).casefold()))]

        dropdown = ft.Dropdown(label=self.t("Category"), value="name:" + initial if initial else "",
                               options=options(), menu_height=240)
        name_input = ft.TextField(label=self.t("New category name"), max_length=100, rtl=self.rtl)

        def show_form(show):
            form.visible = show
            name_input.value = ""
            name_input.error_text = None
            wrapper.update()

        def select(event):
            nonlocal selected
            value = event.control.value or ""
            if value != add:
                selected = value.removeprefix("name:")
            show_form(value == add)

        def cancel(_):
            dropdown.value = "name:" + selected if selected else ""
            show_form(False)

        def save(_):
            nonlocal selected
            name = (name_input.value or "").strip()
            if not name:
                name_input.error_text = self.t("Complete the required fields.")
                name_input.update()
                return
            selected = add_custom(self.db, names, name, self.t)
            dropdown.value = "name:" + selected
            dropdown.options = options()
            show_form(False)

        dropdown.on_select = select
        name_input.on_submit = save
        form = ft.Column([name_input, ft.Row([
            ft.TextButton(self.t("Cancel"), on_click=cancel),
            ft.FilledButton(self.t("Save category"), on_click=save),
        ], wrap=True)], visible=False, tight=True)
        wrapper = ft.Column([dropdown, form], tight=True)
        return dropdown, wrapper

    def editor(self, table, item_label, fields, entry=None, defaults=None):
        existing = entry or {}
        values = {**(defaults or {}), **existing}
        currency = self.currency
        inputs = {}
        original_text = {}
        controls = []
        for key, label, *choices in fields:
            initial = values.get(key, "")
            if table == "transactions" and key == "category":
                field, wrapper = self.category_field(initial)
                inputs[key] = field
                controls.append(wrapper)
                continue
            if choices:
                field = self.dropdown(
                    label, [(value, value) for value in choices[0]], initial
                )
            elif key in MONEY_FIELDS:
                amount = to_units(initial or 0).quantize(
                    DecimalStep, rounding=ROUND_HALF_UP
                )
                text = "" if table == "subscriptions" and key == "amount" and key not in values else format(amount, "f")
                if self.language in {"fr", "es", "nl", "de", "it", "pt"}:
                    text = text.replace(".", ",")
                original_text[key] = text
                field = ft.TextField(
                    label=f"{self.t(label)} ({currency})",
                    value=text,
                    keyboard_type=ft.KeyboardType.NUMBER,
                    rtl=False,
                )
            else:
                field = ft.TextField(
                    label=self.t(label),
                    value=str(initial),
                    hint_text="YYYY-MM-DD" if key == "date" else None,
                    keyboard_type=ft.KeyboardType.NUMBER
                    if key in NUMBER_FIELDS
                    else ft.KeyboardType.TEXT,
                    rtl=self.rtl,
                )
            inputs[key] = field
            controls.append(field)
        error = ft.Text(color=RED)
        controls.append(error)

        def save(_):
            data = dict(values)
            try:
                for key, control in inputs.items():
                    raw = (control.value or "").strip()
                    if key not in ("category", "notes", "deadline") and not raw:
                        raise ValueError
                    if table == "transactions" and key == "category":
                        if raw == "add-category":
                            error.value = self.t("Save or cancel the new category first.")
                            self.page.update()
                            return
                        data[key] = raw.removeprefix("name:")
                    elif key in MONEY_FIELDS:
                        data[key] = (
                            values.get(key, 0)
                            if raw == original_text[key]
                            else to_minor(parse_decimal(raw, locale=self.language))
                        )
                    elif key in NUMBER_FIELDS:
                        data[key] = int(raw)
                    elif key == "deadline":
                        if raw and date.fromisoformat(raw + "-01").isoformat()[:7] != raw:
                            raise ValueError
                        data[key] = raw
                    elif key == "date":
                        parsed = date.fromisoformat(raw)
                        if not 1000 <= parsed.year <= 9998:
                            raise ValueError
                        data[key] = parsed.isoformat()
                    else:
                        data[key] = raw
                if table == "transactions" and data["amount_minor"] <= 0:
                    raise ValueError
                if (
                    table == "paychecks"
                    and sum(data[key] for key in ("essentials", "savings", "other"))
                    > data["amount"]
                ):
                    error.value = self.t("Allocations exceed take-home pay.")
                    self.page.update()
                    return
                self.db.save(table, data, existing.get("id"), month=self.month)
            except (ValueError, InvalidOperation, ArithmeticError):
                error.value = self.t("Invalid date or amount.")
                self.page.update()
                return
            except sqlite3.IntegrityError:
                error.value = self.t("Unable to save. Check the values and try again.")
                self.page.update()
                return
            if table in ("transactions", "paychecks"):
                self.month = data["date"][:7]
            self.page.pop_dialog()
            self.render()

        dialog_title = self.t(
            "Edit: {item}" if entry else "Add: {item}", item=self.t(item_label)
        )
        self.dialog(ft.Text(dialog_title), controls, save)

    def alerts(self):
        return bill_alerts(
            self.db.rows("bills"), self.db.paid(), horizon=self.lead_days
        )

    def due_status(self, days):
        if days < 0:
            return self.t("{days}d overdue", days=-days)
        if days == 0:
            return self.t("Due today")
        return self.t("Due in {days}d", days=days)

    def alert_rows(self, alerts):
        return [
            self.row(
                row["name"],
                f"{self.day_title(due)} · {self.due_status(days)}",
                self.money(row["amount"]),
            )
            for days, due, row in alerts
        ] or [
            ft.Text(
                self.t(
                    "No overdue bills or bills due in the next {days} days.",
                    days=self.lead_days,
                ),
                color=self.muted,
                size=13,
            )
        ]

    def spending_ring(self, values, total):
        palette = ("#0F4C5C", "#D5A943", "#477E74", "#7679A0", "#A45446", "#8CA399")
        items = [(name, amount) for name, amount in values.items() if amount > 0]
        if len(items) > len(palette):
            items = [*items[:5], ("Other categories", sum(amount for _, amount in items[5:]))]
        offset = -.25
        segments = []
        def point(radius, angle):
            return f"{80 + radius * cos(angle * tau):.5f} {80 + radius * sin(angle * tau):.5f}"

        for (_, amount), color in zip(items, palette):
            portion = amount / total
            end = offset + portion
            if portion == 1:
                segments.append(f'<circle cx="80" cy="80" r="66" fill="none" stroke="{color}" stroke-width="23"/>')
            else:
                large = int(portion > .5)
                segments.append(f'<path fill="{color}" d="M {point(77.5, offset)} A 77.5 77.5 0 {large} 1 {point(77.5, end)} '
                                f'L {point(54.5, end)} A 54.5 54.5 0 {large} 0 {point(54.5, offset)} Z"/>')
            offset = end
        svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">' + "".join(segments) + "</svg>"
        ring = ft.Stack([
            ft.Image(svg.encode(), width=160, height=160, exclude_from_semantics=True),
            ft.Container(width=108, height=92, alignment=ft.Alignment.CENTER, content=ft.Column(
                [ft.Text(self.t("Spent"), size=12, text_align=ft.TextAlign.CENTER),
                 ft.Text(self.money(total), size=14, weight=ft.FontWeight.BOLD, text_align=ft.TextAlign.CENTER)],
                tight=True, spacing=1, horizontal_alignment=ft.CrossAxisAlignment.CENTER,
                alignment=ft.MainAxisAlignment.CENTER)),
        ], width=160, height=160, alignment=ft.Alignment.CENTER)
        return ft.Row([ring], alignment=ft.MainAxisAlignment.CENTER)

    def target_plan(self, net=None):
        goals = self.db.rows("goals")
        debts = self.db.rows("debts")
        if not any(item["deadline"] for item in goals + debts):
            return []
        if net is None:
            net = totals(self.db.rows("transactions", self.month))[2]
        savings = sum(monthly_target(row["target"] - row["amount"], row["deadline"], self.month) for row in goals)
        payments = sum(monthly_target(row["amount"], row["deadline"], self.month) for row in debts)
        available = net - savings - payments
        return [self.panel("Monthly target plan", [
            self.cards([
                ("Debt owed" if net < 0 else "Cash net before targets", self.money(abs(net))),
                ("Save this month", self.money(savings)),
                ("Pay this month", self.money(payments)),
                ("Plan shortfall" if available < 0 else "Net after targets", self.money(abs(available))),
            ]),
            self.note("Net after targets = cash net − save this month − pay this month."),
            *([self.note("This shortfall is this month's cash-flow gap, not your total debt balance.")] if net < 0 else []),
        ])]

    def dashboard(self):
        entries = self.db.rows("transactions", self.month)
        income, expenses, net = totals(entries)
        maximum = max(income, expenses, abs(net))
        saved = self.db.rows("goals")
        worth = self.net_values()[2]
        hero = ft.Container(
            ft.Column(
                [
                    ft.Text(
                        self.month_title(),
                        color=self.accent,
                        size=12,
                        weight=ft.FontWeight.BOLD,
                    ),
                    ft.Text(
                        self.t("Budget overview"),
                        color="white",
                        size=30,
                        weight=ft.FontWeight.BOLD,
                    ),
                    ft.Text(
                        self.t(
                            "Track your cash flow, bills, and savings in one place."
                        ),
                        color="#DCE9EA",
                    ),
                    ft.FilledButton(
                        self.t("Add: {item}", item=self.t("Transaction")),
                        bgcolor=self.accent,
                        color=DARK,
                        on_click=lambda _: self.edit_transaction(),
                    ),
                ],
                spacing=8,
            ),
            padding=20,
            bgcolor=self.primary,
            border_radius=18,
        )
        by_category = categories(entries)
        return [
            hero,
            self.cards(
                [
                    ("Income", self.money(income)),
                    ("Expenses", self.money(expenses)),
                    ("Debt owed" if net < 0 else "Net", self.money(abs(net))),
                    (
                        "Savings rate",
                        format_percent(net / income, "#,##0.00%", locale=self.language)
                        if income
                        else "—",
                    ),
                ]
            ),
            *self.target_plan(net),
            self.panel(
                "Monthly cash flow",
                [
                    self.bar(label, value, maximum)
                    for label, value in [
                        ("Income", income),
                        ("Expenses", expenses),
                        ("Debt owed" if net < 0 else "Net", abs(net)),
                    ]
                ],
            ),
            self.panel(
                "Spending by category",
                [self.spending_ring(by_category, expenses), *(
                    self.bar(label, value, expenses) for label, value in by_category.items()
                )] if expenses else [self.note("Record an expense to see the category breakdown.")],
            ),
            self.panel(
                "Upcoming bills",
                self.alert_rows(self.alerts()[:4]),
                ft.TextButton(self.t("View bills"), on_click=self.go("bills")),
            ),
            self.panel(
                "Recent transactions",
                [self.transaction_row(row, False) for row in entries[:3]]
                or [self.note("No transactions recorded for this month.")],
                ft.TextButton(self.t("View all"), on_click=self.go("transactions")),
            ),
            self.cards(
                [
                    ("Subscriptions", self.money(self.sum("subscriptions"))),
                    ("Debt remaining", self.money(self.sum("debts"))),
                    ("Savings Goals", self.money(sum(row["amount"] for row in saved))),
                    ("Net Worth", self.money(worth)),
                ]
            ),
        ]

    def sum(self, table, field="amount"):
        return sum(row[field] for row in self.db.rows(table))

    def transaction_row(self, row, editable=True):
        day = self.day_title(date.fromisoformat(row["date"]))
        metadata = " · ".join(
            (
                day,
                self.t(row["category"] or "Uncategorized"),
                self.t(row["payment_method"]),
                self.currency,
            )
        )
        signed = (
            row["amount_minor"]
            if row["type"] == "Income"
            else -row["amount_minor"]
        )
        actions = (self.actions("transactions", row, self.edit_transaction)
                   if editable and not row.get("source") else ())
        if editable and row.get("source"):
            metadata += " · " + self.t("Managed in its source section")
        return self.row(row["description"], metadata, self.money(signed), actions)

    def edit_transaction(self, row=None):
        self.editor(
            "transactions",
            "Transaction",
            [
                ("description", "Description"),
                ("type", "Type", ("Expense", "Income")),
                ("amount_minor", "Amount"),
                ("date", "Date"),
                ("category", "Category"),
                ("payment_method", "Payment method", METHODS),
            ],
            row,
            {"type": "Expense", "date": self.entry_date(), "payment_method": "Card"},
        )

    def entry_date(self):
        today = date.today().isoformat()
        return today if today.startswith(self.month) else self.month + "-01"

    def transactions(self):
        entries = self.db.rows("transactions", self.month)
        income, expenses, net = totals(entries)
        listing = ft.Column(spacing=6)
        search = ft.TextField(
            label=self.t("Search"),
            value=self.query,
            expand=True,
            hint_text=self.t("Description, date, or amount"),
        )

        def repaint():
            keyword = self.query.strip().casefold()
            matches = [
                row
                for row in entries
                if all(
                    not value or value == row[key]
                    for key, value in self.filters.items()
                )
                and any(
                    keyword in text.casefold()
                    for text in (
                        row["description"],
                        row["date"],
                        row["category"],
                        self.t(row["category"]),
                        self.t(row["payment_method"]),
                        self.money(row["amount_minor"]),
                    )
                )
            ]
            listing.controls = [
                ft.Text(
                    self.t(
                        "{shown} of {all} transactions · Filtered net {net}",
                        shown=len(matches),
                        all=len(entries),
                        net=self.money(totals(matches)[2]),
                    ),
                    color=self.muted,
                    size=12,
                ),
                *(
                    [self.transaction_row(row) for row in matches]
                    or [
                        self.note(
                            "No transactions match these filters."
                            if entries
                            else "No transactions recorded for this month."
                        )
                    ]
                ),
            ]

        def changed(key, value):
            if key == "query":
                self.query = value
            else:
                self.filters[key] = value or ""
            repaint()
            listing.update()

        def clear(_):
            self.query = ""
            self.filters = dict.fromkeys(self.filters, "")
            self.render()

        search.on_change = lambda e: changed("query", e.control.value)
        groups = [
            (name, name)
            for name in sorted({row["category"] for row in entries if row["category"]})
        ]
        methods = [(method, method) for method in METHODS]
        definitions = [
            (
                "type",
                "Type",
                "All types",
                [("Income", "Income"), ("Expense", "Expense")],
            ),
            ("category", "Category", "All categories", groups),
            ("payment_method", "Payment method", "All payment methods", methods),
        ]
        filters = []
        for key, label, empty, choices in definitions:
            if self.filters[key] not in dict(choices):
                self.filters[key] = ""
            field = self.dropdown(
                label,
                [("", empty), *choices],
                self.filters[key],
                lambda value, key=key: changed(key, value),
            )
            field.col = {"xs": 12, "sm": 4}
            filters.append(field)
        repaint()
        return [
            self.title("Transactions", "Record income and expenses"),
            self.cards(
                [
                    ("Income", self.money(income)),
                    ("Expenses", self.money(expenses)),
                    ("Debt owed" if net < 0 else "Net", self.money(abs(net))),
                ]
            ),
            self.panel(
                "Transaction history",
                [
                    search,
                    ft.ResponsiveRow(filters),
                    ft.TextButton(self.t("Clear filters"), on_click=clear),
                    listing,
                ],
                self.add_button("Transaction", self.edit_transaction),
            ),
        ]

    def budgets(self):
        records = self.db.rows("budgets", self.month)
        spent = categories(self.db.rows("transactions", self.month))
        planned = {row["name"]: row for row in records}

        def edit(row=None, name=""):
            self.editor(
                "budgets",
                "Category",
                [("name", "Category"), ("amount", "Monthly limit")],
                row,
                {"month": self.month, "name": name},
            )

        lines = []
        for name in sorted(set(planned) | set(spent)):
            row = planned.get(name)
            actual = spent.get(name, 0)
            limit = row["amount"] if row else 0
            actions = (
                self.actions("budgets", row, edit)
                if row
                else [
                    ft.TextButton(
                        self.t("Set limit"),
                        on_click=lambda _, name=name: edit(name=name),
                    )
                ]
            )
            lines.append(
                self.row(
                    self.t(name),
                    f"{self.t('Spent')} {self.money(actual)} · {self.t('Planned')} {self.money(limit) if row else '—'}",
                    self.money(limit - actual) if row else "—",
                    actions,
                )
            )
        budget = sum(row["amount"] for row in records)
        actual = sum(spent.values())
        return [
            self.title("Remaining Budget", "Category limits and actual spending"),
            self.cards(
                [
                    ("Planned", self.money(budget)),
                    ("Spent", self.money(actual)),
                    ("Remaining Budget", self.money(budget - actual)),
                ]
            ),
            self.panel(
                "Budget categories",
                lines or [self.note("No entries yet.")],
                self.add_button("Category", edit),
            ),
        ]

    def bills(self):
        bills = self.db.rows("bills")
        paid = self.db.paid()
        total = sum(row["amount"] for row in bills)
        settled = sum(row["amount"] for row in bills if (row["id"], self.month) in paid)
        today = date.today()

        def edit(row=None):
            self.editor(
                "bills",
                "Bill",
                [
                    ("name", "Bill name"),
                    ("amount", "Amount"),
                    ("day", "Day of the month"),
                ],
                row,
                {"day": 1},
            )

        def toggle(row):
            self.db.toggle_bill(row["id"], self.month)
            self.render()

        lines = []
        for row in sorted(bills, key=lambda row: row["day"]):
            is_paid = (row["id"], self.month) in paid
            due = due_date(self.month, row["day"])
            days = (due - today).days
            status = (
                self.t("Paid")
                if is_paid
                else (
                    self.t("Unpaid")
                    if self.month < today.isoformat()[:7]
                    else self.due_status(days)
                    if days <= self.lead_days
                    else self.t("Scheduled")
                )
            )
            button = ft.TextButton(
                self.t("Mark unpaid" if is_paid else "Mark paid"),
                on_click=lambda _, row=row: toggle(row),
            )
            lines.append(
                self.row(
                    row["name"],
                    f"{self.day_title(due)} · {status}",
                    self.money(row["amount"]),
                    self.actions("bills", row, edit, button),
                )
            )
        return [
            self.title(
                "Bills Tracker", "Track recurring bills and mark each month paid"
            ),
            self.cards(
                [
                    ("Scheduled", self.money(total)),
                    ("Paid", self.money(settled)),
                    ("Unpaid", self.money(total - settled)),
                ]
            ),
            self.panel(
                "Recurring bills",
                lines or [self.note("No entries yet.")],
                self.add_button("Bill", edit),
            ),
            self.panel("Bill alerts", self.alert_rows(self.alerts())),
            self.note(
                "New bills are posted automatically. Marking a new bill paid in its posted month does not add a duplicate."
            ),
        ]

    def subscriptions(self):
        rows = self.db.rows("subscriptions")
        amount = sum(row["amount"] for row in rows)

        def edit(row=None):
            self.editor(
                "subscriptions",
                "Subscription",
                [
                    ("name", "Subscription name"),
                    ("amount", "Monthly fee"),
                    ("day", "Day of the month"),
                ],
                row,
                {"day": 1},
            )

        return [
            self.title(
                "Subscriptions", "Track recurring monthly charges and renewal dates"
            ),
            self.cards(
                [
                    ("Monthly total", self.money(amount)),
                    ("Annual equivalent", self.money(amount * 12)),
                    ("Subscriptions", str(len(rows))),
                ]
            ),
            self.panel(
                "Recurring subscriptions",
                [
                    self.row(
                        row["name"],
                        self.day_title(due_date(self.month, row["day"])),
                        self.money(row["amount"]),
                        self.actions("subscriptions", row, edit),
                    )
                    for row in rows
                ]
                or [self.note("No entries yet.")],
                self.add_button("Subscription", edit),
            ),
            self.note(
                "New subscriptions are posted automatically in the selected month."
            ),
        ]

    def paychecks(self):
        rows = self.db.rows("paychecks", self.month)
        expected = sum(row["amount"] for row in rows)
        assigned = sum(
            row["essentials"] + row["savings"] + row["other"] for row in rows
        )

        def edit(row=None):
            self.editor(
                "paychecks",
                "Paycheck",
                [
                    ("name", "Description"),
                    ("date", "Date"),
                    ("amount", "Take-home pay"),
                    ("essentials", "Essentials"),
                    ("savings", "Savings"),
                    ("other", "Other spending"),
                ],
                row,
                {"date": self.entry_date()},
            )

        return [
            *self.target_plan(),
            self.title("Paycheck Planner", "Plan how to allocate each paycheck."),
            self.cards(
                [
                    ("Expected pay", self.money(expected)),
                    ("Allocated", self.money(assigned)),
                    ("Unallocated", self.money(expected - assigned)),
                ]
            ),
            self.panel(
                "Paycheck allocations",
                [
                    self.row(
                        row["name"],
                        " · ".join(
                            [
                                self.day_title(date.fromisoformat(row["date"])),
                                f"{self.t('Essentials')} {self.money(row['essentials'])}",
                                f"{self.t('Savings')} {self.money(row['savings'])}",
                                f"{self.t('Other spending')} {self.money(row['other'])}",
                                f"{self.t('Unallocated')} {self.money(row['amount'] - row['essentials'] - row['savings'] - row['other'])}",
                            ]
                        ),
                        self.money(row["amount"]),
                        self.actions("paychecks", row, edit),
                    )
                    for row in rows
                ]
                or [self.note("No entries yet.")],
                self.add_button("Paycheck", edit),
            ),
            self.note(
                "New paychecks are posted as income. Allocations are planning figures."
            ),
        ]

    def targets(self, table):
        is_debt = table == "debts"
        label = "Debt" if is_debt else "Goal"
        action_text = "Pay down" if is_debt else "Add savings"
        rows = self.db.rows(table)
        balance, target = (
            sum(row[key] for row in rows) for key in ("amount", "target")
        )

        def edit(row=None):
            self.editor(
                table,
                label,
                [
                    ("name", "Debt name" if is_debt else "Goal name"),
                    ("amount", "Remaining" if is_debt else "Saved"),
                    ("target", "Starting balance" if is_debt else "Target"),
                    ("deadline", "Target month (YYYY-MM)"),
                ],
                row,
            )

        def adjust(row):
            field = ft.TextField(
                label=f"{self.t(action_text)} ({self.currency})",
                keyboard_type=ft.KeyboardType.NUMBER,
                autofocus=True,
            )
            error = ft.Text(color=RED)

            def save(_):
                try:
                    entered = parse_decimal(field.value.strip(), locale=self.language)
                    amount = to_minor(entered)
                    full = to_units(row["amount"]).quantize(
                        DecimalStep, rounding=ROUND_HALF_UP
                    )
                    if is_debt and entered == full and entered > 0:
                        amount = row["amount"]
                    if amount <= 0 or not self.db.change_balance(
                        table, row["id"], -amount if is_debt else amount, self.month
                    ):
                        raise ValueError
                except (ValueError, ArithmeticError):
                    error.value = self.t("Invalid date or amount.")
                    self.page.update()
                    return
                self.page.pop_dialog()
                self.render()

            self.dialog(action_text, [field, error], save)

        lines = []
        for row in rows:
            progress = (
                row["target"] - row["amount"] if is_debt else row["amount"]
            ) / row["target"]
            extra = (
                []
                if is_debt and not row["amount"]
                else [
                    ft.TextButton(
                        self.t(action_text), on_click=lambda _, row=row: adjust(row)
                    )
                ]
            )
            subtitle = (
                self.t("of {total}", total=self.money(row["target"]))
                + " · "
                + format_percent(progress, locale=self.language)
            )
            if row["deadline"]:
                planned = monthly_target(row["amount"] if is_debt else row["target"] - row["amount"], row["deadline"], self.month)
                subtitle += " · " + self.t("Pay this month" if is_debt else "Save this month") + ": " + self.money(planned)
            lines += [
                self.row(
                    row["name"],
                    subtitle,
                    self.money(row["amount"]),
                    self.actions(table, row, edit, *extra),
                ),
                ft.ProgressBar(
                    value=min(1.0, max(0.0, progress)), color=self.primary, bgcolor="#E3ECE7"
                ),
            ]
        if is_debt:
            shortfall = max(0, -totals(self.db.rows("transactions", self.month))[2])
            return [
                self.title(
                    "Debt Payoff", "Track balances and apply payments to each debt"
                ),
                self.cards(
                    [
                        ("Remaining", self.money(balance)),
                        ("Paid down", self.money(target - balance)),
                        ("Starting balances", self.money(target)),
                    ]
                ),
                *([self.panel("Monthly cash-flow shortfall", [
                    self.note(self.t("Debt owed") + ": " + self.money(shortfall)),
                    self.note("This shortfall is this month's cash-flow gap, not your total debt balance."),
                ])] if shortfall else []),
                self.panel(
                    "Debt accounts",
                    lines or [self.note("No entries yet.")],
                    self.add_button(label, edit),
                ),
                self.note(
                    "Debt balances flow into Net Worth. Payments are posted automatically."
                ),
            ]
        return [
            self.title("Savings Goals", "Set savings targets and track contributions"),
            self.cards(
                [
                    ("Saved", self.money(balance)),
                    ("Target", self.money(target)),
                    (
                        "Still needed",
                        self.money(
                            sum(max(0, row["target"] - row["amount"]) for row in rows)
                        ),
                    ),
                ]
            ),
            self.panel(
                "Your goals",
                lines or [self.note("No entries yet.")],
                self.add_button(label, edit),
            ),
            self.note(
                "Update your account balances in Net Worth when you want them to reflect new savings."
            ),
            self.challenge(),
        ]

    def challenge(self):
        weeks = range(1, 53)
        checked = self.db.weeks()
        amounts = self.db.setting("challenge_amounts", [week * 100 for week in weeks])
        target = sum(amounts)
        amount = sum(amounts[week - 1] for week in checked)
        summary = self.row(
            self.t("Saved"),
            self.t("of {total}", total=self.money(target)),
            self.money(amount),
        )
        progress = ft.ProgressBar(value=amount / target if target else 0, color=self.primary, bgcolor="#E3ECE7")

        def toggle(week):
            self.db.toggle_week(week, self.month)
            updated = sum(amounts[value - 1] for value in self.db.weeks())
            summary.content.controls[0].controls[-1].value = self.money(updated)
            progress.value = updated / target if target else 0
            self.page.update()

        checks = [
            ft.Checkbox(
                self.t("Week {week}", week=week) + " · " + self.money(amounts[week - 1]),
                value=week in checked,
                on_change=lambda _, week=week: toggle(week),
                col={"xs": 6, "sm": 4, "lg": 3},
                rtl=self.rtl,
            )
            for week in weeks
        ]
        return self.panel(
            "52-Week Savings Challenge",
            [
                ft.Text(
                    self.t(
                        "Save {first} in week 1, {second} in week 2, and increase by {first} each week",
                        first=self.money(amounts[0]),
                        second=self.money(amounts[1]),
                    ),
                    color=self.muted,
                    size=13,
                ),
                summary,
                progress,
                ft.ResponsiveRow(checks, spacing=5, run_spacing=3),
            ],
        )

    def net_values(self):
        rows = self.db.rows("accounts")
        assets = sum(row["amount"] for row in rows if row["type"] == "Asset")
        liabilities = sum(
            row["amount"] for row in rows if row["type"] == "Liability"
        ) + self.sum("debts")
        return assets, liabilities, assets - liabilities

    def accounts(self):
        assets, liabilities, net = self.net_values()

        def edit(row=None):
            self.editor(
                "accounts",
                "Account",
                [
                    ("name", "Account name"),
                    ("type", "Type", ("Asset", "Liability")),
                    ("amount", "Value"),
                ],
                row,
                {"type": "Asset"},
            )

        return [
            self.title("Net Worth", "Track asset values and liabilities"),
            self.cards(
                [
                    ("Assets", self.money(assets)),
                    ("Liabilities", self.money(liabilities)),
                    ("Net Worth", self.money(net)),
                ]
            ),
            self.panel(
                "Assets and other liabilities",
                [
                    self.row(
                        row["name"],
                        self.t(row["type"]),
                        self.money(row["amount"]),
                        self.actions("accounts", row, edit),
                    )
                    for row in self.db.rows("accounts")
                ]
                or [self.note("No entries yet.")],
                self.add_button("Account", edit),
            ),
            self.note("Add liabilities here if you track them outside Debt Payoff."),
        ]

    def analytics(self):
        data = analyze(self.db.rows("transactions"), self.month)
        category = data["categories"]
        expenses = sum(category.values())
        labels = ("Income", "Expenses", "Net")

        def stats(values):
            return [
                self.row(self.t("Debt owed" if label == "Net" and value < 0 else label),
                         trailing=self.money(abs(value) if label == "Net" else value))
                for label, value in zip(labels, values)
            ]

        return [
            self.title("Analytics"),
            self.cards(
                [
                    (
                        "Daily burn rate",
                        self.money(data["burn"]) if data["burn"] is not None else "—",
                    )
                ]
            ),
            self.panel(
                "Spending by category",
                [self.bar(key, amount, expenses) for key, amount in category.items()]
                or [self.note("Record an expense to see the category breakdown.")],
            ),
            self.panel(
                "Month-over-month",
                (stats(data["month_over_month"]) if data["month_over_month"] is not None
                 else [self.note("No prior-month data.")])
                + ([self.note("This shortfall is this month's cash-flow gap, not your total debt balance.")]
                   if data["month_over_month"] is not None and data["month_over_month"][2] < 0 else []),
            ),
            self.panel(
                "Unusual expenses",
                [self.transaction_row(row, False) for row in data["anomalies"]]
                or [self.note("No unusual expenses flagged.")],
            ),
            self.panel(
                "Next-month forecast",
                [
                    ft.Text(self.month_title(data["forecast_month"]), color=self.muted),
                    *(
                        stats(data["forecast"])
                        if data["forecast"] is not None
                        else [self.note("No entries yet.")]
                    ),
                ],
            ),
        ]

    def settings(self):
        def language(value):
            if value in LANGUAGES:
                self.language = value
                self.db.set_setting("language", value)
                self.render()

        def currency(value):
            old = self.currency
            if value not in CURRENCIES or value == old:
                return
            ratio, stamp, estimate, stale_ignored = self.rates.conversion_quote(old, value)

            def apply():
                try:
                    self.db.convert_currency(old, value, ratio)
                    self.currency = self.db.setting("currency", old)
                except (ValueError, ArithmeticError, sqlite3.Error) as error:
                    self.page.show_dialog(ft.AlertDialog(
                        title=self.t("Conversion failed"), content=self.note(str(error)),
                        actions=[ft.TextButton(self.t("Cancel"), on_click=lambda _: self.page.pop_dialog())],
                    ))
            if estimate:
                detail = (f"1 {old} = {ratio:.8g} {value} · "
                          + self.t("Bundled offline estimate (approximate, {asOf})", asOf=FALLBACK_AS_OF)
                          + " · " + self.t("Offline estimate — refresh when online before relying on this rate."))
                if stale_ignored:
                    detail += " · " + self.t("Cached rate is stale (over 30 days) and is not used for conversion.")
            else:
                detail = f"1 {old} = {ratio:.8g} {value} · {self.t('Oldest quote')}: {stamp:%Y-%m-%d %H:%M}"
            self.confirm("Convert every amount in this profile?", apply, detail, action_label="Save")

        lead = ft.TextField(
            label=self.t("Days before due"),
            value=str(self.lead_days),
            keyboard_type=ft.KeyboardType.NUMBER,
            width=152,
        )

        def save(_):
            try:
                days = int(lead.value)
                if not 1 <= days <= 30:
                    raise ValueError
            except ValueError:
                lead.error_text = self.t("Invalid date or amount.")
                lead.update()
                return
            self.lead_days = days
            self.db.set_setting("bill_lead_days", days)
            self.render()

        def reset():
            self.month = date.today().isoformat()[:7]
            self.db = self.profiles.create("Demo", "Personal", "US", "", "USD", self.language)
            self.db.reset(self.month)
            self.currency = "USD"
            self.query = ""
            self.filters = dict.fromkeys(self.filters, "")
            self.active = "dashboard"

        quote = self.quote
        stamp = quote["time"].strftime("%H:%M") if quote["time"] else None
        status = (
            self.t("Fetching live rates…")
            if self.loading_rates
            else self.t("Live rates updated {time}", time=stamp)
            if quote["live"]
            else self.t("Offline — showing last / fixed rates")
        )
        source = (
            self.t("Bundled offline estimate (approximate, {asOf})", asOf=FALLBACK_AS_OF)
            if quote["estimate"]
            else self.t("Rate source: {source}", source=quote["source"])
            if quote["source"]
            else self.t("Fixed fallback rate")
        )
        if quote["age_days"] is not None:
            source += " · " + self.t("Cached rate age: {days} day(s)", days=quote["age_days"])
            if quote["stale"]:
                source += " · " + self.t("Cached rate is stale (over 30 days) and is not used for conversion.")
        if stamp and not quote["live"] and not quote["stale"]:
            source += " · " + self.t("Last update: {time}", time=stamp)
        return [
            self.title("Settings"),
            *self.profiles_settings(),
            self.panel(
                "Language",
                [
                    self.language_picker(language)
                ],
            ),
            self.panel(
                "Currency",
                [
                    self.currency_picker(self.currency, currency),
                    self.note(
                        "New entries use the profile currency. Changing it here converts stored amounts after confirmation."
                    ),
                    ft.Text(
                        status,
                        color=self.primary if quote["live"] else RED,
                        weight=ft.FontWeight.BOLD,
                    ),
                    self.note((f"1 USD = {quote['rate']:.8g} {self.currency} · " + self.t("Reference only")) if quote["rate"] is not None else self.t("No reference quote for this currency.")),
                    ft.Text(source, color=self.muted, size=12),
                    *(
                        [
                            ft.Text(
                                self.t(
                                    "Refresh available at {time}",
                                    time=(
                                        datetime.now()
                                        + timedelta(seconds=quote["retry"])
                                    ).strftime("%H:%M"),
                                ),
                                color=self.muted,
                                size=12,
                            )
                        ]
                        if quote["retry"] and not self.loading_rates
                        else []
                    ),
                    ft.TextButton(
                        self.t("Refresh"),
                        icon=ft.Icons.REFRESH,
                        disabled=self.loading_rates,
                        on_click=lambda _: self.page.run_task(self.refresh_rates),
                    ),
                    ft.TextButton(
                        self.t("Rates by ExchangeRate-API"),
                        url="https://www.exchangerate-api.com",
                    ),
                ],
            ),
            self.panel(
                "Bill alerts",
                [
                    ft.Row(
                        [
                            lead,
                            ft.FilledButton(self.t("Save preferences"), on_click=save),
                        ],
                        wrap=True,
                    )
                ],
            ),
            self.panel(
                "Demo data",
                [
                    self.note("Saved on this device"),
                    ft.TextButton(
                        self.t("Create fresh demo"),
                        on_click=lambda _: self.confirm(
                            "Create a fresh demo profile?",
                            reset,
                            "The demo opens in a new USD profile.",
                        ),
                    ),
                ],
            ),
        ]
