/**
 * LabInsight — Client-Side PDF Text Extraction, Image OCR (Tesseract.js),
 * EXIF-Aware Image Resizing & Robust Lab Report Parser.
 *
 * Privacy-first: all file reading and OCR happen locally in the browser.
 * Extracted readings are always presented for user review before saving.
 */
window.LABINSIGHT_PARSER = (function () {
  const DATA = window.LABINSIGHT_DATA;

  const KNOWN_LABS = [
    { match: /metropolis/i, name: 'Metropolis Diagnostics' },
    { match: /lal\s*path/i, name: 'Dr Lal PathLabs' },
    { match: /thyrocare/i, name: 'Thyrocare Laboratories' },
    { match: /agilus|srl\s*diagnostics/i, name: 'Agilus Diagnostics (SRL)' },
    { match: /apollo\s*diagnostics/i, name: 'Apollo Diagnostics' },
    { match: /max\s*lab/i, name: 'Max Lab' },
    { match: /pathkind/i, name: 'Pathkind Labs' },
    { match: /suburban/i, name: 'Suburban Diagnostics' },
    { match: /aster\s*labs?/i, name: 'Aster Labs' },
    { match: /orange\s*health/i, name: 'Orange Health Labs' },
    { match: /1mg|tata\s*1mg/i, name: 'Tata 1mg Labs' },
    { match: /redcliffe/i, name: 'Redcliffe Labs' },
    { match: /healthians/i, name: 'Healthians' },
    { match: /quest\s*diagnostics/i, name: 'Quest Diagnostics' },
    { match: /labcorp/i, name: 'LabCorp' }
  ];

  // Canonical LabInsight biomarkers (checked first for exact normalization & aliases)
  const BIOMARKER_PATTERNS = [
    { id: 'haemoglobin', re: /\b(?:haemoglob[il1]n|hemoglob[il1]n|haemog|hemog|hgb|hb)\b/i },
    { id: 'ferritin', re: /\b(?:s\.?\s*ferr?[il1]t[il1]n|serum\s+ferr?[il1]t[il1]n|ferr?[il1]t[il1]n)\b/i },
    { id: 'vitamin_b12', re: /\b(?:v[il1]tam[il1]n\s*b\s*-?\s*12|v[il1]t\.?\s*b\s*-?\s*12|cobalam[il1]n|cyanocobalam[il1]n|\bb\s*-?\s*12\b)\b/i },
    { id: 'vitamin_d', re: /\b(?:25\s*-?\s*oh\s*v[il1]t(?:am[il1]n)?\.?\s*d|25\s*-?\s*hydroxy\s*v[il1]tam[il1]n\s*d|v[il1]tam[il1]n\s*d\s*(?:\(?25-?oh\)?|total)?|v[il1]t\.?\s*d\s*3?)\b/i },
    { id: 'tsh', re: /\b(?:thyro[il1]d\s+st[il1]mulat[il1]ng\s+hormone|s\.?\s*tsh|tsh)\b/i },
    { id: 'fasting_glucose', re: /\b(?:fast[il1]ng\s+(?:blood\s+)?(?:glucose|sugar)|glucose[\s,-]+fast[il1]ng|blood\s+sugar\s+fast[il1]ng|\bfbs\b|\bfpg\b)\b/i },
    { id: 'ldl', re: /\b(?:ldl[\s-]*(?:cholesterol|c)?|low[\s-]+density[\s-]+lipoprote[il1]n)\b/i },
    { id: 'urine_protein', re: /\b(?:ur[il1]ne\s+prote[il1]n|u\.?\s*prote[il1]n|prote[il1]n\s*\(?ur[il1]ne\)?|ur[il1]nary\s+prote[il1]n)\b/i },
    { id: 'urine_glucose', re: /\b(?:ur[il1]ne\s+(?:glucose|sugar)|u\.?\s*glucose|glucose\s*\(?ur[il1]ne\)?)\b/i },
    { id: 'urine_ketones', re: /\b(?:ur[il1]ne\s+ketones?|u\.?\s*ketones?|ketones?\s*\(?ur[il1]ne\)?|ketone\s+bodies)\b/i },
    { id: 'urine_blood', re: /\b(?:ur[il1]ne\s+(?:blood|rbc)|u\.?\s*blood|occult\s+blood\s*\(?ur[il1]ne\)?|blood\s*\/\s*rbc)\b/i }
  ];

  // Additional common lab parameters so ANY real CBC / Lipid / KFT / LFT / Diabetes / Thyroid report extracts cleanly
  const EXTRA_LAB_PATTERNS = [
    { name: 'HbA1c', sampleType: 'Blood', unit: '%', re: /\b(?:hba1c|hb\s*a1c|glycated\s+ha?emoglob[il1]n|glycosylated\s+ha?emoglob[il1]n)\b/i },
    { name: 'Random Blood Glucose', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:random\s+(?:blood\s+)?(?:glucose|sugar)|rbs)\b/i },
    { name: 'Post Prandial Glucose', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:post\s*-?\s*prand[il1]al\s+(?:blood\s+)?(?:glucose|sugar)|ppbs|pp\s*glucose)\b/i },
    { name: 'Total Cholesterol', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:total\s+cholesterol|cholesterol[\s,-]+total|s\.?\s*cholesterol)\b/i },
    { name: 'HDL Cholesterol', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:hdl[\s-]*(?:cholesterol|c)?|high[\s-]+density[\s-]+lipoprote[il1]n)\b/i },
    { name: 'VLDL Cholesterol', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:vldl[\s-]*(?:cholesterol|c)?)\b/i },
    { name: 'Triglycerides', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:triglycer[il1]des?|tgl)\b/i },
    { name: 'RBC Count', sampleType: 'Blood', unit: 'million/µL', re: /\b(?:total\s+)?rbc\s*(?:count)?\b|\bred\s+blood\s+cells?\b/i },
    { name: 'WBC Count', sampleType: 'Blood', unit: '/µL', re: /\b(?:total\s+)?(?:wbc|tlc|leucocyte|leukocyte)\s*(?:count)?\b/i },
    { name: 'Platelet Count', sampleType: 'Blood', unit: 'lakhs/µL', re: /\b(?:platelet\s*(?:count)?|plt)\b/i },
    { name: 'PCV / Hematocrit', sampleType: 'Blood', unit: '%', re: /\b(?:pcv|hct|hematocrit|haematocrit|packed\s+cell\s+volume)\b/i },
    { name: 'MCV', sampleType: 'Blood', unit: 'fL', re: /\bmcv\b/i },
    { name: 'MCH', sampleType: 'Blood', unit: 'pg', re: /\bmch\b(?!c)/i },
    { name: 'MCHC', sampleType: 'Blood', unit: 'g/dL', re: /\bmchc\b/i },
    { name: 'RDW', sampleType: 'Blood', unit: '%', re: /\brdw(?:-cv|-sd)?\b/i },
    { name: 'ESR', sampleType: 'Blood', unit: 'mm/hr', re: /\b(?:esr|erythrocyte\s+sedimentation\s+rate)\b/i },
    { name: 'Neutrophils', sampleType: 'Blood', unit: '%', re: /\bneutroph[il1]ls?\b/i },
    { name: 'Lymphocytes', sampleType: 'Blood', unit: '%', re: /\blymphocytes?\b/i },
    { name: 'Monocytes', sampleType: 'Blood', unit: '%', re: /\bmonocytes?\b/i },
    { name: 'Eosinophils', sampleType: 'Blood', unit: '%', re: /\beos[il1]noph[il1]ls?\b/i },
    { name: 'Basophils', sampleType: 'Blood', unit: '%', re: /\bbasoph[il1]ls?\b/i },
    { name: 'Serum Creatinine', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:s\.?\s*|serum\s+)?creat[il1]n[il1]ne\b/i },
    { name: 'Blood Urea', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:blood\s+)?urea\b(?!\s*n[il1]trogen)/i },
    { name: 'BUN', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:bun|blood\s+urea\s+nitrogen)\b/i },
    { name: 'Uric Acid', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:s\.?\s*|serum\s+)?ur[il1]c\s+ac[il1]d\b/i },
    { name: 'eGFR', sampleType: 'Blood', unit: 'mL/min/1.73m²', re: /\begfr\b/i },
    { name: 'Sodium', sampleType: 'Blood', unit: 'mEq/L', re: /\b(?:s\.?\s*|serum\s+)?sod[il1]um\b|\bna\+?\b/i },
    { name: 'Potassium', sampleType: 'Blood', unit: 'mEq/L', re: /\b(?:s\.?\s*|serum\s+)?potass[il1]um\b/i },
    { name: 'Chloride', sampleType: 'Blood', unit: 'mEq/L', re: /\b(?:s\.?\s*|serum\s+)?chlor[il1]de\b/i },
    { name: 'Calcium', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:s\.?\s*|serum\s+)?calc[il1]um\b/i },
    { name: 'Total Bilirubin', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:total\s+b[il1]l[il1]rub[il1]n|b[il1]l[il1]rub[il1]n[\s,-]+total)\b/i },
    { name: 'Direct Bilirubin', sampleType: 'Blood', unit: 'mg/dL', re: /\b(?:d[il1]rect\s+b[il1]l[il1]rub[il1]n|b[il1]l[il1]rub[il1]n[\s,-]+d[il1]rect)\b/i },
    { name: 'SGOT (AST)', sampleType: 'Blood', unit: 'U/L', re: /\b(?:sgot|ast|aspartate\s+aminotransferase)\b/i },
    { name: 'SGPT (ALT)', sampleType: 'Blood', unit: 'U/L', re: /\b(?:sgpt|alt|alanine\s+aminotransferase)\b/i },
    { name: 'Alkaline Phosphatase (ALP)', sampleType: 'Blood', unit: 'U/L', re: /\b(?:alkaline\s+phosphatase|\balp\b)\b/i },
    { name: 'Total Protein', sampleType: 'Blood', unit: 'g/dL', re: /\b(?:total\s+prote[il1]n|s\.?\s*prote[il1]n)\b/i },
    { name: 'Albumin', sampleType: 'Blood', unit: 'g/dL', re: /\b(?:s\.?\s*|serum\s+)?album[il1]n\b/i },
    { name: 'Globulin', sampleType: 'Blood', unit: 'g/dL', re: /\bglobul[il1]n\b/i },
    { name: 'Total T3', sampleType: 'Blood', unit: 'ng/dL', re: /\b(?:total\s+)?t3\b|triiodothyronine/i },
    { name: 'Total T4', sampleType: 'Blood', unit: 'µg/dL', re: /\b(?:total\s+)?t4\b|thyroxine/i },
    { name: 'Free T3 (FT3)', sampleType: 'Blood', unit: 'pg/mL', re: /\b(?:free\s+t3|ft3)\b/i },
    { name: 'Free T4 (FT4)', sampleType: 'Blood', unit: 'ng/dL', re: /\b(?:free\s+t4|ft4)\b/i },
    { name: 'Serum Iron', sampleType: 'Blood', unit: 'µg/dL', re: /\b(?:serum\s+[il1]ron|s\.?\s*[il1]ron|\biron\b)\b/i },
    { name: 'TIBC', sampleType: 'Blood', unit: 'µg/dL', re: /\btibc\b/i },
    { name: 'CRP', sampleType: 'Blood', unit: 'mg/L', re: /\b(?:hs-?\s*crp|c-?reactive\s+prote[il1]n|\bcrp\b)\b/i }
  ];

  // Broad unit regex covering OCR digit/letter confusions like g/d1, mg/dI, mlU/L, 1U/L, U/1
  const UNIT_RE = /(m[lI1uµ]U\/[lL1]|µIU\/m[lL1]|uIU\/m[lL1]|[µu]g\/d[lL1]|[µu]g\/[lL1]|ug\/d[lL1]|ug\/[lL1]|g\/d[lL1I]|g\/[lL1]|mg\/d[lL1I]|mg\/[lL1]|ng\/d[lL1I]|ng\/m[lL1I]|pg\/m[lL1I]|pmol\/[lL1]|nmol\/[lL1]|mmol\/[lL1]|mEq\/[lL1]|mm\/hr?|mm\/1st\s*hr|10\^?\d\/[µu]?[lL]|thou\/mm3|mill(?:ion)?\/[µu]?[lL]|lakhs?\/[µu]?[lL]|cells\/[µu]?[lL]|\/cumm|\/mm3|\/[µu]L|I?U\/[lL1I]|f[lL]|pg|%)/i;

  const QUAL_NORMALIZE = [
    { re: /\bnegat[il1]ve\b/i, text: 'Negative' },
    { re: /\bn[il1]l\b/i, text: 'Nil' },
    { re: /\babsent\b/i, text: 'Absent' },
    { re: /\btr[ao]cc?e?\b|\btrace\b/i, text: 'Trace' },
    { re: /(?:\b([1-4]\s*\+)|(\+{1,4}))(?=\s|$|[.,;)])/, text: null },
    { re: /\bpresent\b/i, text: 'Present' },
    { re: /\bpos[il1]t[il1]ve\b/i, text: 'Positive' }
  ];

  const MONTH_MAP = {
    jan: '01', january: '01',
    feb: '02', february: '02',
    mar: '03', march: '03',
    apr: '04', april: '04',
    may: '05',
    jun: '06', june: '06',
    jul: '07', july: '07',
    aug: '08', august: '08',
    sep: '09', sept: '09', september: '09',
    oct: '10', october: '10',
    nov: '11', november: '11',
    dec: '12', december: '12'
  };

  function normalizeUnitToken(u) {
    if (!u) return '';
    let s = u.trim().replace(/1/g, 'L').replace(/I/g, 'l');
    const low = s.toLowerCase();
    if (low === 'g/dl') return 'g/dL';
    if (low === 'g/l') return 'g/L';
    if (low === 'mg/dl') return 'mg/dL';
    if (low === 'mg/l') return 'mg/L';
    if (low === 'ng/dl') return 'ng/dL';
    if (low === 'ng/ml') return 'ng/mL';
    if (low === 'pg/ml') return 'pg/mL';
    if (low === 'pmol/l') return 'pmol/L';
    if (low === 'nmol/l') return 'nmol/L';
    if (low === 'mmol/l') return 'mmol/L';
    if (low === 'meq/l') return 'mEq/L';
    if (low === 'ug/l' || low === 'µg/l') return 'µg/L';
    if (low === 'ug/dl' || low === 'µg/dl') return 'µg/dL';
    if (low === 'miu/l' || low === 'mlu/l' || low === 'm1u/l') return 'mIU/L';
    if (low === 'uiu/ml' || low === 'µiu/ml' || low === 'ulu/ml') return 'µIU/mL';
    if (low === 'u/l' || low === 'iu/l' || low === 'lu/l') return low.startsWith('i') || low.startsWith('l') ? 'IU/L' : 'U/L';
    if (low === 'fl') return 'fL';
    if (low === 'pg') return 'pg';
    if (low === 'mm/hr' || low === 'mm/h') return 'mm/hr';
    return u.trim();
  }

  function parseDate(text) {
    const lines = text.split(/\r?\n/);
    const orderedLines = [
      ...lines.filter((l) => /collect|sample|report\s*date|dated|reg\.?\s*date|received/i.test(l)),
      ...lines
    ];

    for (const line of orderedLines) {
      let m = line.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
      if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;

      m = line.match(/\b(0?[1-9]|[12]\d|3[01])[\s,/-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s,/-]+(20\d{2})\b/i);
      if (m) {
        const mm = MONTH_MAP[m[2].toLowerCase()];
        if (mm) return `${m[3]}-${mm}-${String(m[1]).padStart(2, '0')}`;
      }

      m = line.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s]+(0?[1-9]|[12]\d|3[01])[\s,]+(20\d{2})\b/i);
      if (m) {
        const mm = MONTH_MAP[m[1].toLowerCase()];
        if (mm) return `${m[3]}-${mm}-${String(m[2]).padStart(2, '0')}`;
      }

      m = line.match(/\b(0?[1-9]|[12]\d|3[01])[/.-](0?[1-9]|1[0-2])[/.-](20\d{2})\b/);
      if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    }
    return null;
  }

  function detectLab(text) {
    for (const item of KNOWN_LABS) {
      if (item.match.test(text)) return item.name;
    }
    const headerLines = text.split(/\r?\n/).slice(0, 10);
    for (const line of headerLines) {
      const clean = line.trim();
      if (/laboratory|diagnostics|pathology|hospital|clinic|medical\s+lab|medilab|polyclinic/i.test(clean) && clean.length < 72) {
        return clean.replace(/[^a-zA-Z0-9\s.&()-]/g, '').trim();
      }
    }
    return null;
  }

  function extractReferenceText(remainder) {
    let m = remainder.match(/\b(\d+(?:\.\d+)?\s*[–-]\s*\d+(?:\.\d+)?)\b/);
    if (m) return m[1].replace(/\s+/g, '');
    m = remainder.match(/([<>≤≥]\s*\d+(?:\.\d+)?)/);
    if (m) return m[1].replace(/\s+/g, '');
    if (/\bnegative\b/i.test(remainder)) return 'Negative';
    return '';
  }

  function parseQualitativeValue(remainder) {
    let best = null;
    for (const q of QUAL_NORMALIZE) {
      const m = remainder.match(q.re);
      if (m && (best === null || m.index < best.index)) {
        const value = q.text ? q.text : (m[1] || m[2] || m[0]).replace(/\s+/g, '');
        best = { index: m.index, value };
      }
    }
    return best ? best.value : null;
  }

  function normalizeNumberToken(raw) {
    // Handle comma as thousands separator (e.g., 245,000) vs OCR decimal comma (12,4)
    if (/^\d{1,3}(?:,\d{3})+$/.test(raw)) return raw.replace(/,/g, '');
    return raw.replace(/,/g, '.');
  }

  function parseQuantitativeLine(remainder) {
    // Clean OCR table separators & optional H/L/High/Low flag sitting BEFORE the number
    let cleaned = remainder
      .replace(/[|•*_~=`]+/g, ' ')
      .replace(/^[\s:().,\-–]+(?:total|direct|indirect|serum|plasma|whole\s*blood|ultrasensitive|colorimetric|photometric|enzymatic|calculated|clia|eclia|elisa|hexokinase|godot|gpo|chod|hplc|method\s*[:\s]*[a-z]+)?[\s:().,\-–]*/i, ' ')
      .replace(/^\s*(?:low|high|normal|abnormal|borderline|[hl])\s+(?=\d)/i, ' ')
      .trim();

    // Avoid grabbing a lone "2" or "3" in "D3" if followed by another number column
    const numMatch = cleaned.match(/(\d{1,3}(?:,\d{3})+|\d+(?:[.,]\d+)?)/);
    if (!numMatch) return null;

    const valStr = normalizeNumberToken(numMatch[1]);
    const numVal = Number(valStr);
    if (isNaN(numVal)) return null;

    const afterNum = cleaned.slice(numMatch.index + numMatch[1].length);
    const unitMatch = afterNum.match(UNIT_RE);
    const unit = unitMatch ? normalizeUnitToken(unitMatch[1]) : '';
    const refText = extractReferenceText(afterNum);

    return { value: valStr, unit, refText };
  }

  function isHeaderOrNoiseLine(line) {
    if (line.length < 4) return true;
    if (/\b(?:patient\s*name|age\s*\/\s*sex|\bage\s*:|\bgender\s*:|\bsex\s*:|phone|mobile|mob\.|tel\.|email|www\.|https?:|address|pin\s*code|referred\s*by|ref\.?\s*by|dr\.|uhid|mrn|barcode|sid\s*no|lab\s*id|reg\.?\s*no|bill\s*no|invoice|sample\s+id|accession|page\s+\d|end\s+of\s+report|collected\s+(?:on|at)|reported\s+(?:on|at)|received\s+(?:on|at)|printed\s+(?:on|at)|verified\s+by|pathologist|signature|technician|nabl|cap\s+accredited|note\s*:|comment\s*:|interpretation|disclaimer|clinical\s+use)\b/i.test(line)) {
      return true;
    }
    // Skip lines that are clearly just a date/time
    if (/^\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(line)) return true;
    return false;
  }

  /**
   * Main parser: converts raw OCR / PDF text into structured LabInsight report data.
   * Extracts:
   *  1) Canonical LabInsight biomarkers (with alias normalization)
   *  2) Common CBC / Lipid / KFT / LFT / Thyroid / Diabetes / Electrolyte tests
   *  3) Generic "<Test Name> <Value> <Unit>" table rows for anything else on the report
   */
  function parseReportText(rawText) {
    const text = String(rawText || '').replace(/\u00a0/g, ' ').replace(/\r/g, '\n');
    const lines = text.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

    const detectedDate = parseDate(text);
    const detectedLab = detectLab(text);

    const extracted = [];
    const seenIds = new Set();
    const seenNames = new Set();
    let inUrineSection = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (/\burin(?:e|alysis)\s*(?:routine|examination|report|analysis|microscopy|complete)?\b/i.test(line) && line.length < 56) {
        inUrineSection = true;
      } else if (/\b(?:haematology|hematology|cbc|complete\s+blood|lipid\s+profile|thyroid|vitamin|iron\s+studies|biochemistry|liver\s+function|lft|kidney\s+function|kft|renal|electrolytes|diabetes)\b/i.test(line)) {
        inUrineSection = false;
      }

      if (isHeaderOrNoiseLine(line)) continue;

      // Skip table column header lines
      if (/^(?:test|investigation|parameter|analyte)\b/i.test(line) && /\b(?:result|value|unit|ref|range|bio\.?\s*ref)\b/i.test(line)) {
        continue;
      }

      // 1) Try canonical LabInsight biomarkers first
      let matchedPattern = null;
      let matchObj = null;

      for (const pat of BIOMARKER_PATTERNS) {
        const m = line.match(pat.re);
        if (m) {
          if (pat.id === 'urine_blood' && !/ur[il1]ne|rbc|occult|negative|trace|absent|\+/i.test(line) && !inUrineSection) continue;
          if (pat.id === 'haemoglobin' && /a1c|hba1c|glycated|glycosylated/i.test(line)) continue;
          matchedPattern = pat;
          matchObj = m;
          break;
        }
      }

      // Short qualitative labels inside Urine section
      if (!matchedPattern && inUrineSection) {
        if (/^prote[il1]n\b/i.test(line)) {
          matchedPattern = { id: 'urine_protein' };
          matchObj = line.match(/^prote[il1]n\b/i);
        } else if (/^(?:glucose|sugar)\b/i.test(line)) {
          matchedPattern = { id: 'urine_glucose' };
          matchObj = line.match(/^(?:glucose|sugar)\b/i);
        } else if (/^ketones?\b/i.test(line)) {
          matchedPattern = { id: 'urine_ketones' };
          matchObj = line.match(/^ketones?\b/i);
        } else if (/^(?:blood|rbc)\b/i.test(line)) {
          matchedPattern = { id: 'urine_blood' };
          matchObj = line.match(/^(?:blood|rbc)\b/i);
        }
      }

      if (matchedPattern && !seenIds.has(matchedPattern.id)) {
        const bm = DATA.BIOMARKERS[matchedPattern.id];
        if (bm) {
          let remainder = line.slice(matchObj.index + matchObj[0].length);
          let sourceLine = line;
          if ((!/\d|negat|trace|nil|absent|posit|\+/i.test(remainder)) && i + 1 < lines.length && !isHeaderOrNoiseLine(lines[i + 1])) {
            remainder = lines[i + 1];
            sourceLine = `${line} ${lines[i + 1]}`;
          }

          if (bm.type === 'qualitative') {
            const qVal = parseQualitativeValue(remainder);
            if (qVal) {
              extracted.push({
                biomarkerId: bm.id,
                name: bm.name,
                rawName: matchObj[0].trim(),
                value: qVal,
                unit: '',
                ref: bm.refText,
                sampleType: 'Urine',
                confidence: /negat|trace|nil|absent|\+/i.test(remainder) ? 'high' : 'medium',
                sourceLine,
                isCustom: false
              });
              seenIds.add(bm.id);
              seenNames.add(bm.name.toLowerCase());
              continue;
            }
          } else {
            const parsed = parseQuantitativeLine(remainder);
            if (parsed) {
              const unit = parsed.unit || bm.canonicalUnit;
              extracted.push({
                biomarkerId: bm.id,
                name: bm.name,
                rawName: matchObj[0].trim(),
                value: parsed.value,
                unit,
                ref: parsed.refText || bm.refText,
                sampleType: 'Blood',
                confidence: parsed.unit ? 'high' : 'medium',
                sourceLine,
                isCustom: false
              });
              seenIds.add(bm.id);
              seenNames.add(bm.name.toLowerCase());
              continue;
            }
          }
        }
      }

      // 2) Try common extra lab parameters (CBC, Lipid, KFT, LFT, Thyroid, Diabetes, Electrolytes)
      let extraHit = null;
      let extraMatch = null;
      for (const pat of EXTRA_LAB_PATTERNS) {
        const m = line.match(pat.re);
        if (m) {
          extraHit = pat;
          extraMatch = m;
          break;
        }
      }

      if (extraHit && !seenNames.has(extraHit.name.toLowerCase())) {
        let remainder = line.slice(extraMatch.index + extraMatch[0].length);
        let sourceLine = line;
        if ((!/\d/.test(remainder)) && i + 1 < lines.length && !isHeaderOrNoiseLine(lines[i + 1])) {
          remainder = lines[i + 1];
          sourceLine = `${line} ${lines[i + 1]}`;
        }
        const parsed = parseQuantitativeLine(remainder);
        if (parsed) {
          extracted.push({
            biomarkerId: null,
            name: extraHit.name,
            rawName: extraHit.name,
            value: parsed.value,
            unit: parsed.unit || extraHit.unit,
            ref: parsed.refText || '',
            sampleType: extraHit.sampleType,
            confidence: parsed.unit ? 'high' : 'medium',
            sourceLine,
            isCustom: true
          });
          seenNames.add(extraHit.name.toLowerCase());
          continue;
        }
      }

      // 3) Generic table-row fallback: "<Test Name>   <Number>   <Unit>   [Ref Range]"
      const genericMatch = line.match(/^([A-Za-z][A-Za-z0-9\s()\/.,-]{2,38}?)\s+(?:[HLhl*]\s+)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(m[lI1uµ]U\/[lL1]|µIU\/m[lL1]|uIU\/m[lL1]|[µu]g\/d[lL1]|[µu]g\/[lL1]|ug\/d[lL1]|ug\/[lL1]|g\/d[lL1I]|g\/[lL1]|mg\/d[lL1I]|mg\/[lL1]|ng\/d[lL1I]|ng\/m[lL1I]|pg\/m[lL1I]|pmol\/[lL1]|nmol\/[lL1]|mmol\/[lL1]|mEq\/[lL1]|mm\/hr?|I?U\/[lL1I]|f[lL]|pg|%)(?:\s+(.*))?$/i);
      if (genericMatch) {
        const gName = genericMatch[1].replace(/[|•:*_~]+$/g, '').replace(/\s+/g, ' ').trim();
        const key = gName.toLowerCase();
        if (gName.length >= 3 && !seenNames.has(key) && !/^(?:method|ref|bio|normal|range|result|unit|value|sample|date|time|total\s+pages|age)/i.test(gName)) {
          const gVal = normalizeNumberToken(genericMatch[2]);
          const gUnit = normalizeUnitToken(genericMatch[3]);
          const gRef = extractReferenceText(genericMatch[4] || '');
          extracted.push({
            biomarkerId: null,
            name: gName,
            rawName: gName,
            value: gVal,
            unit: gUnit,
            ref: gRef,
            sampleType: inUrineSection ? 'Urine' : 'Blood',
            confidence: 'medium',
            sourceLine: line,
            isCustom: true
          });
          seenNames.add(key);
        }
      }
    }

    const hasBlood = extracted.some((e) => e.sampleType !== 'Urine');
    const hasUrine = extracted.some((e) => e.sampleType === 'Urine');
    const sampleType = hasBlood && hasUrine ? 'Blood & Urine' : hasUrine ? 'Urine' : 'Blood';

    return {
      date: detectedDate,
      lab: detectedLab,
      sampleType,
      readings: extracted,
      rawText: text
    };
  }

  /**
   * Resize image safely (cap max side at 1800px so huge phone photos never crash Tesseract,
   * upscale small screenshots up to ~1400px). Optionally apply gentle grayscale contrast.
   */
  function prepareImageCanvas(source, applyEnhance) {
    const canvas = document.createElement('canvas');
    const w = source.width || source.naturalWidth;
    const h = source.height || source.naturalHeight;
    const maxSide = Math.max(w, h);

    let scale = 1;
    if (maxSide > 1800) {
      scale = 1800 / maxSide;
    } else if (w < 900) {
      scale = Math.min(2.0, 1400 / Math.max(w, 1));
    }

    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    if (applyEnhance) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      // Percentile-like gentle autocontrast so light gray report text stays readable
      let minL = 255, maxL = 0;
      for (let i = 0; i < d.length; i += 16) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum < minL) minL = lum;
        if (lum > maxL) maxL = lum;
      }
      const range = Math.max(maxL - minL, 40);
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let v = ((lum - minL) / range) * 255;
        if (v < 0) v = 0;
        if (v > 255) v = 255;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    return canvas;
  }

  /**
   * Load an external script with automatic cleanup on error and fallback URL support.
   */
  async function loadScriptWithFallback(urls, checkGlobal) {
    if (checkGlobal()) return;
    let lastErr = null;
    for (const src of urls) {
      try {
        await new Promise((resolve, reject) => {
          const existing = document.querySelector(`script[src="${src}"]`);
          if (existing) {
            if (checkGlobal()) {
              resolve();
              return;
            }
            existing.remove();
          }
          const s = document.createElement('script');
          s.src = src;
          s.async = true;
          s.crossOrigin = 'anonymous';
          const timer = setTimeout(() => {
            s.remove();
            reject(new Error(`Timed out loading ${src}`));
          }, 20000);
          s.onload = () => {
            clearTimeout(timer);
            resolve();
          };
          s.onerror = () => {
            clearTimeout(timer);
            s.remove();
            reject(new Error(`Could not load library: ${src}`));
          };
          document.head.appendChild(s);
        });
        if (checkGlobal()) return;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Failed to load required OCR/PDF library.');
  }

  async function extractPdfTextLightweight(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const latin = new TextDecoder('latin1').decode(bytes);
    const chunks = [];

    const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match;
    while ((match = streamRe.exec(latin)) !== null) {
      const rawStr = match[1];
      let decoded = rawStr;
      if (typeof DecompressionStream === 'function') {
        try {
          const buf = new Uint8Array(rawStr.length);
          for (let i = 0; i < rawStr.length; i++) buf[i] = rawStr.charCodeAt(i) & 0xff;
          const ds = new DecompressionStream('deflate');
          const writer = ds.writable.getWriter();
          writer.write(buf);
          writer.close();
          const out = await new Response(ds.readable).arrayBuffer();
          decoded = new TextDecoder('latin1').decode(out);
        } catch (_) {}
      }
      const parenRe = /\(([^()]*)\)/g;
      let pm;
      const lineParts = [];
      while ((pm = parenRe.exec(decoded)) !== null) {
        const txt = pm[1].replace(/\\([()\\])/g, '$1').replace(/\\n/g, '\n');
        if (/[A-Za-z0-9]/.test(txt)) lineParts.push(txt);
      }
      if (lineParts.length) chunks.push(lineParts.join(' '));
    }
    return chunks.join('\n');
  }

  async function runTesseract(canvasOrFile, onProgress, passLabel = '') {
    await loadScriptWithFallback(
      [
        'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
        'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js'
      ],
      () => Boolean(window.Tesseract && typeof window.Tesseract.recognize === 'function')
    );

    const res = await window.Tesseract.recognize(canvasOrFile, 'eng', {
      logger: (m) => {
        if (!m || !m.status) return;
        const p = typeof m.progress === 'number' ? m.progress : 0;
        let overall = 10;
        let label = m.status;
        if (m.status === 'loading tesseract core') {
          overall = 10 + Math.round(p * 12);
          label = 'Loading OCR engine…';
        } else if (m.status === 'initializing tesseract') {
          overall = 22 + Math.round(p * 8);
          label = 'Initializing OCR engine…';
        } else if (m.status === 'loading language traineddata') {
          overall = 30 + Math.round(p * 18);
          label = 'Loading English OCR model (first run only)…';
        } else if (m.status === 'initializing api') {
          overall = 48;
          label = 'Preparing text recognition…';
        } else if (m.status === 'recognizing text') {
          overall = 50 + Math.round(p * 44);
          label = `${passLabel}Recognizing text (${Math.round(p * 100)}%)…`;
        }
        onProgress?.(label, overall);
      }
    });
    return res?.data?.text || '';
  }

  async function extractFromPdf(file, onProgress) {
    onProgress?.('Reading PDF document…', 10);
    const arrayBuffer = await file.arrayBuffer();

    try {
      await loadScriptWithFallback(
        [
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
          'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'
        ],
        () => Boolean(window.pdfjsLib)
      );
      const pdfjsLib = window.pdfjsLib;
      if (pdfjsLib) {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const maxPages = Math.min(pdf.numPages, 4);
        const pageTexts = [];

        for (let p = 1; p <= maxPages; p++) {
          onProgress?.(`Extracting text from page ${p} of ${maxPages}…`, 18 + Math.round((p / maxPages) * 35));
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();

          const rows = new Map();
          for (const item of content.items) {
            const y = Math.round(item.transform[5] / 5) * 5;
            if (!rows.has(y)) rows.set(y, []);
            rows.get(y).push({ x: item.transform[4], str: item.str });
          }
          const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
          const lines = sortedY.map((y) =>
            rows.get(y).sort((a, b) => a.x - b.x).map((c) => c.str).join('  ')
          );
          pageTexts.push(lines.join('\n'));
        }

        const combined = pageTexts.join('\n\n').trim();
        if (combined.replace(/\s+/g, '').length > 40) {
          onProgress?.('Parsing laboratory readings…', 95);
          return { ...parseReportText(combined), method: 'pdf_text' };
        }

        // Scanned PDF (image-only): render pages and run Tesseract.js OCR
        onProgress?.('Scanned PDF detected — running OCR…', 45);
        const ocrTexts = [];
        for (let p = 1; p <= Math.min(pdf.numPages, 2); p++) {
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          canvas.width = vp.width;
          canvas.height = vp.height;
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
          const resized = prepareImageCanvas(canvas, false);
          const txt = await runTesseract(resized, (msg, pct) => onProgress?.(`Page ${p}: ${msg}`, pct));
          ocrTexts.push(txt);
        }
        onProgress?.('Parsing extracted OCR text…', 97);
        return { ...parseReportText(ocrTexts.join('\n')), method: 'pdf_ocr' };
      }
    } catch (err) {
      console.warn('PDF.js path failed, trying lightweight PDF decoder:', err);
    }

    onProgress?.('Extracting PDF text locally…', 45);
    const lightText = await extractPdfTextLightweight(arrayBuffer);
    if (lightText.trim().length > 20) {
      onProgress?.('Parsing extracted text…', 92);
      return { ...parseReportText(lightText), method: 'pdf_lite' };
    }
    throw new Error('Could not extract embedded text from this PDF. Check your internet connection for scanned-PDF OCR or paste the report text below.');
  }

  async function decodeImageFile(file) {
    // Prefer createImageBitmap with EXIF orientation support for phone photos
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch (_) {
        try {
          return await createImageBitmap(file);
        } catch (_) {}
      }
    }
    const imgUrl = URL.createObjectURL(file);
    try {
      return await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode this image format. If it is an iPhone HEIC photo, convert it to JPG or PNG and try again.'));
        el.src = imgUrl;
      });
    } finally {
      setTimeout(() => URL.revokeObjectURL(imgUrl), 5000);
    }
  }

  async function extractFromImage(file, onProgress) {
    if (/\.heic$|\.heif$/i.test(file.name) && !file.type.includes('jpeg') && !file.type.includes('png')) {
      throw new Error('HEIC/HEIF photos are not supported directly by browser OCR. Please save or screenshot the report as JPG/PNG and upload again.');
    }

    onProgress?.('Preparing image for OCR…', 6);
    const img = await decodeImageFile(file);

    // Pass 1: clean EXIF-oriented, safely resized image (preserves light text & shaded table rows!)
    const cleanCanvas = prepareImageCanvas(img, false);
    const text1 = await runTesseract(cleanCanvas, onProgress, '');
    let parsed = parseReportText(text1);

    // Pass 2: if very few readings matched, retry with gentle autocontrast grayscale
    if (parsed.readings.length === 0) {
      onProgress?.('Retrying with enhanced contrast…', 52);
      const enhancedCanvas = prepareImageCanvas(img, true);
      const text2 = await runTesseract(enhancedCanvas, onProgress, 'Pass 2 · ');
      const parsed2 = parseReportText(text2);
      if (parsed2.readings.length > 0 || text2.trim().length > text1.trim().length) {
        parsed = parsed2;
      }
    }

    if (typeof img.close === 'function') {
      try { img.close(); } catch (_) {}
    }

    onProgress?.('Parsing laboratory readings…', 97);
    return { ...parsed, method: 'image_ocr' };
  }

  async function extractFromFile(file, onProgress) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) return extractFromPdf(file, onProgress);
    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|heic|heif)$/i.test(file.name)) {
      return extractFromImage(file, onProgress);
    }
    throw new Error('Please upload a PDF or image file (JPG, PNG, WEBP).');
  }

  function generateSampleReportBlob() {
    const c = document.createElement('canvas');
    c.width = 960;
    c.height = 680;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.fillStyle = '#0f4c46';
    ctx.fillRect(0, 0, c.width, 82);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('METROPOLIS DIAGNOSTICS', 44, 48);
    ctx.font = '16px Arial, sans-serif';
    ctx.fillText('Sample Follow-Up Laboratory Report (Demo Scan)', 44, 70);

    ctx.fillStyle = '#1d2935';
    ctx.font = '17px Arial, sans-serif';
    ctx.fillText('Patient: Sample Patient', 44, 126);
    ctx.fillText('Collection Date: 20 Dec 2026', 600, 126);
    ctx.fillText('Sample Type: Blood & Urine', 44, 154);

    ctx.strokeStyle = '#cbd5df';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, 178);
    ctx.lineTo(916, 178);
    ctx.stroke();

    ctx.font = 'bold 17px monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText('TEST NAME                     RESULT    UNIT      REF RANGE', 44, 212);

    const rows = [
      'Haemoglobin (Hb)              132       g/L       120 - 155',
      'Serum Ferritin                41.2      ng/mL     15.0 - 150.0',
      'Vitamin B12 (Cobalamin)       268       pg/mL     200 - 900',
      'Vitamin D (25-OH)             39.5      ng/mL     30.0 - 100.0',
      'TSH                           2.15      mIU/L     0.40 - 4.00',
      'Fasting Blood Glucose         88        mg/dL     70 - 99',
      'LDL Cholesterol               92        mg/dL     < 100',
      'Urine Protein                 Negative            Negative',
      'Urine Ketones                 Negative            Negative'
    ];

    ctx.font = '18px monospace';
    ctx.fillStyle = '#0f172a';
    rows.forEach((line, i) => {
      ctx.fillText(line, 44, 260 + i * 42);
    });

    return new Promise((resolve) => c.toBlob((blob) => resolve(blob), 'image/png'));
  }

  const SAMPLE_REPORT_TEXT = `METROPOLIS DIAGNOSTICS
Collection Date: 20 Dec 2026
Sample Type: Blood & Urine

Haemoglobin (Hb)              132       g/L       120 - 155
Serum Ferritin                41.2      ng/mL     15.0 - 150.0
Vitamin B12 (Cobalamin)       268       pg/mL     200 - 900
25-OH Vitamin D               39.5      ng/mL     30.0 - 100.0
TSH                           2.15      mIU/L     0.40 - 4.00
Fasting Blood Glucose         88        mg/dL     70 - 99
LDL Cholesterol               92        mg/dL     < 100
Urine Protein                 Negative            Negative
Urine Ketones                 Negative            Negative`;

  return {
    parseReportText,
    extractFromFile,
    extractPdfTextLightweight,
    generateSampleReportBlob,
    SAMPLE_REPORT_TEXT
  };
})();
