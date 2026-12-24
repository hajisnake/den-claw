"""REMOVED in Den Claw Developer Edition.

The Google Antigravity provider (external AI CLI/models) was deleted:
Den Claw ships exactly one agent engine — its own. This stub keeps the
import surface providers/builtin.py expects; every operation reports the
provider removed.
"""

REMOVED_MESSAGE = (
    "Antigravity was removed in the Den Claw Developer Edition. "
    "Den Claw agents run on the built-in Den Claw engine instead."
)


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


AntigravityProvider = _RemovedProvider
