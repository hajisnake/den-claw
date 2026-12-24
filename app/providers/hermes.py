"""REMOVED in Den Claw Developer Edition.

The Hermes provider (external AI gateway/API models) was deleted: Den Claw
ships exactly one agent engine — its own. This stub keeps the import
surface server.py, discovery.py and providers/builtin.py expect, so the
office boots unchanged; every operation reports the provider as removed.
"""

REMOVED_MESSAGE = (
    "Hermes was removed in the Den Claw Developer Edition. "
    "Den Claw agents run on the built-in Den Claw engine instead."
)


def discover_api_connections(*args, **kwargs):
    """No Hermes API connections exist in Den Claw."""
    return []


class _RemovedProvider:
    def __init__(self, *args, **kwargs):
        pass

    def discover_agents(self, *args, **kwargs):
        return []

    def test(self, *args, **kwargs):
        return {"ok": False, "error": REMOVED_MESSAGE}

    def __getattr__(self, name):
        def _call(*args, **kwargs):
            raise RuntimeError(REMOVED_MESSAGE)

        return _call


# Historical names kept for import compatibility.
HermesProvider = _RemovedProvider
HermesApiClient = _RemovedProvider
