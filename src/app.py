"""Flet screens for the native Monthly Budget Planner."""

import asyncio
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP, localcontext
import sqlite3

import flet as ft
from babel.dates import format_date
from babel.numbers import (
    format_currency,
    format_percent,
    parse_decimal,
)

from .analytics import analyze, bill_alerts, categories, due_date, month_shift, totals
from .applog import log_exception
from .database import Database
from .i18n import LANGUAGES, RTL, translate
from .presets import PRESETS, preset_kind
from .rates import (
    ALL_CURRENCIES,
    CURRENCY_CODES,
    CURRENCY_NAMES,
    Rates,
    cents_from,
    display_value,
)
from .themes import DEFAULT_SCHEME, SCHEMES, is_color_scheme

# Colours come from the active colour scheme (src/themes.py) via
# Planner.apply_palette(); the attributes below (self.teal,
# self.accent, ...) are set in __init__ before the first render.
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
    ("food", "Meal & Grocery", ft.Icons.SHOPPING_BASKET_OUTLINED),
    ("analytics", "Analytics", ft.Icons.INSIGHTS),
)
METHODS = ("Bank transfer", "Card", "Cash", "Other")
MONEY_FIELDS = {
    "amount",
    "amount_usd_cents",
    "target",
    "essentials",
    "savings",
    "other",
}
NUMBER_FIELDS = {"day", "qty"}


def main(page: ft.Page):
    Planner(page, Database()).start()


class Planner:
    def __init__(self, page, db):
        self.page = page
        self.db = db
        self.rates = Rates(db)
        self.active = "dashboard"
        self.month = date.today().isoformat()[:7]
        # Validate stored settings on load: a corrupt or hand-edited
        # preference must never prevent startup (B2). Bad values fall
        # back to the defaults and are rewritten.
        language = db.setting("language", "en")
        self.language = language if language in LANGUAGES else "en"
        if language != self.language:
            db.set_setting("language", "en")
        # Profiles: the active profile comes from the stored
        # active_profile_id (Database resolves a corrupt or unknown
        # id to profile 1). Currency is per-profile; language and
        # colour scheme stay global.
        self.refresh_profiles()
        currency = self.active_profile["currency"] if self.active_profile else "USD"
        self.currency = currency if currency in CURRENCY_CODES else "USD"
        if currency != self.currency:
            db.set_setting("currency", "USD")
        scheme = db.setting("color_scheme", DEFAULT_SCHEME)
        self.color_scheme = scheme if is_color_scheme(scheme) else DEFAULT_SCHEME
        if scheme != self.color_scheme:
            db.set_setting("color_scheme", DEFAULT_SCHEME)
        self.apply_palette()
        lead_days = db.setting("bill_lead_days", 7)
        self.lead_days = (
            lead_days if type(lead_days) is int and 1 <= lead_days <= 30 else 7
        )
        if lead_days != self.lead_days:
            db.set_setting("bill_lead_days", 7)
        self.query = ""
        self.filters = {"type": "", "category": "", "payment_method": ""}
        self.loading_rates = False
        self.quote = self.rates.quote(self.currency)

    def refresh_profiles(self):
        """Reload the profile list and the active profile from the
        database (call after any create/switch/delete/rename)."""
        self.profiles = self.db.list_profiles()
        self.active_profile = next(
            (p for p in self.profiles if p["id"] == self.db.profile_id),
            self.profiles[0] if self.profiles else None,
        )

    def switch_profile(self, profile_id):
        """Switch to another profile (one click, like language):
        its books and its currency take over the whole app."""
        if self.db.set_profile(profile_id):
            self.refresh_profiles()
            self.currency = (
                self.active_profile["currency"] if self.active_profile else "USD"
            )
            self.quote = self.rates.quote(self.currency)
            self.render()

    def create_profile(self, name, kind, preset, currency):
        """Create a profile seeded from a preset and switch to it."""
        profile = self.db.create_profile(
            name, kind, preset, currency, month=self.month
        )
        self.refresh_profiles()
        self.currency = profile["currency"]
        self.quote = self.rates.quote(self.currency)
        self.render()
        return profile

    @property
    def rtl(self):
        return self.language in RTL

    def apply_palette(self):
        """Point the palette attributes at the active colour scheme
        (src/themes.py). Every coloured control reads these, so
        switching schemes recolours the whole app."""
        palette = SCHEMES[self.color_scheme]
        self.teal = palette["primary"]
        self.accent = palette["accent"]
        self.dark = palette["dark"]
        self.paper = palette["paper"]
        self.surface = palette["surface"]
        self.ink = palette["ink"]
        self.muted = palette["muted"]
        self.line = palette["line"]
        self.red = palette["red"]
        self.track = palette["track"]
        self.soft = palette["soft"]
        self.highlight = palette["highlight"]
        self.nav_active = palette["nav_active"]
        self.nav_text = palette["nav_text"]

    def apply_scheme(self, scheme):
        """Switch colour scheme (from Settings): persist, recolour the
        page theme, and re-render. Unknown values are ignored."""
        if not is_color_scheme(scheme):
            return
        self.color_scheme = scheme
        self.db.set_setting("color_scheme", scheme)
        self.apply_palette()
        self.page.bgcolor = self.paper
        self.page.theme_mode = (
            ft.ThemeMode.DARK
            if SCHEMES[scheme]["theme_mode"] == "dark"
            else ft.ThemeMode.LIGHT
        )
        self.page.theme = ft.Theme(
            color_scheme_seed=self.teal, font_family="Planner Sans"
        )
        self.render()

    @property
    def display_currency(self):
        """Currency amounts are actually shown in: the chosen currency
        when it has a rate (live, cached or fixed), otherwise USD —
        a currency with no rate yet is never shown at a meaningless
        1:1 rate (see Rates.quote() "available")."""
        return self.currency if self.quote.get("available") else "USD"

    def t(self, label, **values):
        return translate(self.language, label, **values)

    def _format_money(self, value, currency):
        """Format a Decimal amount in ``currency``.

        Babel's format_currency quantizes with the default 28-digit
        decimal context, so an absurd value (e.g. a grocery cost of
        max-int qty x max-int unit price, ~10**37) used to raise
        InvalidOperation and crash the screen (R3-5). Retry with a
        wider context, and fall back to a plain string rather than
        ever crashing on display.
        """
        try:
            return format_currency(value, currency, locale=self.language)
        except (InvalidOperation, ValueError, TypeError, OverflowError):
            pass
        try:
            with localcontext() as ctx:
                ctx.prec = 60
                return format_currency(value, currency, locale=self.language)
        except (InvalidOperation, ValueError, TypeError, OverflowError):
            return f"{currency} {value:,.2f}"

    def money(self, cents):
        value = display_value(cents, self.quote["rate"])
        if self.display_currency == "USD" and cents % 100 == 0:
            try:
                return format_currency(
                    value, "USD", "¤#,##0", locale=self.language,
                    currency_digits=False,
                )
            except (InvalidOperation, ValueError, TypeError, OverflowError):
                return self._format_money(value, "USD")
        return self._format_money(value, self.display_currency)

    def money_original(self, value, currency):
        """Format an amount as originally entered (a Decimal in its own
        currency), without the USD-cent round trip (B9)."""
        try:
            whole = currency == "USD" and value == value.quantize(Decimal("1"))
        except (InvalidOperation, ValueError, TypeError, OverflowError):
            whole = False
        if whole:
            try:
                return format_currency(
                    value, "USD", "¤#,##0", locale=self.language,
                    currency_digits=False,
                )
            except (InvalidOperation, ValueError, TypeError, OverflowError):
                pass
        return self._format_money(value, currency)

    def transaction_amount(self, row):
        """Display amount for a transaction row.

        When the transaction was entered in the currency currently
        being displayed and its original amount is stored, show that
        exact amount (PKR 123.45 stays PKR 123.45 instead of coming
        back as PKR 124.32 after the USD-cent round trip). Otherwise
        fall back to the converted USD cents, as before.
        """
        original = row.get("amount_original")
        if original is not None and row.get("currency") == self.currency:
            value = Decimal(str(original))
            if row["type"] == "Expense":
                value = -value
            return self.money_original(value, row["currency"])
        signed = (
            row["amount_usd_cents"]
            if row["type"] == "Income"
            else -row["amount_usd_cents"]
        )
        return self.money(signed)

    def start(self):
        self.page.bgcolor = self.paper
        self.page.padding = 0
        self.page.spacing = 0
        self.page.theme_mode = (
            ft.ThemeMode.DARK
            if SCHEMES[self.color_scheme]["theme_mode"] == "dark"
            else ft.ThemeMode.LIGHT
        )
        self.page.fonts = {"Planner Sans": "fonts/NotoSans-Regular.ttf"}
        self.page.theme = ft.Theme(color_scheme_seed=self.teal, font_family="Planner Sans")
        self.render()
        self.page.run_task(self.refresh_rates)

    async def refresh_rates(self):
        if self.loading_rates:
            return
        self.loading_rates = True
        if self.active == "settings":
            self.render()
        try:
            await asyncio.to_thread(self.rates.refresh)
        finally:
            self.loading_rates = False
            self.render()

    def navigate(self, route):
        self.active = route
        self.render()

    def render(self):
        p = self.page
        p.title = self.t("Monthly Budget Planner")
        p.rtl = self.rtl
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
            ],
        )
        p.appbar = ft.AppBar(
            title=ft.Text(
                p.title, size=16, weight=ft.FontWeight.BOLD, color="white", max_lines=2
            ),
            bgcolor=self.dark,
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
            "food": self.food,
            "analytics": self.analytics,
            "settings": self.settings,
        }[self.active]
        body = ft.ListView(
            [self.month_bar(), *screen()], expand=True, spacing=14, padding=16
        )
        footer = ft.Container(
            bgcolor=self.dark,
            padding=ft.Padding.symmetric(horizontal=4, vertical=4),
            content=ft.Row(
                [
                    ft.TextButton(
                        expand=True,
                        height=65,
                        style=ft.ButtonStyle(
                            padding=2,
                            bgcolor=self.nav_active if self.active == route else self.dark,
                        ),
                        on_click=self.go(route),
                        content=ft.Column(
                            [
                                ft.Icon(
                                    icon,
                                    color=self.accent if self.active == route else self.nav_text,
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
                ft.TextButton(
                    f"👤 {self.active_profile['name'] if self.active_profile else ''}",
                    tooltip=self.t("Profiles"),
                    on_click=lambda _: self.navigate("settings"),
                ),
                ft.Container(
                    ft.Text(
                        self.display_currency, size=12, weight=ft.FontWeight.BOLD, color=self.teal
                    ),
                    bgcolor=self.soft,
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
        try:
            proposed = month_shift(self.month, offset)
        except ValueError:
            # Shifting past 9998-12 / before 1000-01: stay put (R3-7).
            return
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
        error = ft.Text(color=self.red)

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
            border=ft.Border.all(1, self.line),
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
                    bgcolor=self.highlight if index == len(entries) - 1 else self.surface,
                    padding=13,
                    border=ft.Border.all(1, self.line),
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
                                    color=self.teal,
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
            border=ft.Border(bottom=ft.BorderSide(1, self.line)),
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
                    value=ratio, color=self.red if amount < 0 else self.teal, bgcolor=self.track
                ),
            ],
            spacing=5,
        )

    def add_button(self, label, callback):
        return ft.IconButton(
            ft.Icons.ADD_CIRCLE_OUTLINE,
            icon_color=self.teal,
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
                icon_color=self.red,
                tooltip=self.t("Delete"),
                on_click=lambda _: self.confirm(
                    "Delete this entry?", lambda: self.db.delete(table, entry["id"])
                ),
            ),
        ]

    def confirm(self, message, callback, detail=None):
        def action(_):
            try:
                callback()
            except sqlite3.Error as exc:
                # Delete / reset while the database is locked or
                # corrupt: log it and close the dialog instead of
                # crashing the event handler (R3-11).
                log_exception(exc, "confirm action", self.db.path)
            self.page.pop_dialog()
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
                        self.t("Delete" if detail is None else "Restore demo data"),
                        bgcolor=self.red,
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
                        self.t("Save"), bgcolor=self.teal, color="white", on_click=save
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

    def editor(self, table, item_label, fields, entry=None, defaults=None):
        existing = entry or {}
        values = {**(defaults or {}), **existing}
        rate = existing.get("exchange_rate", self.quote["rate"])
        # New entries are recorded in the currency amounts are shown
        # in: the chosen currency when it has a rate, else USD.
        currency = existing.get("currency", self.display_currency)
        inputs = {}
        original_text = {}
        controls = []
        for key, label, *choices in fields:
            initial = values.get(key, "")
            if choices:
                field = self.dropdown(
                    label, [(value, value) for value in choices[0]], initial
                )
            elif key in MONEY_FIELDS:
                # Editing a transaction entered in the displayed
                # currency: show the exact original amount, not the
                # USD-cent round trip (B9).
                if (
                    table == "transactions"
                    and key == "amount_usd_cents"
                    and existing.get("amount_original") is not None
                    and existing.get("currency", self.currency) == self.currency
                ):
                    amount = Decimal(str(existing["amount_original"])).quantize(
                        DecimalStep, rounding=ROUND_HALF_UP
                    )
                else:
                    amount = display_value(initial or 0, rate).quantize(
                        DecimalStep, rounding=ROUND_HALF_UP
                    )
                text = format(amount, "f")
                if self.language in {"fr", "es", "nl", "de", "it", "pt"}:
                    text = text.replace(".", ",")
                original_text[key] = text
                field = ft.TextField(
                    label=f"{self.t(label)} ({currency})",
                    value=text,
                    keyboard_type=ft.KeyboardType.NUMBER,
                    rtl=self.rtl,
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
        error = ft.Text(color=self.red)
        controls.append(error)

        def save(_):
            data = dict(values)
            try:
                for key, control in inputs.items():
                    raw = (control.value or "").strip()
                    if key not in ("category",) and not raw:
                        raise ValueError
                    if key in MONEY_FIELDS:
                        if raw == original_text[key]:
                            data[key] = values.get(key, 0)
                        else:
                            parsed = parse_decimal(raw, locale=self.language)
                            data[key] = cents_from(parsed, rate)
                            if table == "transactions" and key == "amount_usd_cents":
                                # Keep the amount exactly as entered, in
                                # the entry currency, for display (B9).
                                data["amount_original"] = float(parsed)
                    elif key in NUMBER_FIELDS:
                        data[key] = int(raw)
                    elif key == "date":
                        parsed = date.fromisoformat(raw)
                        if not 1000 <= parsed.year <= 9998:
                            raise ValueError
                        data[key] = parsed.isoformat()
                    else:
                        data[key] = raw
                if table == "transactions":
                    if data["amount_usd_cents"] <= 0:
                        raise ValueError
                    data.update(currency=currency, exchange_rate=rate)
                    names = {
                        row["name"] for row in self.db.rows("budgets", data["date"][:7])
                    }
                    names.update(
                        row["category"]
                        for row in self.db.rows("transactions", data["date"][:7])
                    )
                    entered = data["category"].casefold()
                    data["category"] = next(
                        (
                            name
                            for name in sorted(names)
                            if entered in {name.casefold(), self.t(name).casefold()}
                        ),
                        data["category"],
                    )
                if (
                    table == "paychecks"
                    and sum(data[key] for key in ("essentials", "savings", "other"))
                    > data["amount"]
                ):
                    error.value = self.t("Allocations exceed take-home pay.")
                    self.page.update()
                    return
                self.db.save(table, data, existing.get("id"))
            except (ValueError, InvalidOperation, ArithmeticError) as exc:
                log_exception(exc, f"editor.save {table}", self.db.path)
                error.value = self.t("Invalid date or amount.")
                self.page.update()
                return
            except sqlite3.IntegrityError as exc:
                log_exception(exc, f"editor.save {table}", self.db.path)
                error.value = self.t("Unable to save. Check the values and try again.")
                self.page.update()
                return
            except sqlite3.OperationalError as exc:
                # Database locked (second app instance, backup running):
                # show a retryable error instead of crashing (B3).
                log_exception(exc, f"editor.save {table}", self.db.path)
                error.value = self.t("Unable to save. Check the values and try again.")
                self.page.update()
                return
            except (sqlite3.DatabaseError, OverflowError) as exc:
                # Corrupt database file, or a value too large for the
                # database: same retryable error, no crash (R3-6/R3-11).
                log_exception(exc, f"editor.save {table}", self.db.path)
                error.value = self.t("Unable to save. Check the values and try again.")
                self.page.update()
                return
            if table in ("transactions", "meals", "paychecks"):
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
                        color="white",
                    ),
                    ft.FilledButton(
                        self.t("Add: {item}", item=self.t("Transaction")),
                        bgcolor=self.accent,
                        color=self.dark,
                        on_click=lambda _: self.edit_transaction(),
                    ),
                ],
                spacing=8,
            ),
            padding=20,
            bgcolor=self.teal,
            border_radius=18,
        )
        by_category = categories(entries)
        return [
            hero,
            self.cards(
                [
                    ("Income", self.money(income)),
                    ("Expenses", self.money(expenses)),
                    ("Net", self.money(net)),
                    (
                        "Savings rate",
                        format_percent(net / income, "#,##0.00%", locale=self.language)
                        if income
                        else "—",
                    ),
                ]
            ),
            self.panel(
                "Monthly cash flow",
                [
                    self.bar(label, value, maximum)
                    for label, value in [
                        ("Income", income),
                        ("Expenses", expenses),
                        ("Net", net),
                    ]
                ],
            ),
            self.panel(
                "Spending by category",
                [
                    self.bar(label, value, expenses)
                    for label, value in by_category.items()
                ]
                or [self.note("Record an expense to see the category breakdown.")],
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
                row["currency"],
            )
        )
        actions = (
            self.actions("transactions", row, self.edit_transaction) if editable else ()
        )
        return self.row(
            row["description"], metadata, self.transaction_amount(row), actions
        )

    def edit_transaction(self, row=None):
        self.editor(
            "transactions",
            "Transaction",
            [
                ("description", "Description"),
                ("type", "Type", ("Expense", "Income")),
                ("amount_usd_cents", "Amount"),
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
        # Rendering every matching row as Flet controls took ~4 s for
        # 10,000 rows (R3-15). Paginate: 200 rows at a time, with a
        # "Show more" button for the rest.
        shown = {"limit": 200}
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
                        self.money(row["amount_usd_cents"]),
                    )
                )
            ]
            visible = matches[: shown["limit"]]
            listing.controls = [
                ft.Text(
                    self.t(
                        "{shown} of {all} transactions · Filtered net {net}",
                        shown=len(visible),
                        all=len(entries),
                        net=self.money(totals(matches)[2]),
                    ),
                    color=self.muted,
                    size=12,
                ),
                *(
                    [self.transaction_row(row) for row in visible]
                    or [
                        self.note(
                            "No transactions match these filters."
                            if entries
                            else "No transactions recorded for this month."
                        )
                    ]
                ),
            ]
            if len(matches) > shown["limit"]:
                def more(_):
                    shown["limit"] += 200
                    repaint()
                    self.page.update()

                listing.controls.append(
                    ft.TextButton(self.t("Show more"), on_click=more)
                )

        def changed(key, value):
            if key == "query":
                self.query = value
            else:
                self.filters[key] = value or ""
            shown["limit"] = 200  # a new search/filter starts paginated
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
                    ("Net", self.money(net)),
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
            try:
                self.db.toggle_bill(row["id"], self.month)
            except sqlite3.Error as exc:
                # Locked/corrupt database: log and stay put (R3-11).
                log_exception(exc, "bills.toggle", self.db.path)
                return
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
                "Record payments in Transactions to include them in monthly spending."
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
                "Record subscription charges in Transactions to include them in monthly spending."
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
                "Paycheck plans are forecasts. Record actual income in Transactions."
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
                ],
                row,
            )

        def adjust(row):
            rate = self.quote["rate"]
            field = ft.TextField(
                label=f"{self.t(action_text)} ({self.display_currency})",
                keyboard_type=ft.KeyboardType.NUMBER,
                autofocus=True,
            )
            error = ft.Text(color=self.red)

            def save(_):
                try:
                    entered = parse_decimal(field.value.strip(), locale=self.language)
                    amount = cents_from(entered, rate)
                    full = display_value(row["amount"], rate).quantize(
                        DecimalStep, rounding=ROUND_HALF_UP
                    )
                    if is_debt and entered == full and entered > 0:
                        amount = row["amount"]
                    if amount <= 0 or not self.db.change_balance(
                        table, row["id"], -amount if is_debt else amount
                    ):
                        raise ValueError
                except (ValueError, ArithmeticError) as exc:
                    log_exception(exc, f"targets.adjust {table}", self.db.path)
                    error.value = self.t("Invalid date or amount.")
                    self.page.update()
                    return
                except sqlite3.OperationalError as exc:
                    # Database locked: show a retryable error, don't crash (B3).
                    log_exception(exc, f"targets.adjust {table}", self.db.path)
                    error.value = self.t("Unable to save. Check the values and try again.")
                    self.page.update()
                    return
                except (sqlite3.DatabaseError, OverflowError) as exc:
                    log_exception(exc, f"targets.adjust {table}", self.db.path)
                    error.value = self.t("Unable to save. Check the values and try again.")
                    self.page.update()
                    return
                self.page.pop_dialog()
                self.render()

            self.dialog(action_text, [field, error], save)

        lines = []
        for row in rows:
            # A corrupt/legacy row with target 0 must show 0%, not crash (B4).
            progress = (
                ((row["target"] - row["amount"] if is_debt else row["amount"]))
                / row["target"]
                if row["target"]
                else 0
            )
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
            lines += [
                self.row(
                    row["name"],
                    subtitle,
                    self.money(row["amount"]),
                    self.actions(table, row, edit, *extra),
                ),
                ft.ProgressBar(
                    value=min(1.0, max(0.0, progress)), color=self.teal, bgcolor=self.track
                ),
            ]
        if is_debt:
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
                self.panel(
                    "Debt accounts",
                    lines or [self.note("No entries yet.")],
                    self.add_button(label, edit),
                ),
                self.note(
                    "Debt balances flow into Net Worth. Use Transactions to record any payment you want reflected in monthly cash flow."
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
        target = sum(weeks) * 100
        amount = sum(checked) * 100
        summary = self.row(
            self.t("Saved"),
            self.t("of {total}", total=self.money(target)),
            self.money(amount),
        )
        progress = ft.ProgressBar(value=amount / target, color=self.teal, bgcolor=self.track)

        def toggle(week):
            try:
                self.db.toggle_week(week)
            except sqlite3.Error as exc:
                # Locked/corrupt database: log and stay put (R3-11).
                log_exception(exc, "challenge.toggle", self.db.path)
                return
            updated = sum(self.db.weeks()) * 100
            summary.content.controls[0].controls[-1].value = self.money(updated)
            progress.value = updated / target
            self.page.update()

        checks = [
            ft.Checkbox(
                self.t("Week {week}", week=week) + " · " + self.money(week * 100),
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
                        first=self.money(100),
                        second=self.money(200),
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

    def food(self):
        meals = self.db.rows("meals", self.month)
        groceries = self.db.rows("groceries", self.month)

        def edit_meal(row=None):
            self.editor(
                "meals",
                "Meal",
                [
                    ("date", "Date"),
                    ("slot", "Meal", ("Breakfast", "Lunch", "Dinner", "Snack")),
                    ("name", "What are you having?"),
                ],
                row,
                {"date": self.entry_date(), "slot": "Dinner"},
            )

        def edit_grocery(row=None):
            self.editor(
                "groceries",
                "Grocery item",
                [("name", "Item"), ("qty", "Quantity"), ("amount", "Unit cost")],
                row,
                {"qty": 1, "month": self.month, "bought": 0},
            )

        def toggle(row):
            try:
                self.db.save(
                    "groceries", {**row, "bought": int(not row["bought"])}, row["id"]
                )
            except (sqlite3.Error, ValueError) as exc:
                # Locked/corrupt database (or a row that no longer
                # validates): log and stay put instead of crashing the
                # checkbox handler (R3-11).
                log_exception(exc, "food.toggle", self.db.path)
                return
            self.render()

        return [
            self.title(
                "Meal & Grocery Planner", "Plan meals and check off your shopping list"
            ),
            self.cards(
                [
                    ("Meals planned", str(len(meals))),
                    (
                        "Estimated grocery cost",
                        self.money(
                            sum(row["amount"] * row["qty"] for row in groceries)
                        ),
                    ),
                    (
                        "Left to buy",
                        self.money(
                            sum(
                                row["amount"] * row["qty"]
                                for row in groceries
                                if not row["bought"]
                            )
                        ),
                    ),
                ]
            ),
            self.panel(
                "Meal schedule",
                [
                    self.row(
                        row["name"],
                        f"{self.day_title(date.fromisoformat(row['date']))} · {self.t(row['slot'])}",
                        actions=self.actions("meals", row, edit_meal),
                    )
                    for row in reversed(meals)
                ]
                or [self.note("No entries yet.")],
                self.add_button("Meal", edit_meal),
            ),
            self.panel(
                "Grocery list",
                [
                    self.row(
                        row["name"],
                        f"{row['qty']} × {self.money(row['amount'])}",
                        self.money(row["qty"] * row["amount"]),
                        self.actions(
                            "groceries",
                            row,
                            edit_grocery,
                            ft.Checkbox(
                                self.t("Purchased"),
                                value=bool(row["bought"]),
                                on_change=lambda _, row=row: toggle(row),
                            ),
                        ),
                    )
                    for row in groceries
                ]
                or [self.note("No entries yet.")],
                self.add_button("Grocery item", edit_grocery),
            ),
        ]

    def analytics(self):
        budgets = {
            row["name"]: row["amount"]
            for row in self.db.rows("budgets", self.month)
        }
        data = analyze(self.db.rows("transactions"), self.month, budgets=budgets)
        category = data["categories"]
        expenses = sum(category.values())
        labels = ("Income", "Expenses", "Net")

        def stats(values):
            return [
                self.row(self.t(label), trailing=self.money(value))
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
                stats(data["month_over_month"])
                if data["month_over_month"] is not None
                else [self.note("No prior-month data.")],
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
            if value in CURRENCY_CODES:
                self.currency = value
                self.db.set_setting("currency", value)
                self.render()

        # Searchable currency picker: 154 currencies are too many for
        # a plain dropdown, so a search box filters the options live
        # (by code or name, e.g. "rupee" or "yen"). The current
        # currency is always kept visible, even if it doesn't match.
        def currency_options(query):
            q = (query or "").strip().lower()
            options = [
                ft.DropdownOption(key=code, text=f"{code} · {CURRENCY_NAMES[code]}")
                for code, name in ALL_CURRENCIES
                if not q or q in code.lower() or q in name.lower()
            ]
            if self.currency not in [o.key for o in options]:
                options.insert(
                    0,
                    ft.DropdownOption(
                        key=self.currency,
                        text=f"{self.currency} · {CURRENCY_NAMES[self.currency]}",
                    ),
                )
            return options

        currency_dropdown = ft.Dropdown(
            label=self.t("Display currency"),
            value=self.currency,
            menu_height=300,
            expand=True,
            options=currency_options(""),
            on_select=lambda e: currency(e.control.value),
        )

        def filter_currencies(e):
            currency_dropdown.options = currency_options(e.control.value)
            currency_dropdown.update()

        currency_search = ft.TextField(
            label=self.t("Search currencies"),
            expand=True,
            on_change=filter_currencies,
        )

        lead = ft.TextField(
            label=self.t("Days before due"),
            value=str(self.lead_days),
            keyboard_type=ft.KeyboardType.NUMBER,
            width=152,
        )

        def save(_):
            try:
                # B5: a None value (framework/programmatic edge) used to
                # raise an uncaught TypeError; treat it like an empty
                # field instead.
                days = int((lead.value or "").strip())
                if not 1 <= days <= 30:
                    raise ValueError
            except (ValueError, TypeError) as exc:
                log_exception(exc, "settings.save lead_days", self.db.path)
                lead.error_text = self.t("Invalid date or amount.")
                lead.update()
                return
            try:
                self.db.set_setting("bill_lead_days", days)
            except sqlite3.OperationalError as exc:
                # Database locked: show a retryable error, don't crash (B3).
                log_exception(exc, "settings.save lead_days", self.db.path)
                lead.error_text = self.t("Unable to save. Check the values and try again.")
                lead.update()
                return
            self.lead_days = days
            self.render()

        def reset():
            self.month = date.today().isoformat()[:7]
            self.db.reset(self.month)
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
            self.t("Rate source: {source}", source=quote["source"])
            if quote["source"]
            else self.t("Fixed fallback rate")
        )
        if stamp and not quote["live"]:
            source += " · " + self.t("Last update: {time}", time=stamp)
        def export_csv(_):
            """Write the month's transactions to a CSV file next to the
            database and report where it went."""
            try:
                text = self.db.export_transactions_csv(self.month)
                path = self.db.path.with_name(f"transactions-{self.month}.csv")
                path.write_text(text, encoding="utf-8")
            except OSError as exc:
                log_exception(exc, "settings.export_csv", self.db.path)
                export_status.value = self.t(
                    "Unable to save. Check the values and try again."
                )
                export_status.color = self.red
            else:
                export_status.value = self.t("Exported to {path}", path=str(path))
                export_status.color = self.teal
            self.page.update()

        export_status = ft.Text("", size=12, color=self.muted)

        # ---- Profiles ----
        # Each profile is a fully separate set of books; switching is
        # one click, like language/currency. Language and colour
        # scheme stay global; currency is per-profile.
        def kind_label(kind):
            return {
                "personal": "Personal profile",
                "family": "Family",
                "organization": "Organization",
            }.get(kind, "Custom")

        def rename_profile(p):
            field = ft.TextField(label=self.t("Profile name"), value=p["name"])

            def save(_):
                if self.db.rename_profile(p["id"], field.value or ""):
                    self.refresh_profiles()
                self.page.pop_dialog()
                self.render()

            self.dialog("Rename profile", [field], save)

        def delete_profile(p):
            if len(self.profiles) <= 1:
                return

            def do_delete():
                self.db.delete_profile(p["id"])
                self.refresh_profiles()
                self.currency = (
                    self.active_profile["currency"] if self.active_profile else "USD"
                )
                self.quote = self.rates.quote(self.currency)

            self.confirm(
                "Delete this profile and all of its data? This cannot be undone.",
                do_delete,
            )

        def profile_row(p):
            is_active = self.active_profile and p["id"] == self.active_profile["id"]
            subtitle = f"{self.t(kind_label(p['kind']))} · {p['currency']}"
            if is_active:
                subtitle += f" · {self.t('Active profile')}"
            actions = []
            if not is_active:
                actions.append(
                    ft.TextButton(
                        self.t("Switch profile"),
                        on_click=lambda _, pid=p["id"]: self.switch_profile(pid),
                    )
                )
            actions.append(
                ft.TextButton(
                    self.t("Rename profile"),
                    on_click=lambda _, prof=p: rename_profile(prof),
                )
            )
            actions.append(
                ft.TextButton(
                    self.t("Delete profile"),
                    disabled=len(self.profiles) <= 1,
                    on_click=lambda _, prof=p: delete_profile(prof),
                )
            )
            return self.row(p["name"], subtitle, actions=actions)

        # New-profile form: name + kind + preset + currency. Picking
        # a preset sets the kind it implies (wedding -> family).
        new_name = ft.TextField(label=self.t("Profile name"), expand=True)
        preset_descs = {pid: PRESETS[pid]["desc"] for pid in PRESETS}
        preset_desc = ft.Text(
            self.t(preset_descs["personal"]), color=self.muted, size=12
        )
        new_kind = self.dropdown(
            "Profile kind",
            [
                ("personal", "Personal profile"),
                ("family", "Family"),
                ("organization", "Organization"),
                ("custom", "Custom"),
            ],
            "personal",
        )

        def on_preset_change(pid):
            new_kind.value = preset_kind(pid)
            new_kind.update()
            preset_desc.value = self.t(preset_descs.get(pid, ""))
            preset_desc.update()

        new_preset = self.dropdown(
            "Preset",
            [(pid, PRESETS[pid]["label"]) for pid in PRESETS],
            "personal",
            on_preset_change,
        )
        new_currency = self.dropdown(
            "Display currency",
            [(code, f"{code} · {name}") for code, name in ALL_CURRENCIES],
            self.currency,
        )

        def create_new(_):
            name = (new_name.value or "").strip()
            if not name:
                new_name.error_text = self.t("Enter a profile name")
                new_name.update()
                return
            self.create_profile(
                name,
                new_kind.value or "personal",
                new_preset.value or "personal",
                new_currency.value or self.currency,
            )

        profiles_controls = [
            *[profile_row(p) for p in self.profiles],
            *(
                [self.note("You cannot delete the last profile.")]
                if len(self.profiles) <= 1
                else []
            ),
            ft.Text(
                self.t("New profile"), size=15, color=self.ink, weight=ft.FontWeight.BOLD
            ),
            new_name,
            ft.Row([new_kind, new_preset], wrap=True),
            preset_desc,
            new_currency,
            ft.FilledButton(
                self.t("Create profile"), bgcolor=self.teal, color="white",
                on_click=create_new,
            ),
        ]

        return [
            self.title("Settings"),
            self.panel("Profiles", profiles_controls),
            self.panel(
                "Language",
                [
                    self.dropdown(
                        "Language", list(LANGUAGES.items()), self.language, language
                    )
                ],
            ),
            self.panel(
                "Currency",
                [
                    currency_search,
                    currency_dropdown,
                    self.note(
                        "Amounts are saved in USD. Currency changes affect display and entry only."
                    ),
                    self.note(
                        "Currency is set per profile — switching profiles switches currency too."
                    ),
                    *(
                        [
                            ft.Text(
                                self.t(
                                    "No live rate for this currency yet — amounts are shown in USD."
                                ),
                                color=self.red,
                                size=12,
                            )
                        ]
                        if not quote["available"]
                        else []
                    ),
                    ft.Text(
                        status,
                        color=self.teal if quote["live"] else self.red,
                        weight=ft.FontWeight.BOLD,
                    ),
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
                "Colour scheme",
                [
                    self.dropdown(
                        "Colour scheme",
                        [(key, SCHEMES[key]["label"]) for key in SCHEMES],
                        self.color_scheme,
                        self.apply_scheme,
                    ),
                    self.note("One click changes the whole app."),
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
                        self.t("Reset demo data"),
                        on_click=lambda _: self.confirm(
                            "Restore demo data?",
                            reset,
                            # Reset is per-profile: the default profile
                            # restores the demo data, any other profile
                            # re-seeds its own preset's structure.
                            "This replaces the saved records with demo data."
                            if self.active_profile
                            and self.active_profile["seed_transactions"]
                            else "This replaces this profile's records with its preset's starting structure.",
                        ),
                    ),
                ],
            ),
            self.panel(
                "Export data",
                [
                    self.note(
                        "Transactions as CSV (date, amount_usd, currency, "
                        "exchange_rate, category, payment_method, type, "
                        "description), saved next to the database."
                    ),
                    ft.TextButton(
                        self.t("Export transactions (CSV)"),
                        icon=ft.Icons.DOWNLOAD,
                        on_click=export_csv,
                    ),
                    export_status,
                ],
            ),
        ]
