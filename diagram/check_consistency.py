# -*- coding: utf-8 -*-
"""Automated Cross-Model Consistency Checker for CAKAP G1 v2."""
ACTORS_UC = {"Kader Posyandu", "Bidan Desa / Petugas Gizi", "Ibu Balita", "Layanan WhatsApp (simulasi)"}
ENTITIES_DFD = {"Kader Posyandu", "Bidan Desa / Petugas Gizi", "Ibu Balita", "Layanan WhatsApp (simulasi)"}
assert ACTORS_UC == ENTITIES_DFD, "Mismatch UC actors vs DFD external entities!"

ERD_ENTITIES = {f"E-{i:02d}" for i in range(1, 12)}
DATASTORE_MAP = {
    "D1": {"E-03", "E-04", "E-05"},
    "D2": {"E-01", "E-02"},
    "D3": {"E-06", "E-07"},
    "D4": {"E-08", "E-09"},
    "D5": {"E-10"},
    "D6": {"E-11"},
}
mapped = set().union(*DATASTORE_MAP.values())
assert mapped == ERD_ENTITIES, f"Unmapped ERD entities: {ERD_ENTITIES ^ mapped}"

# Level 1 P-3 boundary flows (6 flows) -> Level 2 P-3 boundary flows (8 flows, 2 split reads)
L1_P3_IN = {9: ("P-2", "P-3"), 12: ("D3", "P-3"), 13: ("D5", "P-3")}
L1_P3_OUT = {14: ("P-3", "D3"), 15: ("P-3", "Kader"), 16: ("P-3", "P-4")}
L2_BOUNDARY_PARENT = {1: 9, 4: 13, 5: 13, 6: 12, 7: 12, 10: 14, 11: 15, 12: 16}
assert set(L2_BOUNDARY_PARENT.values()) == set(L1_P3_IN) | set(L1_P3_OUT), "DFD L1<->L2 P-3 unbalanced!"

# MoSCoW check (Must <= 60%)
REQS = {
    "REQ-F01":"Must","REQ-F02":"Must","REQ-F03":"Must","REQ-F04":"Must","REQ-F05":"Must",
    "REQ-F06":"Should","REQ-F07":"Must","REQ-F08":"Should","REQ-F09":"Should","REQ-F10":"Could",
    "REQ-F11":"Should","REQ-F12":"Could","REQ-F13":"Must","REQ-F14":"Must","REQ-F15":"Must",
    "REQ-N01":"Must","REQ-N02":"Must","REQ-N03":"Must","REQ-N04":"Must","REQ-N05":"Should",
    "REQ-N06":"Must","REQ-N07":"Should","REQ-N08":"Could","REQ-N09":"Should",
    "REQ-D01":"Must","REQ-D02":"Must","REQ-D03":"Should","REQ-D04":"Must","REQ-D05":"Must",
    "REQ-D06":"Should","REQ-D07":"Should",
}
must_cnt = sum(1 for v in REQS.values() if v == "Must")
pct = must_cnt / len(REQS) * 100
assert pct <= 60.0, f"Must {pct:.1f}% exceeds 60%!"
print(f"ALL CHECKS PASSED: {len(REQS)} REQs ({must_cnt} Must = {pct:.1f}%), 4 actors/entities, 11 ERD entities -> 6 stores, DFD L1<->L2 P-3 balanced (6->8).")
