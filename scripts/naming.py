"""Read the brand's ad naming convention into the dashboard's creative fields.

Driven by config.json -> "naming" (no code changes needed for a plain delimited convention):

  "naming": {
    "source": "ad",                 # which name to read: "ad", "adset" or "campaign"
    "separator": "_",               # what splits the slots: "_", " - ", "|", ...
    "slots": ["creative_no", "product", "angle", "concept", "icp", "format", "strategist", "editor"],
    "min_slots": 5,                 # a name with fewer parts counts as "untagged"
    "key_slot": "creative_no",      # slot that identifies one creative across copies (optional)
    "aliases": {"strategist": {"jd": "John Doe"}}   # spelling fixes per field (lower-case keys)
  }

Slot names the dashboard understands: creative_no, product, angle, sub_angle, concept, icp,
script, format, awareness_stage, funnel, strategist, editor, hook, batch, landing_page.
Use "-" for a slot to ignore (e.g. a date). If the convention is more complex than one
delimiter, write a custom function in parse() below (see the docstring there).
"""
import re

COPY = re.compile(r"\s*[-–]\s*Copy(\s*\d+)?\s*", re.I)
FIELDS = {"creative_no", "product", "angle", "sub_angle", "concept", "icp", "script", "format",
          "awareness_stage", "funnel", "strategist", "editor", "hook", "batch", "landing_page"}
PEOPLE = {"strategist", "editor"}
NONE = {"", "NONE", "NA", "N/A", "X", "-", "NULL"}

CFG = {}


def configure(cfg):
    CFG.clear()
    CFG.update(cfg.get("naming") or {})


def clean(name):
    return re.sub(r"\s+", " ", COPY.sub(" ", name or "")).strip(" -")


def _value(field, v):
    v = (v or "").strip()
    if v.upper() in NONE:
        return None
    alias = ((CFG.get("aliases") or {}).get(field) or {}).get(v.lower())
    if alias:
        return alias
    if field in PEOPLE and (v.islower() or v.isupper()):
        return v[:1].upper() + v[1:].lower()
    if field == "funnel":
        return v.upper()
    return v


import json as _json
from pathlib import Path as _Path
_TAGS = None
_NUM = [re.compile(r"#\s*(\d{2,5})"), re.compile(r"FG_+(\d{2,5})(?!\d)")]
_FUNNEL = re.compile(r"(?<![A-Z])(TOF|MOF|BOF)(?![A-Z])", re.I)


def _tags():
    """data/tags_v2.json: {"<creative no>": {"concept":..,"angle":..,"icp":..,"format":..}} from our transcript
    tagging on the v2 concept map. Calminity's own ad names mix two conventions, so the name is only
    trusted for the creative number and the funnel stage."""
    global _TAGS
    if _TAGS is None:
        f = _Path(__file__).resolve().parent.parent / "data" / "tags_v2.json"
        _TAGS = _json.loads(f.read_text()) if f.exists() else {}
    return _TAGS


# Fallback for creatives we haven't transcript-tagged yet (small spend): the concept (and only an obvious
# angle) from Calminity's own topic keyword in the ad name. Never used when data/tags_v2.json has the creative.
_KW = [
    (r"PARASIT", "Gut Health", "Parasites (728 Hz)"), (r"\bGUT\b", "Gut Health", None),
    (r"\bBLOOD\b|LYMPHEDEMA", "Circulation", None), (r"NEUROPATHY", "Neuropathy", None),
    (r"\bKNEE", "Body Pain", "Knee"), (r"SCIATICA", "Body Pain", "Sciatica"), (r"FIBRO", "Body Pain", "Fibromyalgia"),
    (r"\bJOINT|\bPAIN\b|TISSUE", "Body Pain", None), (r"\bSLEEP", "Sleep", None), (r"\bCORTISOL|\bSTRESS", "Mental Health", None),
    (r"\bED\b", "Erectile Dysfunction", None), (r"TINNITUS", "Tinnitus", None), (r"JOWLS", "Skin", "Jowls"),
    (r"VISCERAL", "Weight Loss", "Visceral fat"), (r"\bRIFE|\bROYAL|CONSPIRACY", "General Health", "Rife conspiracy"),
    (r"TARIFF|TARRIF|PRICE|\bSALE|OFFER|APOLOG|APPOLOG|BLACKFRIDAY|BLACK FRIDAY|\bBF\b|GIFT|SCARCITY|DISCOUNT|XMAS|CHRISTMAS|RESTOCK", "General Health", "Offer"),
    (r"USVSTHEM|\bFAKE\b|\bSCAM\b|COPIES|AMAZON", "General Health", "Amazon copies"),
    (r"FREQUENC|SKEPTIC|ALTERNATIVE|HISTORY", "General Health", None),
]
_NO_CONCEPT = re.compile(r"\bHAIR|\bKIDNEY|\bLIVER", re.I)


def _from_name(name):
    n = re.sub(r"[^A-Z0-9 ]", " ", (name or "").upper())
    if _NO_CONCEPT.search(n):
        return {}
    for rx, concept, angle in _KW:
        if re.search(rx, n):
            return {"concept": concept, **({"angle": angle} if angle else {})}
    return {}


def parse(name, adset="", campaign=""):
    """Calminity: creative number (#1178, FG__683) + funnel (TOF/MOF/BOF) from the ad name; concept, angle,
    ICP and format from data/tags_v2.json keyed by creative number. Ads not in the tag file show as (untagged)."""
    n = clean(name)
    out = {"display": n}
    num = None
    for rx in _NUM:
        m = rx.search(name or "")
        if m:
            num = str(int(m.group(1)))
            break
    if num:
        out["creative_no"] = "#" + num
        out["creative_key"] = "N" + num
    f = _FUNNEL.search(name or "") or _FUNNEL.search(adset or "")
    if f:
        out["funnel"] = f.group(1).upper()
    tag = _tags().get(num or "")
    if tag:
        out.update({k: v for k, v in tag.items() if k in FIELDS and v})
        out["structured"] = True
    else:
        guess = _from_name(name)
        if guess:
            out.update(guess)
            out["script"] = "Concept from ad name (not reviewed)"
    return out
