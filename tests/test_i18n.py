"""i18n failure-point tests: all languages, missing keys, RTL, bad input."""

import pytest

from src.i18n import LANGUAGES, ORDER, RTL, STRINGS, translate


def test_all_11_languages_present():
    assert set(LANGUAGES) == {"en", "fr", "es", "nl", "de", "it", "pt",
                              "ar", "zh", "hi", "ur"}
    assert len(LANGUAGES) == 11
    assert RTL == {"ar", "ur"}


def test_every_string_has_a_translation_for_every_language():
    """Each STRINGS entry must have exactly len(ORDER) == 10 translations."""
    bad = {k: len(v) for k, v in STRINGS.items() if len(v) != len(ORDER)}
    assert not bad, f"entries with wrong translation count: {bad}"


def test_no_empty_translations():
    empty = [(k, i) for k, v in STRINGS.items()
             for i, text in enumerate(v) if not text or not text.strip()]
    assert not empty, f"empty translations: {empty[:5]}"


def test_translate_all_languages_all_keys():
    for lang in LANGUAGES:
        for key in STRINGS:
            out = translate(lang, key)
            assert isinstance(out, str) and out, (lang, key)


def test_translate_with_placeholders_all_languages():
    key = "Save {first} in week 1, {second} in week 2, and increase by {first} each week"
    for lang in LANGUAGES:
        out = translate(lang, key, first="$1.00", second="$2.00")
        assert "$1.00" in out and "$2.00" in out, lang
        assert "{" not in out and "}" not in out, (lang, out)


def test_missing_key_falls_back_to_english():
    assert translate("fr", "This key does not exist anywhere") == \
        "This key does not exist anywhere"
    assert translate("ur", "Untranslated {x}", x="v") == "Untranslated v"


def test_unknown_language_falls_back_to_english():
    assert translate("xx", "Dashboard") == "Dashboard"
    assert translate("", "Dashboard") == "Dashboard"
    assert translate(None, "Dashboard") == "Dashboard"


def test_english_is_identity():
    for key in list(STRINGS)[:20]:
        assert translate("en", key) == key


def test_missing_placeholder_value_raises():
    # A translated string with a placeholder called without that value.
    key = "Save {first} in week 1, {second} in week 2, and increase by {first} each week"
    with pytest.raises(KeyError):
        translate("fr", key, first="$1.00")  # second missing


def test_rtl_languages():
    assert translate("ar", "Dashboard") != "Dashboard"
    assert translate("ur", "Dashboard") != "Dashboard"
    assert "ar" in RTL and "ur" in RTL and "en" not in RTL


def test_braces_in_user_text_do_not_crash():
    # Category names come from user data and are passed through t().
    assert translate("fr", "{not a placeholder}") == "{not a placeholder}"
    assert translate("fr", "100% {sure}") == "100% {sure}"


def test_translate_with_extra_values_is_tolerated():
    assert translate("en", "Dashboard", unused="x") == "Dashboard"
