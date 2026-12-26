"""Conservative checks for one's own plain SVGs. Python 3 standard library."""
import argparse
import json
import math
import re
from collections import Counter
from xml.etree import ElementTree as ET


def inspect(path, widths):
    root = ET.parse(path).getroot()
    box = [float(s) for s in re.split(r"[\s,]+", root.get('viewBox', '').strip()) if s]
    if root.tag.split('}')[-1] != 'svg' or len(box) != 4 or not all(map(math.isfinite, box)) or min(box[2:]) <= 0:
        raise ValueError('Expected an SVG with a valid viewBox')
    ids = Counter(e.get('id') for e in root.iter() if e.get('id'))
    counts = Counter()
    sizes, code, refs = [], [], set()
    unknown, markers = [], 0
    css = any(e.tag.endswith('}style') or e.tag == 'style' for e in root.iter())

    def walk(el, size='', uncertain=False):
        nonlocal markers
        kind = el.tag.split('}')[-1]
        counts[kind] += 1
        for name, attr in el.attrib.items():
            refs.update(re.findall(r'url\(\s*#([^)\s]+)\s*\)', attr))
            if name.split('}')[-1] == 'href' and attr.startswith('#'):
                refs.add(attr[1:])
            if name.startswith('marker-') and 'url(' in attr:
                markers += 1
        transform = re.sub(r'translate\([^)]*\)|rotate\([^)]*\)', '', el.get('transform','')).strip()
        uncertain = uncertain or bool(transform) or 'font' in el.get('style','') or kind in ('symbol','defs') or (el is not root and kind=='svg')
        size = el.get('font-size',size)
        if kind in ('text','tspan'):
            label = ''.join(el.itertext()).strip()
            key = el.get('id') or label[:40]
            if kind == 'text' and re.search(r'[_{}]|\\[a-zA-Z]+|\$\$', label):
                code.append(key)
            m = re.fullmatch(r'(\d*\.?\d+)(?:px)?',size)
            if uncertain or css or not m:
                unknown.append(key)
            else:
                sizes.append(float(m.group(1)))
        for child in el:
            walk(child,size,uncertain)
    walk(root)
    return dict(file=str(path), groups=counts['g'], text_nodes=counts['text'],
                marker_attributes=markers, raster_or_linked_images=counts['image'],
                duplicate_ids=sorted(k for k,n in ids.items() if n>1),
                missing_local_refs=sorted(refs-set(ids)), review_math=code,
                unmeasured_text=unknown,
                min_known_pt_at_mm={str(w):round(min(sizes)*w*72/(25.4*box[2]),2)
                                    if sizes else None for w in widths},
                scope="Nominal full-width scaling only. Check the render, source and arrow endpoints separately.")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('svg', nargs='+')
    parser.add_argument('--mm', type=float, nargs='+',default=[170,85])
    args=parser.parse_args()
    if any(w <= 0 or not math.isfinite(w) for w in args.mm):
        parser.error('widths must be finite positive numbers')
    print(json.dumps([inspect(path,args.mm) for path in args.svg],ensure_ascii=False,indent=2))
