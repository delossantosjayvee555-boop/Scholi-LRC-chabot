"""Stateless comparison worker. Only the gateway should know its bearer token."""
import hmac
import json
import os
from pathlib import Path
import re
import subprocess
import unicodedata

from datasketch import MinHash, MinHashLSH
from rapidfuzz import fuzz

BYTE_LIMIT = 260_000
R_SCRIPT = Path(__file__).with_name("compare.R")


def words(text):
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", text).casefold())


def shingles(tokens, n):
    return {" ".join(tokens[i:i+n]) for i in range(len(tokens)-n+1)}


def passages(text):
    for line in re.split(r"[.!?。！？\n]+", text):
        tokens = words(line)
        for offset in range(0, len(tokens), 48):
            group = tokens[offset:offset+60]
            if len(group) >= 5:
                yield " ".join(group)


def signature(passage):
    sketch = MinHash(num_perm=64)
    sketch.update_batch([s.encode() for s in sorted(shingles(passage.split(), 2))])
    return sketch


def compare(payload):
    draft, sources = payload.get("draft"), payload.get("sources")
    if not isinstance(sources, list) or not 1 <= len(sources) <= 15:
        raise ValueError("Provide between one and fifteen references.")
    texts = [draft, *sources]
    if any(not isinstance(t, str) or len(t) > 15000 or len(words(t)) < 5 for t in texts):
        raise ValueError("Each text needs at least five words and at most 15,000 characters.")
    if sum(map(len, texts)) > 60000:
        raise ValueError("Use at most 60,000 characters in total.")

    index = MinHashLSH(threshold=0.35, num_perm=64)
    records = []
    for source_id, source in enumerate(sources):
        for passage in dict.fromkeys(passages(source)):
            index.insert(len(records), signature(passage))
            records.append((source_id, passage))

    # Retrieve candidates across the supplied references. Small sets also get
    # exhaustive scoring so short, lightly edited passages are easier to find.
    matches = [[] for _ in sources]
    for excerpt in dict.fromkeys(passages(draft)):
        hits = index.query(signature(excerpt))
        for key in (range(len(records)) if len(records) <= 32 else sorted(hits)):
            source_id, passage = records[key]
            score = fuzz.ratio(excerpt, passage)
            if score >= 80:
                best = matches[source_id]
                best.append((round(score, 1), excerpt, passage))
                best.sort(reverse=True)
                del best[3:]

    token_sets = [sorted(shingles(words(text), 5)) for text in texts]
    result = subprocess.run(["Rscript", "--vanilla", str(R_SCRIPT)],
                            input=json.dumps(token_sets), capture_output=True,
                            text=True, timeout=15, check=True)
    overlaps = json.loads(result.stdout)
    return {"ok": True, "search": "exhaustive" if len(records) <= 32 else "indexed",
            "sources": [{"id": i, "jaccard": overlaps[i],
                         "matches": [{"score": score, "draft": a, "source": b}
                                     for score, a, b in matches[i]]}
                        for i in range(len(sources))]}


def application(env, start_response):
    def reply(status, body):
        start_response(status, [("Content-Type", "application/json"), ("Cache-Control", "no-store")])
        return [json.dumps(body).encode()]

    token = os.environ.get("SCHOLI_SIMILARITY_WORKER_TOKEN", "")
    if not token or not hmac.compare_digest(env.get("HTTP_AUTHORIZATION", "").encode(),
                                             ("Bearer " + token).encode()):
        return reply("403 Forbidden", {"error": "Access denied."})
    if env["PATH_INFO"] != "/compare" or env["REQUEST_METHOD"] != "POST":
        return reply("404 Not Found", {"error": "Unknown operation."})
    try:
        size = int(env.get("CONTENT_LENGTH") or 0)
        if not 0 < size <= BYTE_LIMIT:
            return reply("413 Payload Too Large", {"error": "Check the request size."})
        data = json.loads(env["wsgi.input"].read(size))
        if not isinstance(data, dict):
            raise ValueError("Invalid request.")
    except (ValueError, RecursionError):
        return reply("400 Bad Request", {"error": "Invalid request."})
    try:
        result = compare(data)
    except ValueError as exc:
        return reply("400 Bad Request", {"error": str(exc)})
    except (subprocess.SubprocessError, OSError):
        return reply("503 Service Unavailable", {"error": "Comparison engine unavailable."})
    return reply("200 OK", result)
