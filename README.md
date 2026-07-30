# NIST CSF Gap Assessment

A complete, browser-based cybersecurity maturity assessment covering the five functions requested in the project brief: Identify, Protect, Detect, Respond, and Recover.

## Sprint deliverables

- Assessment framework: `assessment-framework.json`
- Questionnaire: 15 evidence-oriented control questions rendered by `index.html`
- Scoring model: weighted maturity scoring implemented in `app.js`
- Evidence capture: notes and evidence-verification status for every control
- Engagement context: organization, assessor, date, and assessment scope
- Gap analysis: severity-ranked controls below the defined target maturity
- Recommendations: control-specific remediation guidance
- Remediation roadmap: actions organized into 0–30, 31–90, and 91–180 day horizons
- HTML report: interactive, responsive, and printable to PDF
- Data portability: validated JSON import and export
- Local persistence: automatic browser-based progress saving

## Run locally

Because the framework is loaded as JSON, serve the folder over HTTP:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

No packages, build command, database, or external service are required. Assessment data remains in the current browser unless the user exports it.

## Scoring model

Each question is scored from 0 to 4:

| Score | Maturity | Meaning |
| ---: | --- | --- |
| 0 | Not implemented | No evidence of the practice |
| 1 | Ad hoc | Inconsistent and person-dependent |
| 2 | Developing | Partially documented or implemented |
| 3 | Defined | Documented, implemented, and owned |
| 4 | Measured | Tested, measured, and improved |

Question scores are weighted within each function. Function scores are then weighted into the overall score:

| Function | Overall weight |
| --- | ---: |
| Identify | 20% |
| Protect | 30% |
| Detect | 20% |
| Respond | 15% |
| Recover | 15% |

Formula:

```text
Function score = Σ(response × question weight) / Σ(4 × question weight) × 100
Overall score  = Σ(function score × function weight) / 100
```

Unanswered questions count as zero in the generated report and are explicitly flagged. Gaps are controls scoring 0–2, ordered by current maturity and control weight. The generated recommendations are mapped directly to each assessed control.

## Operational workflow

1. Enter the assessment context.
2. Rate each control using current, reviewable evidence.
3. Record evidence notes and mark evidence verified when it has been inspected.
4. Review the live completion and function scores.
5. Generate the assessment report.
6. Print or save the report as PDF, and export the assessment JSON for retention or later import.

The Reset action removes all locally stored assessment content after confirmation.

## Maturity bands

- 0–24: Initial
- 25–49: Developing
- 50–74: Defined
- 75–89: Managed
- 90–100: Optimized

## Important limitation

This tool is a management-oriented gap assessment, not a NIST certification or a substitute for a formal audit. Reported responses should be validated against current evidence and organizational risk context.
# nist-csf-gap-assessment
