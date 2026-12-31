# The 1,000 skills

Every skill listed in *Top 1000 Agent Skills* (23 December 2026), each as its own folder with its `SKILL.md` and files: `AREA/ID-name/`. IDs follow the order of the document and match `monzer-skill/library`.

## Browse

### Design and interface

| Area | Building software | Other subjects | Linked only ↗ |
|---|---:|---:|---:|
| [01 Design system foundations](01-design-system-foundations/README.md) | 44 | 6 | 9 |
| [02 UI micro-details](02-ui-micro-details/README.md) | 29 | 21 | 6 |
| [04 Layout and information architecture](04-layout-and-information-architecture/README.md) | 39 | 11 | 2 |
| [05 Interaction design](05-interaction-design/README.md) | 30 | 20 | 5 |
| [06 Motion and animation](06-motion-and-animation/README.md) | 37 | 13 | 10 |
| [07 Typography and readability](07-typography-and-readability/README.md) | 22 | 28 | 15 |
| [08 Responsive and adaptive interfaces](08-responsive-and-adaptive-interfaces/README.md) | 43 | 7 | 3 |
| [09 Accessibility and inclusive design](09-accessibility-and-inclusive-design/README.md) | 47 | 3 | 5 |
| [10 Forms and input experiences](10-forms-and-input-experiences/README.md) | 48 | 2 | 12 |
| [11 Data tables and dashboards](11-data-tables-and-dashboards/README.md) | 39 | 11 | 11 |

### Users, content and product

| Area | Building software | Other subjects | Linked only ↗ |
|---|---:|---:|---:|
| [03 UX psychology and behavior](03-ux-psychology-and-behavior/README.md) | 33 | 17 | 3 |
| [19 Content and product communication](19-content-and-product-communication/README.md) | 45 | 5 | 8 |
| [20 Product maturity and operational excellence](20-product-maturity-and-operational-excellence/README.md) | 45 | 5 | 3 |

### Engineering

| Area | Building software | Other subjects | Linked only ↗ |
|---|---:|---:|---:|
| [12 Complex application architecture](12-complex-application-architecture/README.md) | 43 | 7 | 1 |
| [13 Frontend engineering excellence](13-frontend-engineering-excellence/README.md) | 49 | 1 | 2 |
| [14 Backend engineering excellence](14-backend-engineering-excellence/README.md) | 39 | 11 | 7 |
| [15 AI-native product experiences](15-ai-native-product-experiences/README.md) | 48 | 2 | 5 |

### Security, speed and quality

| Area | Building software | Other subjects | Linked only ↗ |
|---|---:|---:|---:|
| [16 Security and privacy](16-security-and-privacy/README.md) | 42 | 8 | 5 |
| [17 Performance and reliability](17-performance-and-reliability/README.md) | 39 | 11 | 4 |
| [18 QA and testing methodology](18-qa-and-testing-methodology/README.md) | 49 | 1 | 9 |

Or search all of them by topic:

```bash
python3 monzer-skill/scripts/library.py search react forms
```

## What is stored here

- **875 skills are here.** Six of them lack some files (photos, demos, fonts, media).
- **125 skills are linked, not copied** (marked ↗), because their authors have not given permission to republish them and this repository is public.

To get all 1,000 complete on your own computer (about 170 MB, needs git and Python 3.8 or newer):

```bash
python3 skills/clone_skills.py
```

It fetches what is missing from the authors' repositories, at the exact commits in [`sources.tsv`](sources.tsv). Git ignores those files, so they are not republished by accident.

## Install one

To install one skill in Claude Code, copy its folder into `~/.claude/skills/`. Install only those you need: every installed skill's description takes up space in Claude's context.

These are other people's skills and have not been security-reviewed. Read a `SKILL.md` and its scripts before installing it. Licences and credits: [`LICENSES.md`](../monzer-skill/library/LICENSES.md).
