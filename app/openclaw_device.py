"""REMOVED in Den Claw Developer Edition.

OpenClaw device pairing was deleted with the OpenClaw provider. This stub
keeps the import surface server.py expects: nothing is ever paired.
"""

from typing import Any


def pairing_status(device: Any = None) -> dict:
    """No device exists, so there is no pairing status to report."""
    return {}


class OpenClawDevice:
    """Inert stand-in for the removed OpenClaw device identity."""

    def __init__(self, *args, **kwargs):
        pass

    def paired_for(self, *args, **kwargs):
        return False

    def public(self, *args, **kwargs):
        return {}

    def sign_connect(self, *args, **kwargs):
        return None

    def __getattr__(self, name):
        def _call(*args, **kwargs):
            return None

        return _call
