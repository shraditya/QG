"""Prompt template loader.

Prompts live as versioned YAML files under templates/ — separate from code so
they can be reviewed, diffed, and evolved independently (see each file's
`changelog`). Templates are Jinja2 with StrictUndefined: a typo'd variable
fails loudly at render time instead of silently emitting an empty string.
"""

from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from jinja2 import Environment, StrictUndefined

_TEMPLATES_DIR = Path(__file__).parent / "templates"

_env = Environment(undefined=StrictUndefined, trim_blocks=True, lstrip_blocks=True)


@lru_cache(maxsize=32)
def _load(name: str) -> dict[str, Any]:
    path = _TEMPLATES_DIR / f"{name}.yaml"
    if not path.exists():
        raise FileNotFoundError(f"Prompt template not found: {name} ({path})")
    with open(path, encoding="utf-8") as fh:
        return yaml.safe_load(fh)


def render_prompt(name: str, **variables: Any) -> str:
    """Render a named prompt template with the given variables."""
    spec = _load(name)
    defaults = {
        key: meta.get("default")
        for key, meta in (spec.get("variables") or {}).items()
        if isinstance(meta, dict) and "default" in meta
    }
    return _env.from_string(spec["template"]).render({**defaults, **variables})


def prompt_metadata(name: str) -> dict[str, Any]:
    """Template metadata (version, model target, …) without the body."""
    spec = _load(name)
    return {k: v for k, v in spec.items() if k != "template"}
