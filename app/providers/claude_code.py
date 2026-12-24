"""REMOVED in Den Claw Developer Edition.

The Claude Code provider (external AI CLI + Anthropic models) was deleted:
Den Claw ships exactly one agent engine — its own. This stub keeps the
import surface server.py and discovery.py expect, so the office boots
unchanged; every operation reports the provider as removed.
"""

REMOVED_MESSAGE = (
    "Claude Code was removed in the Den Claw Developer Edition. "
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


# Historical name kept for import compatibility.
ClaudeCodeProvider = _RemovedProvider
