/**
 * LabInsight — Client-Side PDF Text Extraction, Image OCR (Tesseract.js),
 * Canvas Preprocessing & Deterministic Lab Report Parser.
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
    { match: /quest\s*diagnostics/i, name: 'Quest Diagnostics' },
    { match: /labcorp/i, name: 'LabCorp' }
  ];

  // Extended keyword patterns including minor OCR confusions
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

  const UNIT_RE = /(g\/d[lL]|g\/[lL]|mg\/d[lL]|ng\/m[lL]|pg\/m[lL]|pmol\/[lL]|nmol\/[lL]|mmol\/[lL]|m[lI1uµ]U\/[lL]|[µu]g\/[lL]|ug\/[lL]|[µu]IU\/m[lL]|uIU\/m[lL]|%)/;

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
    const raw = u.trim();
    const low = raw.toLowerCase();
    if (low === 'g/dl') return 'g/dL';
    if (low === 'g/l') return 'g/L';
    if (low === 'mg/dl') return 'mg/dL';
    if (low === 'ng/ml') return 'ng/mL';
    if (low === 'pg/ml') return 'pg/mL';
    if (low === 'pmol/l') return 'pmol/L';
    if (low === 'nmol/l') return 'nmol/L';
    if (low === 'mmol/l') return 'mmol/L';
    if (low === 'ug/l' || low === 'µg/l') return 'µg/L';
    if (low === 'miu/l' || low === 'mlu/l' || low === 'm1u/l') return 'mIU/L';
    if (low === 'uiu/ml' || low === 'µiu/ml') return 'µIU/mL';
    return raw;
  }

  function parseDate(text) {
    // Prefer lines mentioning collection / sample / report date
    const lines = text.split(/\r?\n/);
    const orderedLines = [
      ...lines.filter((l) => /collect|sample|report\s*date|dated|reg\.?\s*date/i.test(l)),
      ...lines
    ];

    for (const line of orderedLines) {
      // ISO: 2026-12-20
      let m = line.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
      if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;

      // DD MMM YYYY (e.g., 14 Jan 2026 or 14-Dec-2026)
      m = line.match(/\b(0?[1-9]|[12]\d|3[01])[\s,/-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s,/-]+(20\d{2})\b/i);
      if (m) {
        const mm = MONTH_MAP[m[2].toLowerCase()];
        if (mm) return `${m[3]}-${mm}-${String(m[1]).padStart(2, '0')}`;
      }

      // MMM DD, YYYY
      m = line.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s]+(0?[1-9]|[12]\d|3[01])[\s,]+(20\d{2})\b/i);
      if (m) {
        const mm = MONTH_MAP[m[1].toLowerCase()];
        if (mm) return `${m[3]}-${mm}-${String(m[2]).padStart(2, '0')}`;
      }

      // DD/MM/YYYY or DD-MM-YYYY (common in India)
      m = line.match(/\b(0?[1-9]|[12]\d|3[01])[/.-](0?[1-9]|1[0-2])[/.-](20\d{2})\b/);
      if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    }
    return null;
  }

  function detectLab(text) {
    for (const item of KNOWN_LABS) {
      if (item.match.test(text)) return item.name;
    }
    const headerLines = text.split(/\r?\n/).slice(0, 8);
    for (const line of headerLines) {
      const clean = line.trim();
      if (/laboratory|diagnostics|pathology|hospital|clinic|medical\s+lab/i.test(clean) && clean.length < 64) {
        return clean.replace(/[^a-zA-Z0-9\s.&()-]/g, '').trim();
      }
    }
    return null;
  }

  function extractReferenceText(remainder) {
    // Matches "12.0 - 15.5", "200–900", "< 100", "<100 mg/dL", "(Ref: 15-150)"
    let m = remainder.match(/\b(\d+(?:\.\d+)?\s*[–-]\s*\d+(?:\.\d+)?)\b/);
    if (m) return m[1].replace(/\s+/g, '');
    m = remainder.match(/([<>≤≥]\s*\d+(?:\.\d+)?)/);
    if (m) return m[1].replace(/\s+/g, '');
    if (/\bnegative\b/i.test(remainder)) return 'Negative';
    return '';
  }

  function parseQualitativeValue(remainder) {
    for (const q of QUAL_NORMALIZE) {
      const m = remainder.match(q.re);
      if (m) {
        if (q.text) return q.text;
        return (m[1] || m[2] || m[0]).replace(/\s+/g, '');
      }
    }
    return null;
  }

  function parseQuantitativeLine(remainder) {
    // Avoid grabbing leading "25" in "25-OH" or "12" in "B12" since remainder starts AFTER the biomarker match
    // Strip optional colon, equals, commas
    const cleaned = remainder.replace(/^[\s:().,\-–]+(?:total|direct|serum|whole\s*blood|ultrasensitive)?[\s:().,\-–]*/i, ' ').trim();
    const numMatch = cleaned.match(/(\d+(?:\.\d+)?)/);
    if (!numMatch) return null;

    const valStr = numMatch[1];
    const numVal = Number(valStr);
    if (isNaN(numVal)) return null;

    const afterNum = cleaned.slice(numMatch.index + valStr.length);
    const unitMatch = afterNum.match(UNIT_RE);
    const unit = unitMatch ? normalizeUnitToken(unitMatch[1]) : '';
    const refText = extractReferenceText(afterNum);

    return { value: valStr, unit, refText };
  }

  /**
   * Main parser: converts raw OCR / PDF text into structured LabInsight report data.
   */
  function parseReportText(rawText) {
    const text = String(rawText || '').replace(/\u00a0/g, ' ');
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    const detectedDate = parseDate(text);
    const detectedLab = detectLab(text);

    const extracted = [];
    const seenIds = new Set();

    // Track whether we are inside a urine section for ambiguous labels like "Protein" / "Ketones" / "Glucose"
    let inUrineSection = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (/\burin(?:e|alysis)\s*(?:routine|examination|report|analysis|microscopy)?\b/i.test(line) && line.length < 48) {
        inUrineSection = true;
      } else if (/\b(?:haematology|hematology|cbc|complete\s+blood|lipid\s+profile|thyroid|vitamin|iron\s+studies|biochemistry)\b/i.test(line)) {
        inUrineSection = false;
      }

      // Skip obvious header/address/phone/patient lines
      if (/\b(?:patient\s*name|age\s*\/\s*sex|phone|mobile|email|address|referred\s*by|doctor|dr\.|uhid|mrn|barcode|page\s+\d)\b/i.test(line)) {
        continue;
      }

      let matchedPattern = null;
      let matchObj = null;

      for (const pat of BIOMARKER_PATTERNS) {
        const m = line.match(pat.re);
        if (m) {
          // Guard against "Blood" matching plain headers without urine context
          if (pat.id === 'urine_blood' && !/ur[il1]ne|rbc|occult|negative|trace|absent|\+/i.test(line) && !inUrineSection) {
            continue;
          }
          // Guard against "Glucose" matching urine line when already labeled urine
          if (pat.id === 'haemoglobin' && /a1c|hba1c|glycated/i.test(line)) {
            continue;
          }
          matchedPattern = pat;
          matchObj = m;
          break;
        }
      }

      // Handle short qualitative lines inside a Urine section (e.g., "Protein     Negative")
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

      if (!matchedPattern || seenIds.has(matchedPattern.id)) continue;

      const bm = DATA.BIOMARKERS[matchedPattern.id];
      if (!bm) continue;

      let remainder = line.slice(matchObj.index + matchObj[0].length);
      // If value wrapped to the next OCR line, append it lightly
      if (remainder.trim().length < 2 && i + 1 < lines.length) {
        remainder = lines[i + 1];
      }

      const rawLabel = matchObj[0].trim();

      if (bm.type === 'qualitative') {
        const qVal = parseQualitativeValue(remainder);
        if (!qVal) continue;
        extracted.push({
          biomarkerId: bm.id,
          name: bm.name,
          rawName: rawLabel,
          value: qVal,
          unit: '',
          ref: bm.refText,
          confidence: /negat|trace|nil|absent|\+/i.test(remainder) ? 'high' : 'medium',
          sourceLine: line
        });
        seenIds.add(bm.id);
      } else {
        const parsed = parseQuantitativeLine(remainder);
        if (!parsed) continue;
        const unit = parsed.unit || bm.canonicalUnit;
        const hasExplicitUnit = Boolean(parsed.unit);
        const ref = parsed.refText || bm.refText;
        extracted.push({
          biomarkerId: bm.id,
          name: bm.name,
          rawName: rawLabel,
          value: parsed.value,
          unit,
          ref,
          confidence: hasExplicitUnit ? 'high' : 'medium',
          sourceLine: line
        });
        seenIds.add(bm.id);
      }
    }

    const hasBlood = extracted.some((e) => DATA.BIOMARKERS[e.biomarkerId]?.sampleType === 'Blood');
    const hasUrine = extracted.some((e) => DATA.BIOMARKERS[e.biomarkerId]?.sampleType === 'Urine');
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
   * Preprocess an image on an offscreen canvas (grayscale + contrast boost + upscale)
   * to improve OCR accuracy on smartphone photos of paper lab reports.
   */
  function preprocessImageForOcr(source) {
    const canvas = document.createElement('canvas');
    const w = source.naturalWidth || source.width;
    const h = source.naturalHeight || source.height;
    const scale = w < 1200 ? Math.min(2, 1600 / Math.max(w, 1)) : 1;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);

    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const contrast = 1.28;
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      let v = (gray - 128) * contrast + 132;
      if (v < 0) v = 0;
      if (v > 255) v = 255;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  /**
   * Dynamically load an external script once (for PDF.js / Tesseract.js in standalone site).
   */
  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Could not load library: ${src}`));
      document.head.appendChild(s);
    });
  }

  /**
   * Pure-JS fallback for digital PDFs when PDF.js CDN is unavailable.
   * Extracts readable text operators from uncompressed or FlateDecode streams.
   */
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
        } catch (_) {
          // keep rawStr if uncompressed or different filter
        }
      }
      // Collect PDF text strings inside (...) Tj or [...] TJ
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

  async function extractFromPdf(file, onProgress) {
    onProgress?.('Reading PDF document…', 12);
    const arrayBuffer = await file.arrayBuffer();

    // Try PDF.js first for accurate layout-preserving line extraction
    try {
      await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
      const pdfjsLib = window.pdfjsLib;
      if (pdfjsLib) {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const maxPages = Math.min(pdf.numPages, 4);
        const pageTexts = [];

        for (let p = 1; p <= maxPages; p++) {
          onProgress?.(`Extracting text from page ${p} of ${maxPages}…`, 20 + Math.round((p / maxPages) * 35));
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();

          // Reconstruct visual lines by Y coordinate so table columns stay together
          const rows = new Map();
          for (const item of content.items) {
            const y = Math.round(item.transform[5] / 4) * 4;
            if (!rows.has(y)) rows.set(y, []);
            rows.get(y).push({ x: item.transform[4], str: item.str });
          }
          const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
          const lines = sortedY.map((y) =>
            rows.get(y)
              .sort((a, b) => a.x - b.x)
              .map((c) => c.str)
              .join('  ')
          );
          pageTexts.push(lines.join('\n'));
        }

        const combined = pageTexts.join('\n\n').trim();
        if (combined.replace(/\s+/g, '').length > 40) {
          onProgress?.('Parsing laboratory readings…', 92);
          return { ...parseReportText(combined), method: 'pdf_text' };
        }

        // Scanned PDF (image-only): render pages and run Tesseract.js OCR
        onProgress?.('Scanned PDF detected — preparing OCR…', 50);
        const ocrTexts = [];
        for (let p = 1; p <= Math.min(pdf.numPages, 2); p++) {
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          canvas.width = vp.width;
          canvas.height = vp.height;
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
          const processed = preprocessImageForOcr(canvas);
          const txt = await runTesseract(processed, (msg, pct) => {
            onProgress?.(`OCR page ${p}: ${msg}`, 50 + Math.round((pct / 100) * 42));
          });
          ocrTexts.push(txt);
        }
        onProgress?.('Parsing extracted OCR text…', 96);
        return { ...parseReportText(ocrTexts.join('\n')), method: 'pdf_ocr' };
      }
    } catch (err) {
      console.warn('PDF.js path unavailable, trying lightweight PDF decoder:', err);
    }

    onProgress?.('Extracting PDF text locally…', 45);
    const lightText = await extractPdfTextLightweight(arrayBuffer);
    if (lightText.trim().length > 20) {
      onProgress?.('Parsing extracted text…', 90);
      return { ...parseReportText(lightText), method: 'pdf_lite' };
    }
    throw new Error('Could not extract embedded text from this PDF offline. Try pasting the report text or connecting online for scanned-PDF OCR.');
  }

  async function runTesseract(canvasOrFile, onProgress) {
    await loadScriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    if (!window.Tesseract) throw new Error('Tesseract OCR engine could not be loaded.');

    const res = await window.Tesseract.recognize(canvasOrFile, 'eng', {
      logger: (m) => {
        if (m.status) {
          const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : 0;
          const pretty =
            m.status === 'loading tesseract core' ? 'Loading OCR engine…' :
            m.status === 'initializing tesseract' ? 'Initializing engine…' :
            m.status === 'loading language traineddata' ? 'Downloading English OCR model…' :
            m.status === 'recognizing text' ? `Recognizing text (${pct}%)…` : m.status;
          onProgress?.(pretty, pct);
        }
      }
    });
    return res?.data?.text || '';
  }

  async function extractFromImage(file, onProgress) {
    onProgress?.('Preparing image for OCR…', 10);
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not read image file.'));
        el.src = imgUrl;
      });
      const processed = preprocessImageForOcr(img);
      const text = await runTesseract(processed, (msg, pct) => {
        onProgress?.(msg, 12 + Math.round((pct / 100) * 80));
      });
      onProgress?.('Parsing laboratory readings…', 96);
      return { ...parseReportText(text), method: 'image_ocr' };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  async function extractFromFile(file, onProgress) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) return extractFromPdf(file, onProgress);
    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)) {
      return extractFromImage(file, onProgress);
    }
    throw new Error('Please upload a PDF or image file (JPG, PNG, WEBP).');
  }

  /**
   * Generates a realistic sample scanned lab report PNG image (via canvas) so users
   * can test real end-to-end photo OCR extraction with a single click.
   */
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
    ctx.fillText('Patient: Priya Nair', 44, 126);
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
