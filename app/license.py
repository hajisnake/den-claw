"""Den Claw — Developer Edition license status.

Den Claw is a fork of My Virtual Office (AGPL-3.0, see LICENSE and NOTICE
in the repository root). This Developer Edition ships with the built-in
developer mode enabled: every feature is unlocked, there is no agent
limit, no demo watermark and no online activation.

The old Lemon Squeezy activation code was removed together with the demo
gating. The public functions keep the exact shapes server.py and the
pages expect, so the office UI behaves as the licensed edition:

- get_license_status() -> licensed, tier "DEV", demo False
- check_feature(name)   -> True
- get_agent_limit()     -> 0 (unlimited)

For tests and screenshots the old demo limits can be forced with the
environment variable DENCLAW_DEMO=1.
"""

import os

TIERS = {
    "DEV": {"name": "Developer Edition", "price": "-", "features": "all"},
    "EARLY": {"name": "Early Bird", "price": "$9.99", "features": "all"},
    "FULL": {"name": "Full License", "price": "$35.99", "features": "all"},
}

# Kept for compatibility with older callers and DENCLAW_DEMO=1 runs.
DEMO_LIMITS = {
    "maxAgents": 3,
    "browserPanel": False,
    "smsPanel": False,
    "cronManager": False,
    "whisper": False,
    "watermark": True,
}


def _demo_forced():
    """True only when a test explicitly forces the old demo limits."""
    return os.environ.get("DENCLAW_DEMO", "").strip() == "1"


def _is_internal():
    """Developer Edition is the default build of Den Claw."""
    return not _demo_forced()


def get_license_status():
    """Current license status (Developer Edition unless DENCLAW_DEMO=1)."""
    if _demo_forced():
        return {
            "licensed": False,
            "tier": None,
            "tierName": "Demo",
            "demo": True,
            "limits": DEMO_LIMITS,
            "activatedAt": None,
        }
    return {
        "licensed": True,
        "tier": "DEV",
        "tierName": "Developer Edition",
        "demo": False,
        "limits": None,
        "activatedAt": None,
    }


def activate_license(key):
    """Developer Edition needs no activation; kept for the setup wizard API."""
    return {"ok": True, "tier": "DEV", "tierName": "Developer Edition", "error": None}


def deactivate_license():
    """No-op in the Developer Edition (there is nothing to deactivate)."""
    return {"ok": True}


def check_feature(feature):
    """Every feature is available in the Developer Edition."""
    if not _demo_forced():
        return True
    return DEMO_LIMITS.get(feature, True)


def get_agent_limit():
    """Maximum number of agents (0 = unlimited)."""
    if _demo_forced():
        return DEMO_LIMITS.get("maxAgents", 3)
    return 0


if __name__ == "__main__":
    import json
    import sys

    if len(sys.argv) < 2 or sys.argv[1].lower() == "status":
        print(json.dumps(get_license_status(), indent=2))
    elif sys.argv[1].lower() == "activate":
        print(json.dumps(activate_license(sys.argv[2] if len(sys.argv) > 2 else ""), indent=2))
    elif sys.argv[1].lower() == "deactivate":
        print(json.dumps(deactivate_license(), indent=2))
    else:
        print(f"Unknown command: {sys.argv[1]}")
        sys.exit(1)
