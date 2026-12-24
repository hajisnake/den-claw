"""REMOVED in Den Claw Developer Edition.

The OpenClaw gateway client was deleted together with every other external
AI provider. server.py and provider_layer_gateway.py still import the
exception names and helpers below; they now report a clean "not available"
instead of talking to a gateway that no longer exists here.
"""

REMOVED_MESSAGE = "OpenClaw was removed in the Den Claw Developer Edition."


class GatewayClientError(Exception):
    """The gateway is not available in Den Claw."""


class GatewayUnavailableError(GatewayClientError):
    pass


class GatewayDisconnectedError(GatewayClientError):
    pass


def scope_problem(missing_scopes=None):
    """No gateway, hence no missing scopes to explain."""
    return None


class GatewayClient:
    """Inert stand-in: always offline, requests always fail clearly."""

    def __init__(self, *args, **kwargs):
        pass

    def status(self, *args, **kwargs):
        return {
            "ok": False,
            "state": "offline",
            "generation": 0,
            "transport": "none",
            "detail": REMOVED_MESSAGE,
            "missingScopes": [],
            "device": None,
        }

    def request(self, *args, **kwargs):
        raise GatewayUnavailableError(REMOVED_MESSAGE)
