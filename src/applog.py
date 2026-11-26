"""File logging for the native app.

Exceptions are written to ``budget.log`` next to the database file, so a
crash in the field leaves a trace instead of vanishing. Logging never
raises: if the log file cannot be written, the error is silently dropped
rather than masking the original problem.
"""

import logging
from pathlib import Path

_LOGGERS = {}


def log_path(db_path):
    """Path of the log file for a database at ``db_path``."""
    return Path(db_path).with_name("budget.log")


def _logger(db_path):
    path = str(log_path(db_path))
    logger = _LOGGERS.get(path)
    if logger is None:
        logger = logging.getLogger(f"monthly-budget-planner:{path}")
        logger.setLevel(logging.ERROR)
        logger.propagate = False
        try:
            handler = logging.FileHandler(path, encoding="utf-8")
            handler.setFormatter(
                logging.Formatter("%(asctime)s %(levelname)s %(message)s")
            )
            logger.addHandler(handler)
        except OSError:
            # Log file unwritable (read-only dir, etc.): keep a logger
            # with no handlers so log_exception() stays a no-op.
            logger.addHandler(logging.NullHandler())
        _LOGGERS[path] = logger
    return logger


def log_exception(exc, context, db_path):
    """Record ``exc`` with ``context`` in the log next to the database.

    Never raises, even if the log file cannot be written.
    """
    try:
        _logger(db_path).exception("%s: %s", context, exc)
    except Exception:  # noqa: BLE001 - logging must never crash the app
        pass
