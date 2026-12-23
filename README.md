# monzer.skill

One skill that makes Claude build and review software with every detail decided: icon sizes, layout names, spacing, states, forms, tables, business logic, security, Arabic and RTL, and checking its own work.

## Install

**Claude app (web or desktop):** download [`monzer.skill`](monzer.skill) and upload it where you manage your skills.

**Claude Code, all your projects:**

```bash
git clone https://github.com/moonr5/monzer.skill && mkdir -p ~/.claude/skills && cp -r monzer.skill/monzer-skill ~/.claude/skills/
```

Its internal name is `monzer-skill`, because skill names cannot contain a dot. It normally starts by itself for app and design work. In Claude Code you can also type `/monzer-skill`.

## Inside

| Path | What it is |
|---|---|
| `monzer-skill/SKILL.md` | How Claude works: what to read, build order, what to add unasked, when to ask |
| `monzer-skill/references/01–15` | 571 numbered rules in 15 modules |
| `monzer-skill/references/source-catalogue.tsv` | Index of the 1,000 collected skills, mapped to modules |
| `monzer-skill/scripts/audit_ui.py` | Finds common detail mistakes in front-end code |
| `monzer-skill/scripts/ledger.py` | Checklist that fails until every rule is answered |
| `examples/` | The same screen before and after |

After editing the skill, rebuild `monzer.skill`: it is a zip of the `monzer-skill` folder.
