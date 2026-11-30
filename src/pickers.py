"""Searchable popup lists for profile settings."""
from functools import lru_cache
import json
from pathlib import Path
from unicodedata import category, normalize

import flet as ft
from babel import Locale
from babel.numbers import get_currency_name

from .i18n import LANGUAGES
from .rates import CURRENCIES

COUNTRY_TERMS = json.loads(Path(__file__).with_name("currency_countries.json").read_text(encoding="utf-8"))
ENGLISH_LANGUAGES = Locale("en").languages


def search_key(text):
    return "".join(char for char in normalize("NFKD", text) if not category(char).startswith("M")).casefold().strip()


@lru_cache(maxsize=len(LANGUAGES))
def currency_options(language):
    return tuple((code, f"{code} · {name}", search_key(
        f"{code} {name} {get_currency_name(code, locale='en')} {COUNTRY_TERMS[code]}"
    )) for code in CURRENCIES for name in (get_currency_name(code, locale=language),))


LANGUAGE_OPTIONS = tuple(
    (code, name, search_key(f"{code} {name} {ENGLISH_LANGUAGES[code]}"))
    for code, name in LANGUAGES.items()
)


def search_picker(page, translate, label, options, value, *, rtl=False, on_change=None):
    names = {code: name for code, name, _ in options}
    title = translate(label)

    def button_text(code):
        return f"{title}: {names[code]}"

    def open_picker(_):
        def select(code):
            page.pop_dialog()
            if on_change:
                on_change(code)
            else:
                button.data = code
                button.content = button_text(code)
                button.update()

        search = ft.TextField(label=translate("Search"), autofocus=True, rtl=rtl)
        results = ft.ListView(height=260, spacing=2)

        def update_results(_=None):
            needle = search_key(search.value or "")
            results.controls = [
                ft.TextButton(name, on_click=lambda _, code=code: select(code))
                for code, name, terms in options if needle in terms
            ] or [ft.Text(translate("No results"))]

        def search_changed(_):
            update_results()
            results.update()

        search.on_change = search_changed
        update_results()
        page.show_dialog(ft.AlertDialog(
            modal=True, rtl=rtl, title=ft.Text(title),
            content=ft.Container(width=400, content=ft.Column([search, results], tight=True)),
            actions=[ft.TextButton(translate("Cancel"), on_click=lambda _: page.pop_dialog())],
        ))

    button = ft.OutlinedButton(button_text(value), icon=ft.Icons.ARROW_DROP_DOWN,
                               data=value, on_click=open_picker)
    return button
