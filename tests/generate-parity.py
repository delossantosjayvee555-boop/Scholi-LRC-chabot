"""Regenerates tests/fixtures/parity.json from the real libraries.
   pip install rapidfuzz datasketch && python3 tests/fixtures/generate-parity.py"""
import json, itertools
from rapidfuzz import fuzz, utils
from datasketch.lsh import MinHashLSH
import datasketch
pairs = [
 ("Reading comprehension develops when learners practice retrieval.", "Reading comprehension grows when learners practise retrieval."),
 ("The quick brown fox jumps over the lazy dog", "the lazy dog was jumped over by a quick brown fox"),
 ("photosynthesis converts light energy into chemical energy", "Photosynthesis is how plants convert light into chemical energy"),
 ("New York Mets vs Atlanta Braves", "Atlanta Braves vs New York Mets"),
 ("fuzzy was a bear", "fuzzy fuzzy fuzzy bear"),
 ("", ""), ("abc", ""), ("a", "a"),
 ("Typhoon preparedness depends on early warning systems", "Reading comprehension develops when learners practice retrieval"),
 ("Ang mga mag-aaral ay nagbabasa sa silid-aklatan", "Ang mag aaral ay nagbabasa sa silid aklatan araw-araw"),
 ("Learning Resource Center", "St. Scholastica's Academy of Marikina - Grade School Learning Resource Center"),
 ("data driven decision making in schools", "decision making driven by data in schools and colleges"),
 ("café résumé naïve", "cafe resume naive"),
 ("Climate change affects coastal communities in the Philippines.", "Coastal communities in the Philippines are affected by climate change."),
 ("short", "a much longer string that contains short somewhere inside it"),
 ("the the the the", "the the"),
 ("Smith, J. (2020). Reading in schools. Journal of Education, 12(3), 4-9.", "Smith J 2020 Reading in schools Journal of Education 12 3 4 9"),
]
out = {"rapidfuzz_version": __import__("rapidfuzz").__version__, "datasketch_version": datasketch.__version__, "pairs": []}
for a, b in pairs:
    pa, pb = utils.default_process(a), utils.default_process(b)
    out["pairs"].append({"a": a, "b": b,
      "ratio": fuzz.ratio(a, b), "ratio_processed": fuzz.ratio(a, b, processor=utils.default_process),
      "partial_ratio": fuzz.partial_ratio(a, b), "partial_ratio_processed": fuzz.partial_ratio(a, b, processor=utils.default_process),
      "token_sort_ratio": fuzz.token_sort_ratio(a, b), "token_set_ratio": fuzz.token_set_ratio(a, b),
      "token_sort_ratio_processed": fuzz.token_sort_ratio(a, b, processor=utils.default_process), "token_set_ratio_processed": fuzz.token_set_ratio(a, b, processor=utils.default_process)})
params = []
for t, n in itertools.product([0.2, 0.3, 0.5, 0.7, 0.9], [32, 64, 128]):
    lsh = MinHashLSH(threshold=t, num_perm=n)
    params.append({"threshold": t, "numPerm": n, "b": lsh.b, "r": lsh.r})
out["lsh_params"] = params
json.dump(out, open("tests/fixtures/parity.json", "w"), indent=1, ensure_ascii=False)
print("ok", len(out["pairs"]), len(params))
