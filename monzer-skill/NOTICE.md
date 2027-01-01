# Sources and licence notices

The original parts of this skill are under the MIT licence in [LICENSE](LICENSE). That licence does not cover `library/` or `rules/`: those texts belong to their authors and keep the licences listed below.

The rules here are written fresh. They distil common practice and ideas from the public skills below, all consulted on 23 December 2026. Values such as radius, icon stroke, press scale and hit-area sizes were informed by them.

| Source | Licence | Copyright |
|---|---|---|
| jakubkrehel/skills (better-ui, -layout, -typography, -accessibility, -colors, -writing, -interface), read through sickn33/agentic-awesome-skills | MIT | 2026 Jakub Krehel |
| sickn33/agentic-awesome-skills | MIT code, CC BY 4.0 text | See repository |
| thedaviddias/Front-End-Checklist | MIT | 2017-2026 David Dias |
| addyosmani/agent-skills | MIT | 2025 Addy Osmani |
| affaan-m/ECC | MIT | 2026 Affaan Mustafa |
| coreyhaines31/marketingskills (form-cro), adapted | MIT | 2025 Corey Haines |
| connerkward/ckw-design-skill (design-ux) | MIT | Conner K Ward |
| vibeforge1111/vibeship-spawner-skills (file-uploads) | Apache-2.0 | See repository |

The six fixes in `references/21-declutter.md` come from a short public video, "6 fixes for a messy app" (its creator is not named in the file we had), watched on 1 January 2027. The ideas are restated in our own words; the working method, limits and checks were added here. Nothing was copied from the video or from the guide it offers.

## The collected rules

`rules/collected.tsv` holds 18,552 rules from 63 open-source repositories, collected by program on 24 December 2026. Licences: MIT, MIT-0, ISC, BSD, Apache-2.0, MPL-2.0, CC BY 4.0 and CC BY-SA 4.0. The commit and licence of each repository are in `rules/sources.tsv`, and the licence texts in `rules/LICENSES.md`. Titles and explanations were shortened. Identical titles within one topic were merged, but tools overlap, so some ideas appear more than once in different words. A random sample was read, not every rule.

Left out: collections whose licence limits copying or was unclear.

## The library

`library/` covers 1,000 public skills collected on 23 December 2026, listed in `references/source-catalogue.tsv`.

- **875 full text**: unmodified SKILL.md files whose licence allows copying (MIT, MIT-0, Apache-2.0, CC BY 4.0). Credits and licence texts are in `library/LICENSES.md`. Their licences continue to apply to them.
- **125 summaries**: written for this skill, because the source has no licence, or one that limits copying or commercial use. Follow the link for the original.

Alongside the 875 there are 4,103 extra files belonging to 626 of them (guides, scripts, templates, data), including files they link to outside their own folder. The other 249 have no bundled extra files. `library/sources.tsv` records the exact commit of each of the 110 repositories.

Not bundled, listed in `library/not-bundled.tsv`: the photo and demo collection of skill 0609 (2,947 files, about 106 MB) and 14 fonts, audio, video or archive files. The rest of each repository, meaning its application code and unrelated content, was not copied.

What was checked: every file was downloaded, compared with the bundled copy, and scanned by program for leaked keys, hidden characters, destructive commands and planted instructions. The matches were examined and were teaching examples or ordinary install commands. That is a screening, not a security review, and most entries were not read in full by a person or by Claude.

Column `field`: `other` marks subjects far from building software, such as LaTeX, chemistry or forensics. These and the module labels were assigned automatically and can be wrong.
