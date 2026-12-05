#!/usr/bin/env python3
"""
Bundles VINYL – Music Experience into a single standalone VINYL.html file
that can be opened directly via file:// in Safari, Chrome, Edge, or iPhone/iPad
without requiring a web server or module loader.
"""
import base64
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(rel_path: str) -> str:
    with open(os.path.join(ROOT, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def svg_to_data_uri(rel_path: str) -> str:
    with open(os.path.join(ROOT, rel_path), "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def strip_esm_syntax(js_code: str) -> str:
    # Remove import statements (multiline and single line)
    js_code = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"].*?['\"];?\s*$", "", js_code, flags=re.MULTILINE)
    # Replace 'export class/function/const/async function' with 'class/function/const/async function'
    js_code = re.sub(r"\bexport\s+(class|function|const|let|var|async\s+function)\b", r"\1", js_code)
    return js_code


def build():
    html = read_text("index.html")
    css_combined = "\n\n".join([
        read_text("css/main.css"),
        read_text("css/turntable.css"),
        read_text("css/components.css"),
    ])

    js_order = [
        "js/store.js",
        "js/color-engine.js",
        "js/turntable-engine.js",
        "js/audio-providers.js",
        "js/youtube-service.js",
        "js/app.js",
    ]
    js_parts = [strip_esm_syntax(read_text(p)) for p in js_order]
    js_combined = "(function() {\n'use strict';\n\n" + "\n\n".join(js_parts) + "\n\n})();"

    # Inline SVG covers as data URIs so VINYL.html works even if moved standalone!
    cover_map = {
        "assets/covers/jazz-velvet.svg": svg_to_data_uri("assets/covers/jazz-velvet.svg"),
        "assets/covers/hanoi-sunset.svg": svg_to_data_uri("assets/covers/hanoi-sunset.svg"),
        "assets/covers/rain-vinyl.svg": svg_to_data_uri("assets/covers/rain-vinyl.svg"),
    }
    for orig, data_uri in cover_map.items():
        js_combined = js_combined.replace(orig, data_uri)
        html = html.replace(orig, data_uri)

    # Replace CSS link tags with inline <style>
    html = re.sub(
        r'\s*<link rel="stylesheet" href="css/[^"]+"\s*/>',
        "",
        html
    )
    html = html.replace("</head>", f"  <style>\n{css_combined}\n  </style>\n</head>")

    # Replace module script tag with inline classic <script>
    html = re.sub(
        r'<script type="module" src="js/app\.js"></script>',
        lambda _: f"<script>\n{js_combined}\n</script>",
        html
    )

    out_html_path = os.path.join(ROOT, "VINYL.html")
    with open(out_html_path, "w", encoding="utf-8") as f:
        f.write(html)

    # Also write temp JS check file to verify zero syntax/duplicate identifier collisions
    check_js_path = os.path.join(ROOT, "scripts", "_bundle_check.js")
    with open(check_js_path, "w", encoding="utf-8") as f:
        f.write(js_combined)

    print(f"Built standalone {out_html_path} ({os.path.getsize(out_html_path) // 1024} KB)")


if __name__ == "__main__":
    build()
