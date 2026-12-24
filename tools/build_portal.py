#!/usr/bin/env python3
"""يجمع أقسام البوابة: ينسخ ppm-system → portal/ppm و site → portal/forms (مصدر واحد للحقيقة).
شغّله بعد أي تعديل على ppm-system/ أو site/ :  python3 tools/build_portal.py"""
import re, shutil, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
portal = root / "portal"

def fresh_copy(src, dst, ignore=()):
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns(*ignore))

# ١) الصيانة الوقائية — بنفس الملفات، مع ربط الاتصال بإعداد البوابة المشترك
fresh_copy(root / "ppm-system", portal / "ppm", ignore=("tests", "sql", "seed", "supabase", "README.md"))
idx = portal / "ppm" / "index.html"
html = idx.read_text(encoding="utf-8")
html, n1 = re.subn(r'const SUPABASE_URL = "[^"]*";', 'const SUPABASE_URL = window.PORTAL_CONFIG.url;', html)
html, n2 = re.subn(r'const SUPABASE_ANON_KEY = "[^"]*";', 'const SUPABASE_ANON_KEY = window.PORTAL_CONFIG.key;', html)
if (n1, n2) != (1, 1):
    sys.exit("تعذّر العثور على ثابتي الاتصال في ppm-system/index.html")
html, n3 = re.subn(r'<script src="https://cdn\.jsdelivr\.net/npm/@supabase/supabase-js[^"]*"></script>',
                   '<script src="../config.js"></script>\n<script src="../lib/supabase.js"></script>\n<script src="../lib/number-flow.min.js"></script><script src="../lib/nums.js"></script><script src="../lib/tbl.js"></script>', html, count=1)
if n3 != 1:
    sys.exit("لم أجد وسم supabase-js في ppm-system/index.html")
idx.write_text(html, encoding="utf-8")

# الثيم: داخل البوابة يتبع الصيانة الوقائية زر الوضع (نهاري/ليلي) في البوابة
pj = portal / "ppm" / "professional.js"
js = pj.read_text(encoding="utf-8")
old = "const dark=personal.theme==='dark'||(personal.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);"
new = "const pt=window.PORTAL_CONFIG&&localStorage.getItem('portal-theme');const dark=pt?pt==='dark':(personal.theme==='dark'||(personal.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches));"
if old not in js:
    sys.exit("لم أجد سطر الثيم في professional.js")
js = js.replace(old, new) + "\naddEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme){try{localStorage.setItem('portal-theme',e.data.portalTheme)}catch(x){}applyPersonal()}});\n"
pj.write_text(js, encoding="utf-8")

# ٢) النماذج
fresh_copy(root / "site", portal / "forms", ignore=("README.md",))
print("تم: portal/ppm و portal/forms جاهزان")
