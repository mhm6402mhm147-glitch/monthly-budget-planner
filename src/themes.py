"""Colour schemes for the native Monthly Budget Planner.

Same six schemes as the TypeScript web app (same names, same
palettes), applied by swapping the Planner's palette attributes and
the page theme in one place. The choice is stored in the SQLite
settings (``color_scheme``) like language and currency.

Contrast was checked the same way as the web app: white text on the
primary colour is >= 4.9:1 in every scheme, body text on the page
background is >= 13:1, muted text on surfaces >= 4.9:1. The Dark
scheme also switches the page to Flet's dark theme mode so default
(uncoloured) text stays readable.
"""

DEFAULT_SCHEME = "teal-gold"

# Fields: primary (headers, buttons), dark (app bar / footer),
# accent (active icons, highlights), paper (page background),
# surface (cards, panels), ink (headings / values), muted (notes),
# line (borders), red (danger), track (progress-bar background),
# soft (pale highlight row), highlight (last-row highlight),
# nav_active (active footer button), nav_text (inactive footer icon).
SCHEMES = {
    "teal-gold": {
        "label": "Teal & Gold",
        "primary": "#0F4C5C", "dark": "#103842", "accent": "#E9C46A",
        "paper": "#F1F5F2", "surface": "#FFFFFF", "ink": "#15333A",
        "muted": "#51676B", "line": "#DBE6E1", "red": "#943B33",
        "track": "#E3ECE7", "soft": "#DFECE6", "highlight": "#FFF4D7",
        "nav_active": "#20505B", "nav_text": "#E2EEEE",
        "theme_mode": "light",
    },
    "dark": {
        "label": "Dark",
        "primary": "#1F7A8C", "dark": "#0D323C", "accent": "#E9C46A",
        "paper": "#10181B", "surface": "#1B262B", "ink": "#E9F2F2",
        "muted": "#A7BDC0", "line": "#31484E", "red": "#EF9A9A",
        "track": "#22333A", "soft": "#22352C", "highlight": "#3A3220",
        "nav_active": "#2A5A66", "nav_text": "#A7BDC0",
        "theme_mode": "dark",
    },
    "ocean": {
        "label": "Ocean Blue",
        "primary": "#14507E", "dark": "#0D3554", "accent": "#F2B705",
        "paper": "#EDF3F7", "surface": "#FFFFFF", "ink": "#16242E",
        "muted": "#5B7280", "line": "#D8E4EA", "red": "#943B33",
        "track": "#E4EEF5", "soft": "#E2EDF4", "highlight": "#FFF4D7",
        "nav_active": "#1E5C86", "nav_text": "#CFE0EA",
        "theme_mode": "light",
    },
    "forest": {
        "label": "Forest Green",
        "primary": "#1E5631", "dark": "#143D22", "accent": "#D9A441",
        "paper": "#EFF5EC", "surface": "#FFFFFF", "ink": "#1D2B1F",
        "muted": "#5F7263", "line": "#DBE5DA", "red": "#943B33",
        "track": "#E6F0E4", "soft": "#E4EFE2", "highlight": "#FFF4D7",
        "nav_active": "#2A6B3F", "nav_text": "#D5E5D8",
        "theme_mode": "light",
    },
    "rose": {
        "label": "Rose & Blush",
        "primary": "#8E3B5C", "dark": "#5C2540", "accent": "#E0A458",
        "paper": "#FAF3F4", "surface": "#FFFFFF", "ink": "#2E1F26",
        "muted": "#7A6570", "line": "#EADDE0", "red": "#943B33",
        "track": "#F5E6EA", "soft": "#F6E8EB", "highlight": "#FFF4D7",
        "nav_active": "#A34A6D", "nav_text": "#EBD5DC",
        "theme_mode": "light",
    },
    "sunset": {
        "label": "Sunset",
        "primary": "#9C4A1A", "dark": "#6E3410", "accent": "#F2C14E",
        "paper": "#FDF6EE", "surface": "#FFFFFF", "ink": "#2E2118",
        "muted": "#7A6A5C", "line": "#ECDFD2", "red": "#943B33",
        "track": "#FBEEDF", "soft": "#FBEEDF", "highlight": "#FFF4D7",
        "nav_active": "#B25A22", "nav_text": "#F2E0CC",
        "theme_mode": "light",
    },
}


def is_color_scheme(value):
    return isinstance(value, str) and value in SCHEMES
