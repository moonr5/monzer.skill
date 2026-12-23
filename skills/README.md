# The 1,000 skills

Every skill listed in *Top 1000 Agent Skills* (23 December 2026), each as its own folder with its `SKILL.md` and files: `AREA/ID-name/`. IDs follow the order of the document and match `monzer-skill/library`.

- **875 skills are here.** Six of them lack some files (photos, demos, fonts, media).
- **125 skills are not here**, because their authors have not given permission to republish them and this repository is public.

To get all 1,000 complete on your own computer (about 170 MB, needs git and Python 3.8 or newer):

```bash
python3 skills/clone_skills.py
```

It fetches what is missing from the authors' repositories, at the exact commits in [`sources.tsv`](sources.tsv). Git ignores those files, so they are not republished by accident.

To install one skill in Claude Code, copy its folder into `~/.claude/skills/`. Install only those you need: every installed skill's description takes up space in Claude's context.

These are other people's skills and have not been security-reviewed. Read a `SKILL.md` and its scripts before installing it. Licences and credits: [`LICENSES.md`](../monzer-skill/library/LICENSES.md).
