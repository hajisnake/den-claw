"""REMOVED in Den Claw Developer Edition.

The OpenClaw leftovers cleaner was deleted with the OpenClaw provider.
This stub keeps the functions server.py's settings page calls; they report
that nothing is left to clean because OpenClaw is not part of Den Claw.
"""

DOCTOR_COMMAND = ""


def detect_text(raw: str = "") -> dict:
    return {
        "found": False,
        "canClean": False,
        "reason": "OpenClaw was removed in the Den Claw Developer Edition.",
    }


def detect(config=None, ports=(), hosts=()) -> dict:
    return detect_text("")


def cleanup(config=None, ports=(), hosts=(), keep_origins=False) -> list:
    return []
