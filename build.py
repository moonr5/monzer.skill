#!/usr/bin/env python3
"""Rebuilds monzer.skill, the installable package, from the monzer-skill folder."""
import os, zipfile

os.chdir(os.path.dirname(os.path.abspath(__file__)))
with zipfile.ZipFile("monzer.skill", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for folder, dirs, files in os.walk("monzer-skill"):
        dirs[:] = sorted(d for d in dirs if d != "__pycache__")
        for f in sorted(files):
            z.write(os.path.join(folder, f))
print(f"monzer.skill: {os.path.getsize('monzer.skill') / 1e6:.1f} MB")
