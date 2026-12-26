# LabInsight — Laboratory Report Analysis & Recommendation System

Interactive web application helping patients understand blood, urine, and diagnostic laboratory reports over time before doctor appointments.

## Features
- **Automatic PDF & Photo Report Extraction:** Drop digital PDFs (`pdf.js`), scanned PDFs, or report photos (`Tesseract.js` OCR) to extract lab name, date, sample type, and biomarker readings locally in the browser. Includes alias normalization, unit compatibility verification/conversion, and raw source-line review before saving.
- **Unresolved Abnormality Detection:** Keeps earlier out-of-range findings flagged even when newer reports omit that test (e.g., Jan ferritin flagged Low with no follow-up measurement).
- **Personal Baseline & Trend Detection:** Interactive longitudinal SVG charts with lab reference bands and baseline means that surface consistent shifts even inside normal reference ranges.
- **Intervention & Outcome Analysis:** Side-by-side before/after comparison alongside optional logged diet, supplement, or treatment notes.
- **Rule-Based Guidance & Doctor Summary:** Non-diagnostic explanations, food sources, precautions, consultation questions, medical references (WHO, NIH ODS, MedlinePlus, NICE, ICMR-NIN), CSV export, and printable PDF summaries.

## Privacy & Safety Notice
All files, OCR processing, and saved measurements remain local inside your browser (`localStorage`). LabInsight is an educational tracking tool and does **not** diagnose diseases or prescribe medications or supplement dosages.

## Live Site
Hosted via GitHub Pages at `https://shivambidgar23.github.io/labinsight/`
