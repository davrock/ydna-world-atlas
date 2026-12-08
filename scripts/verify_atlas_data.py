#!/usr/bin/env python3
"""Automated integrity & EU GDPR zero-PII verification gate for public/data/ydna-world-atlas.json."""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATLAS_PATH = os.path.join(ROOT, "public", "data", "ydna-world-atlas.json")


def main():
    with open(ATLAS_PATH, "r", encoding="utf-8") as f:
        raw = f.read()
    d = json.loads(raw)
    meta = d["meta"]

    mc = {c["clade"]: c for c in d["major_clades"]}
    root_n = mc["A-PR2921"]["global_testers"]
    assert root_n >= 700_000, f"Unexpectedly low A-PR2921 testers: {root_n}"
    assert meta["discover_tree_version"].startswith("2026."), f"Bad version: {meta['discover_tree_version']}"
    for req in ("A-PR2921", "R-M343", "R-M420", "I-M253", "I-P215", "J-M172", "J-M267", "E-M96", "G-M201", "N-M231", "O-M175", "Q-M242"):
        assert req in mc and mc[req]["global_testers"] > 5000, f"Missing/low haplogroup {req}"

    all_anc = d["ancient"]["geocoded"] + d["ancient"]["pending_coords"]
    codes = [a["code"] for a in all_anc]
    assert len(codes) == len(set(codes)), "Duplicate ancient sample codes!"
    assert "denisova8" not in [c.lower() for c in codes], "Outgroup denisova8 leaked!"
    assert len(d["ancient"]["geocoded"]) >= 500, f"Too few geocoded burials: {len(d['ancient']['geocoded'])}"

    # EU GDPR Zero-PII gate
    assert '"surname"' not in raw, "GDPR VIOLATION: surname key!"
    assert '"kit"' not in raw, "GDPR VIOLATION: kit key!"
    emails = re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", raw)
    assert not emails, f"PRIVACY VIOLATION: emails found: {emails[:5]}"
    for forbidden in ["genealogy.db", "gmail.com"]:
        assert forbidden.lower() not in raw.lower(), f"PRIVACY VIOLATION: forbidden token '{forbidden}'"

    assert len(d["phylogeny"]["nodes"]) == meta["discover_clades_loaded"]
    assert len(d["heatmap"]["cells"]) == len(d["heatmap"]["countries"]) * len(d["heatmap"]["clades"])

    # Geographic sanity checks
    hm = {(c["country"], c["clade"]): c["prevalence_pct"] for c in d["heatmap"]["cells"]}
    assert (hm[("Ireland", "R-M343")] or 0) > 65, "Expected Ireland R1b > 65%"
    assert (hm[("Poland", "R-M420")] or 0) > 30, "Expected Poland R1a > 30%"
    assert (hm[("Finland", "N-M231")] or 0) > 45, "Expected Finland N > 45%"
    assert (hm[("Sweden", "I-M253")] or 0) > 30, "Expected Sweden I1 > 30%"
    assert (hm[("Saudi Arabia", "J-M267")] or 0) > 45, "Expected Saudi Arabia J1 > 45%"
    assert (hm[("China", "O-M175")] or 0) > 55, "Expected China O > 55%"

    print(
        f"PASS: All World Y-DNA integrity & EU GDPR zero-PII checks passed!\n"
        f"  Discover v{meta['discover_tree_version']}: {root_n:,} global men across {meta['discover_clades_loaded']} clades ({meta['discover_clades_expanded']} expanded)\n"
        f"  Ancient DNA: {meta['ancient_geocoded']:,} geocoded + {meta['ancient_pending_coords']:,} pending-coords\n"
        f"  Heatmap: {len(d['heatmap']['countries'])} countries x {len(d['heatmap']['clades'])} haplogroups"
    )


if __name__ == "__main__":
    main()
