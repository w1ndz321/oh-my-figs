#!/usr/bin/env python3
"""Small, deterministic search primitives shared by index checks and fixtures.

The browser keeps the same algorithm in ``assets/gallery.js`` so the generated
HTML remains usable from ``file://`` without a server or a runtime dependency.
"""
from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass


SYNONYMS = {"统一": "标准化", "汇总": "标准化", "只读权限": "只读", "图形": "图表"}

STOP_PHRASES = {
    "一个", "这一", "其中", "可以", "能够", "有关", "关于", "请找", "请问",
    "哪个", "什么", "如何", "表示", "说明", "展示", "图中", "里面", "需要",
    "用于", "以及", "然后", "看到", "想找", "的部件", "这个部件",
}
TOKEN_RE = re.compile(r"[a-z0-9]+(?:[._/-][a-z0-9]+)*|[\u3400-\u9fff]+", re.I)
NUMBER_RE = re.compile(r"^\d+(?:[.,]\d+)?%?$")


def normalise(value: str) -> str:
    """Make user input and visible index text comparable without transliteration."""
    value = unicodedata.normalize("NFKC", value).casefold()
    return re.sub(r"\s+", " ", value).strip()


def _add_word_tokens(raw: str, output: list[str]) -> None:
    compact = raw.replace(",", "")
    output.append(compact)
    if compact != raw:
        output.append(raw)
    if NUMBER_RE.fullmatch(raw):
        return
    for part in re.split(r"[._/-]", raw):
        if part and part != raw:
            output.append(part)


def _add_cjk_tokens(raw: str, output: list[str]) -> None:
    if len(raw) <= 4:
        output.append(raw)
    output.extend(raw[index:index + 2] for index in range(len(raw) - 1))


def tokens(value: str, *, remove_stop: bool = False) -> list[str]:
    """Return stable phrase-friendly tokens, preserving numbers and English IDs."""
    output: list[str] = []
    for match in TOKEN_RE.finditer(normalise(value)):
        raw = match.group(0)
        if raw[0].isascii():
            _add_word_tokens(raw, output)
        else:
            _add_cjk_tokens(raw, output)
    if not remove_stop:
        return output
    expanded = [SYNONYMS.get(token, token) for token in output]
    return [token for token in expanded if token not in STOP_PHRASES]


def compact(value: str) -> str:
    """Remove punctuation and spaces for an exact visible phrase comparison."""
    return re.sub(r"[^a-z0-9\u3400-\u9fff%]+", "", normalise(value))


@dataclass(frozen=True)
class SearchDocument:
    key: str
    title: str
    group: str
    text: str

    @property
    def tokens(self) -> tuple[str, ...]:
        return tuple(tokens(self.text))

    @property
    def title_tokens(self) -> set[str]:
        return set(tokens(self.title, remove_stop=True))


def document_frequencies(documents: list[SearchDocument]) -> Counter[str]:
    return Counter(token for document in documents for token in set(document.tokens))


def _idf(df: int, count: int) -> float:
    return math.log((count + 1) / (df + 1)) + 1


def _ordered_span(query: list[str], document: tuple[str, ...]) -> int | None:
    positions = [index for index, token in enumerate(document) if token in query]
    if not positions:
        return None
    best = len(document) + 1
    for start in positions:
        end = start
        found = {document[start]}
        for index in range(start + 1, min(len(document), start + max(10, len(query) * 4))):
            if document[index] in query:
                found.add(document[index])
                end = index
                if len(found) == len(set(query)):
                    best = min(best, end - start + 1)
                    break
    return None if best == len(document) + 1 else best


def score(query: str, document: SearchDocument, frequencies: Counter[str], count: int) -> float | None:
    query_normal = normalise(query)
    query_tokens = list(dict.fromkeys(tokens(query, remove_stop=True)))
    if not query_tokens:
        return None
    document_tokens = set(document.tokens)
    matched = [token for token in query_tokens if token in document_tokens]
    if not matched:
        return None
    total_weight = sum(_idf(frequencies[token], count) for token in query_tokens)
    matched_weight = sum(_idf(frequencies[token], count) for token in matched)
    coverage = matched_weight / total_weight
    document_normal = compact(document.text)
    query_compact = compact(query_normal)
    phrase = bool(query_compact) and query_compact in document_normal
    title_phrase = bool(query_compact) and query_compact in compact(document.title)
    rare = any(frequencies[token] <= max(6, count // 8) for token in matched)
    span = _ordered_span(query_tokens, document.tokens)
    close = span is not None and span <= max(5, len(query_tokens) * 2)
    group_match = any(token in set(tokens(document.group, remove_stop=True)) for token in query_tokens)
    if not phrase and not title_phrase and not rare:
        return None
    if coverage < 0.24 and not title_phrase and not phrase:
        return None
    value = matched_weight
    value += 2.6 if title_phrase else 0
    value += 1.5 if phrase else 0
    value += 0.55 if close else 0
    value += 0.35 if group_match else 0
    value += coverage
    if span is not None:
        value += 0.2 / max(1, span)
    return value


def rank(query: str, documents: list[SearchDocument]) -> list[tuple[SearchDocument, float]]:
    frequencies = document_frequencies(documents)
    scored = [
        (document, value)
        for document in documents
        if (value := score(query, document, frequencies, len(documents))) is not None
    ]
    return sorted(scored, key=lambda item: (-item[1], item[0].key))
