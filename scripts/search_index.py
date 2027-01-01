"""Extract searchable homepage fields from the existing gallery markup.

Scoring lives only in assets/gallery.js; scripts/check_gallery.cjs exercises it.
"""
from __future__ import annotations

import re
from pathlib import PurePosixPath


def group_name(heading: str) -> str:
    return re.sub(r"^(?:\([a-z]\)|[①-⑳])\s*|\s+\d+\s*个部件$", "", heading)


def component_keys(article_id: str, images: list[tuple[str, str]]) -> list[str]:
    keys = [article_id]
    for source, _ in images:
        path = PurePosixPath(source)
        keys.extend((path.name, path.stem))
    return list(dict.fromkeys(keys))


def descriptions(images: list[tuple[str, str]], texts: list[str]) -> list[str]:
    return [*(alt for _, alt in images if alt), *texts]
