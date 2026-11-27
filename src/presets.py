"""One-tap starter presets for new profiles.

A preset seeds STRUCTURE — budget categories and limits, typical
bills and subscriptions, savings goals, and the challenge setup —
not a pile of fake transactions. New profiles start empty of
transactions; only the migrated default Personal profile keeps the
demo transactions. All amounts are integer USD cents, mirroring the
TypeScript app's presets (same figures, x100).

STRUCTURE NOTE (for the planned single-preset branch variants):
each preset is ONE self-contained dict below, collected in PRESETS.
A single-intent branch (e.g. Wedding only) is derived by taking one
dict + the shared profile shell — no preset logic lives anywhere
else. The Wedding preset matches the project's Wedding Planner
Sheets: category budgets sum to exactly $30,750 (Venue 8300,
Catering 7100, Photo & Video 4700, Attire 3400, Flowers & Decor
1700, Music 1500, Other 1350, Rings 1000, Stationery 600,
Hair & Beauty 400, Transport 400, Guests 300).

Each preset dict has:
  id, kind, label (English i18n key), desc (English i18n key),
  budgets: [(name, cents)], bills: [(name, cents, due_day)],
  subscriptions: [(name, cents, day)],
  paychecks: [(day, name, cents, essentials, savings, other)],
  debts: [(name, remaining_cents, target_cents)],
  goals: [(name, saved_cents, target_cents)],
  accounts: [(name, cents, "Asset"|"Liability")],
  meals: [(day, name, slot)],
  groceries: [(name, cents, qty)],
  challenge_weeks: [week numbers pre-marked done]
"""

# The Personal preset mirrors the default demo setup (same budgets,
# bills, subscriptions, paychecks, debts, goals and accounts as the
# seed, challenge 20 weeks done) but with no transactions — the demo
# transactions stay only with the migrated default profile.
PERSONAL = {
    "id": "personal",
    "kind": "personal",
    "label": "Monthly Budget",
    "desc": "Everyday personal budget with the usual categories, bills and goals.",
    "budgets": [
        ("Housing", 105000), ("Groceries", 40000), ("Utilities", 20000),
        ("Transport", 20000), ("Subscriptions", 32000), ("Personal", 12000),
    ],
    "bills": [
        ("Rent", 105000, 3), ("Internet", 6000, 10), ("Electricity", 10223, 16),
    ],
    "subscriptions": [
        ("Streaming bundle", 2999, 4), ("Fitness membership", 6900, 7),
        ("Software suite", 5999, 12), ("Mobile plan", 7999, 16),
        ("Cloud storage", 999, 20), ("Meal membership", 7031, 25),
    ],
    "paychecks": [
        (1, "Paycheck", 320000, 180000, 60000, 20000),
        (12, "Freelance work", 35000, 10000, 15000, 5000),
    ],
    "debts": [
        ("Auto loan", 950000, 1400000), ("Credit card", 400000, 520000),
    ],
    "goals": [
        ("Emergency fund", 200000, 500000), ("Vacation", 57000, 250000),
        ("Home upgrades", 20000, 150000),
    ],
    "accounts": [
        ("Home equity value", 5800000, "Asset"), ("Investments", 997000, "Asset"),
        ("Cash and savings", 390000, "Asset"), ("Other liabilities", 0, "Liability"),
    ],
    "meals": [
        (5, "Lemon chicken and rice", "Dinner"),
        (6, "Black bean tacos", "Dinner"),
        (7, "Roasted vegetable wraps", "Lunch"),
    ],
    "groceries": [
        ("Chicken breast", 900, 1), ("Brown rice", 350, 1),
        ("Bell peppers", 150, 3),
    ],
    "challenge_weeks": list(range(1, 21)),
}

FAMILY = {
    "id": "family",
    "kind": "family",
    "label": "Household Budget",
    "desc": "Shared household budget: groceries, rent, kids, and family goals.",
    "budgets": [
        ("Rent/Mortgage", 120000), ("Groceries", 60000), ("Utilities", 25000),
        ("Transport", 25000), ("Kids & School", 30000), ("Health", 20000),
        ("Entertainment", 15000), ("Dining", 20000),
    ],
    "bills": [
        ("Rent/Mortgage", 120000, 1), ("Electricity", 12000, 12),
        ("Water", 6000, 15), ("Internet", 7000, 10), ("Phone", 9000, 18),
    ],
    "subscriptions": [
        ("Internet", 7000, 10), ("Phone plan", 9000, 18),
        ("Streaming", 2500, 4),
    ],
    "paychecks": [],
    "debts": [],
    "goals": [
        ("Family emergency fund", 0, 600000),
        ("Kids education", 0, 1000000),
        ("Family vacation", 0, 300000),
    ],
    "accounts": [],
    "meals": [],
    "groceries": [],
    "challenge_weeks": [],
}

ORGANIZATION = {
    "id": "organization",
    "kind": "organization",
    "label": "Small Business",
    "desc": "Small business books: payroll, supplies, marketing, tax reserve.",
    "budgets": [
        ("Rent", 120000), ("Payroll", 300000), ("Supplies", 50000),
        ("Marketing", 40000), ("Tax", 80000), ("Software", 25000),
    ],
    "bills": [
        ("Office rent", 120000, 1), ("Software suite", 25000, 5),
    ],
    "subscriptions": [
        ("Accounting software", 4900, 5), ("Cloud storage", 2000, 20),
    ],
    "paychecks": [],
    "debts": [],
    "goals": [
        ("Tax reserve", 0, 600000),
        ("Business emergency fund", 0, 500000),
    ],
    "accounts": [],
    "meals": [],
    "groceries": [],
    "challenge_weeks": [],
}

WEDDING = {
    "id": "wedding",
    "kind": "family",
    "label": "Wedding Planner",
    "desc": "Wedding budget of $30,750 across venue, catering, photo and more.",
    "budgets": [
        ("Venue", 830000), ("Catering", 710000), ("Photo & Video", 470000),
        ("Attire", 340000), ("Flowers & Decor", 170000), ("Music", 150000),
        ("Other", 135000), ("Rings", 100000), ("Stationery", 60000),
        ("Hair & Beauty", 40000), ("Transport", 40000), ("Guests", 30000),
    ],
    "bills": [
        ("Monthly wedding savings", 150000, 1),
    ],
    "subscriptions": [],
    "paychecks": [],
    "debts": [],
    "goals": [
        ("Wedding fund", 0, 3075000),
    ],
    "accounts": [],
    "meals": [],
    "groceries": [],
    "challenge_weeks": [],
}

YEARLY_SAVING = {
    "id": "yearly-saving",
    "kind": "personal",
    "label": "Yearly Saving Plan",
    "desc": "A year of saving: the 52-week challenge plus yearly goals.",
    "budgets": [
        ("Savings", 15000), ("Groceries", 40000), ("Transport", 20000),
        ("Utilities", 20000), ("Personal", 15000),
    ],
    "bills": [
        ("Savings auto-transfer", 11500, 1),
    ],
    "subscriptions": [],
    "paychecks": [],
    "debts": [],
    "goals": [
        ("52-week challenge fund", 0, 137800),
        ("Holiday fund", 0, 100000),
        ("Emergency fund", 0, 500000),
    ],
    "accounts": [],
    "meals": [],
    "groceries": [],
    "challenge_weeks": [],
}

GOAL_SAVING = {
    "id": "goal-saving",
    "kind": "personal",
    "label": "Saving for a Goal",
    "desc": "Focused on one goal: a monthly contribution plan to reach it.",
    "budgets": [
        ("Goal savings", 30000), ("Groceries", 30000), ("Transport", 15000),
    ],
    "bills": [
        ("Goal contribution", 30000, 1),
    ],
    "subscriptions": [],
    "paychecks": [],
    "debts": [],
    "goals": [
        ("New car fund", 0, 800000),
    ],
    "accounts": [],
    "meals": [],
    "groceries": [],
    "challenge_weeks": [],
}

BLANK = {
    "id": "blank",
    "kind": "custom",
    "label": "Blank",
    "desc": "Empty books — add your own categories and goals.",
    "budgets": [],
    "bills": [],
    "subscriptions": [],
    "paychecks": [],
    "debts": [],
    "goals": [],
    "accounts": [],
    "meals": [],
    "groceries": [],
    "challenge_weeks": [],
}

# One preset = one dict. A single-preset branch takes one entry.
PRESETS = {
    "personal": PERSONAL,
    "family": FAMILY,
    "organization": ORGANIZATION,
    "wedding": WEDDING,
    "yearly-saving": YEARLY_SAVING,
    "goal-saving": GOAL_SAVING,
    "blank": BLANK,
}

PRESET_IDS = tuple(PRESETS)
PROFILE_KINDS = ("personal", "family", "organization", "custom")


def is_preset(value):
    return isinstance(value, str) and value in PRESETS


def is_profile_kind(value):
    return isinstance(value, str) and value in PROFILE_KINDS


def preset_kind(preset_id):
    """The kind a preset implies (wedding -> family, blank -> custom)."""
    preset = PRESETS.get(preset_id)
    return preset["kind"] if preset else "custom"
