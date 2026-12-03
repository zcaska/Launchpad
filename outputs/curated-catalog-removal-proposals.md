# Curated catalog: proposed removals

Reviewed 2026-12-03 from the current `src/data/curatedCatalog.ts`, including all 156 records and their descriptions, URLs, categories and rationale. The catalog was not modified. This is an editorial assessment for a short, productive suggestion in a distraction-interception app; removal here means removing a default recommendation, not judging the entire source worthless.

No live websites were checked. Availability, redirects, subscription terms, course audit access, publication activity and research credibility have **not** been verified. The reasons below are limited to observable catalog content or explicitly identified editorial judgments. This report does not claim any source is fraudulent, retracted, unsafe or defunct.

## Concrete proposed removal list

| ID | Proposal | Reason grounded in the current record | Better retained coverage |
|---|---|---|---|
| `sug-quantamag-math` | Remove duplicate entry | General Quanta already covers mathematics and has the same publisher; a subsection gets another random-selection slot without a distinct activity. | `sug-quanta-mag` |
| `sug-psyche-co` | Remove broader duplicate | Description promises guides on living well, while `sug-psyche-guides` goes directly to the same publisher's guides. Keep the more targeted destination. | `sug-psyche-guides` |
| `sug-coffitivity` | Remove redundant default | Another ambient audio destination in a set already containing myNoise, Brain.fm and Lofi Girl; no distinct task outcome beyond background sound. | `sug-mynoise` |
| `sug-brain-fm` | Remove redundant default | Same focus-audio purpose; the record itself provides only a general claim that soundscapes are presented as aids, without a specific free listening task. Pricing/access is unverified. | `sug-mynoise` |
| `sug-lofigirl` | Remove redundant default | A stream accompanies work but does not itself provide a bounded activity when there are no tasks. Four audio suggestions overrepresent one function. | `sug-mynoise` |
| `sug-github-trending` | Remove weak-fit default | Explicitly asks the user to discover trending repositories. This creates open-ended novelty browsing, with no question or learning endpoint. | `sug-refactoring-guru`, `sug-julia-evans` |
| `sug-devdocs` | Remove weak-fit default | Documentation lookup is useful when there is a concrete programming problem; this record names no API, exercise or outcome and is poorly matched to spare-time discovery. | `sug-refactoring-guru` |
| `sug-roadmap-sh` | Remove weak-fit default | Browse broad career roadmaps rather than complete one short learning task. Engineering already has seven entries, plus architecture and technology. | `sug-julia-evans` |
| `sug-arxiv-cs` | Remove weak-fit default | Recent CS preprints require topic selection and specialist background; the record supplies no paper or bounded reading question. Weak general default for an economics student. | `sug-quanta-mag`, `sug-our-world-in-data` |
| `sug-nih-pmc` | Remove weak-fit default | An enormous biomedical archive with no paper or question selected. This is a search destination rather than a useful micro-recommendation. | `sug-annual-reviews` |
| `sug-plos-one` | Remove weak-fit default | Multidisciplinary journal homepage, with no selected study or reading task; its methodological publishing criterion does not make every arbitrary paper a suitable recommendation. | `sug-annual-reviews` |
| `sug-nature-masterclasses` | Remove weak-fit default | Scientific writing and peer-review training is specialist academic workflow training; the record does not identify a specific accessible short lesson. Access is unverified. | `sug-mit-ocw` for selected learning material |
| `sug-berkeley-webcasts` | Remove misleadingly framed entry | Title describes Berkeley webcasts, but URL is a third-party Class Central university listing. Description promises course archives without identifying the archive. | `sug-mit-ocw`, `sug-yale-open-courses` |
| `sug-kahneman-heuristics` | Remove current entry pending replacement | URL explicitly points to Kahneman's **biographical** page; title and description promise a tutorial spanning prospect theory, availability cascades, framing and System 1/2. The mismatch is visible in the URL itself. | `sug-behavioral-scientist`; later replace with an exact educational source |
| `sug-classic-essays` | Remove current entry pending narrowing | Title names Orwell, Montaigne and Woolf; URL is an Orwell Foundation collection. Description additionally promises Montaigne. A narrower Orwell-only record could be reintroduced. | `sug-standard-ebooks`, `sug-project-gutenberg` |
| `sug-philosophical-gourmet` | Remove weak-fit default | ID, title and description disagree in focus: philosophical gourmet, Leiter Reports, and legal philosophy/Nietzsche. A general commentary blog is a weaker bounded introduction than the existing encyclopedias. | `sug-sep`, `sug-iep` |
| `sug-parfit-reasons` | Remove specialist default | A narrowly specified philosopher encyclopedia entry introduces advanced personal-identity and future-generations questions without a bounded beginner task. Could return as an optional philosophy deep dive. Access is unverified. | `sug-philosophy-bites`, `sug-iep` |
| `sug-science-of-flow` | Remove quality-uncertain default | Homepage is described as both articles **and programs**, while title frames it as peak-concentration research. The record does not identify research, an author or a specific article. Prefer a source with a selected evidence trail before default inclusion. | `sug-behavioral-scientist`, `sug-greater-good` |
| `sug-matthew-walker-sleep` | Remove current entry pending evidence | Broad personal-site URL plus categorical copy: “neurological indispensability” and “supreme biological performance enhancer.” No selected study or article substantiates these promises in the record. This is a copy/evidence problem, not a finding against the author. | `sug-greater-good`; later use a specific sleep explainer |
| `sug-cool-water-splash` | Remove low-value redundant activity | A generic sensory reset duplicates the break/reset role already served by walking, breathing and movement; offers little learning or durable practical outcome. | `sug-optic-flow-walk` with simpler wording |

These 20 removals would leave 136 suggestions. Several could be repaired instead; removal is the conservative proposal when the current record cannot deliver its promise clearly.

## Keep, but repair or verify before treating as high confidence

- `sug-hacker-news` and `sug-lobsters`: keep at most one as a default unless there is a concrete read-one-thread instruction. Both are conversation feeds; neither is inherently a bounded learning destination.
- `sug-harvard-online`, `sug-edx-free`, `sug-coursera-audits`: broad catalog destinations overlap with existing university resources. Verify current free access and point to specific lessons before promising free audits. Their actual access conditions were not checked.
- `sug-papers-with-code`, `sug-longform-org`, `sug-character-lab`, `sug-the-wire-science`, `sug-distill-pub`: verify present destination behavior and clearly label archives where appropriate. This report makes no current operational-status claim.
- `sug-matt-levine`, `sug-wsj-markets`, `sug-the-economist-finance`, `sug-barrons`, `sug-the-atlantic-long`, `sug-foreign-affairs`, `sug-foreign-policy`, `sug-nyrb`, `sug-lrb`: verify access friction and label subscriptions where applicable. Do not remove solely because a source may charge; reader access is unknown.
- `sug-dan-ariely` and `sug-huberman-lab`: author-level homepages are weak evidence for individual empirical claims. Select a specific resource and trace its claims before retaining research-style endorsements. No credibility verdict is made here.
- `sug-physiological-sigh`, `sug-box-breathing`, `sug-optic-flow-walk`: preserve useful simple breaks, but remove promotional or mechanistic title language (“Huberman,” “Autonomous Reset/Balance,” “Optic Flow Acoustic”). A walk or breathing break needs no inflated scientific framing.
- `sug-physical-book`, `sug-two-minute-sweep`, `sug-single-tab-triage`, `sug-stretching-shoulder-rolls`: their practical tasks are clear; simplify rationales that assert restored attention spans, subconscious effects, cortex protection or breath capacity without evidence in the record.

## Whole-catalog finding

Most entries are broad publisher homepages rather than curated articles or achievable tasks. The conspicuously even category counts (Finance 16, Journalism 16, Research 16, Philosophy 16, Literature 16; Economics 15, Academia 15, Psychology 15) suggest coverage breadth has taken priority over selection specificity. That is an editorial inference, not evidence about how the list was created. Stronger curation would select an exact page, tell the reader what to look for, and use a time estimate for that activity rather than the entire site.

The remaining 136 records are **not** independently certified by this pass. Keeping an entry means no stronger source-only reason for default removal emerged; it does not establish live availability, factual accuracy, neutrality, free access or suitability for every user.
