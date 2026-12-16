"""Build an isolated production directory without publishing or modifying the draft."""
from pathlib import Path
import json
import re
import shutil
import sys
from xml.etree import ElementTree

root = Path(__file__).resolve().parents[1]
draft = "https://starscream001.github.io/price/"
live = "https://podologmariya.ru/"
block = '<meta name="robots" content="noindex">\n'
if len(sys.argv) != 2:
    raise SystemExit("Usage: python3 _tools/release.py NEW_OUTPUT_DIRECTORY")
out = Path(sys.argv[1]).resolve()
if out == root or root in out.parents:
    raise SystemExit("Use a directory outside the draft repository")
out.mkdir(parents=True, exist_ok=False)

for file in ("index.html", "polylook.html", "main.html", "_tools/sitemap.xml"):
    source = (root / file).read_text(encoding="utf-8")
    page = source.replace(draft, live)
    if file.endswith(".html"):
        if block not in page:
            raise ValueError(f"Draft index protection missing in {file}")
        page = page.replace(block, "")
        if 'rel="canonical" href="' + live not in page:
            raise ValueError(f"Unexpected canonical in {file}")
        for raw in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
            graph = json.loads(raw)["@graph"]
            if file == "index.html":
                catalog = graph[0]["hasOfferCatalog"]["itemListElement"]
                html = re.findall(r'<summary>\s*<span>([^<]+)</span>\s*<strong>([0-9\s]+) ₽', page)
                prices = [(name, int("".join(price.split()))) for name,price in html]
                if not prices or prices != [(o["itemOffered"]["name"],o["price"]) for o in catalog]:
                    raise ValueError("Service names or prices differ between page and JSON-LD")
    else:
        ElementTree.fromstring(page)
    (out / Path(file).name).write_text(page,encoding="utf-8")

for asset in ("maria.jpg", "studio-motion.css", "studio-motion.js", "sculpture.js",
              "images/mark.svg", "images/touch.png", "images/visit-card.jpg", "images/care-card.jpg",
              "images/steps.webp", "images/sea.webp", "images/marble.webp", "images/silk.webp", "images/orbit/sculpture.bin"):
    (out / asset).parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(root / asset, out / asset)
(out / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {live}sitemap.xml\n")
(out / "CNAME").write_text("podologmariya.ru\n")
print(out)
