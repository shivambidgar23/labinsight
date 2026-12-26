/**
 * LabInsight — Canonical Biomarker Registry, Alias Matcher, Unit Validator,
 * Rule-Based Recommendation Engine & Demo Longitudinal Dataset.
 *
 * Educational aid only: does not diagnose diseases or prescribe dosages.
 */

window.LABINSIGHT_DATA = (function () {
  const BIOMARKERS = {
    haemoglobin: {
      id: 'haemoglobin',
      name: 'Haemoglobin',
      shortName: 'Hb',
      category: 'Blood · Haematology',
      sampleType: 'Blood',
      type: 'quantitative',
      canonicalUnit: 'g/dL',
      refLow: 12.0,
      refHigh: 15.5,
      refText: '12.0–15.5 g/dL',
      aliases: ['haemoglobin', 'hemoglobin', 'hb', 'hgb', 'blood hb', 'haemoglobin (hb)'],
      conversions: {
        'g/dL': (v) => v,
        'g/L': (v) => +(v / 10).toFixed(2),
        'mmol/L': (v) => +(v * 1.6114).toFixed(2)
      },
      summary: 'Iron-rich protein in red blood cells that transports oxygen from the lungs throughout the body.'
    },
    ferritin: {
      id: 'ferritin',
      name: 'Ferritin',
      shortName: 'Ferritin',
      category: 'Blood · Iron Studies',
      sampleType: 'Blood',
      type: 'quantitative',
      canonicalUnit: 'ng/mL',
      refLow: 15.0,
      refHigh: 150.0,
      refText: '15.0–150.0 ng/mL',
      aliases: ['ferritin', 'serum ferritin', 's. ferritin', 's ferritin', 'fer'],
      conversions: {
        'ng/mL': (v) => v,
        'µg/L': (v) => v,
        'ug/L': (v) => v
      },
      summary: 'Reflects the body’s stored iron reserves; often drops before haemoglobin falls below range.'
    },
    vitamin_b12: {
      id: 'vitamin_b12',
      name: 'Vitamin B12',
      shortName: 'Vit B12',
      category: 'Blood · Vitamins',
      sampleType: 'Blood',
      type: 'quantitative',
      canonicalUnit: 'pg/mL',
      refLow: 200,
      refHigh: 900,
      refText: '200–900 pg/mL',
      aliases: ['vitamin b12', 'vit b12', 'b12', 'cobalamin', 'cyanocobalamin', 'serum b12', 's. vitamin b12'],
      conversions: {
        'pg/mL': (v) => v,
        'ng/L': (v) => v,
        'pmol/L': (v) => +(v / 0.7378).toFixed(1)
      },
      summary: 'Essential water-soluble vitamin supporting nerve function, DNA synthesis and healthy red blood cells.'
    },
    vitamin_d: {
      id: 'vitamin_d',
      name: 'Vitamin D (25-OH)',
      shortName: 'Vit D',
      category: 'Blood · Vitamins',
      sampleType: 'Blood',
      type: 'quantitative',
      canonicalUnit: 'ng/mL',
      refLow: 30.0,
      refHigh: 100.0,
      refText: '30.0–100.0 ng/mL',
      aliases: ['vitamin d', 'vit d', '25-oh vitamin d', 'vitamin d (25-oh)', '25-oh vit d', '25-hydroxyvitamin d', 'cholecalciferol'],
      conversions: {
        'ng/mL': (v) => v,
        'nmol/L': (v) => +(v / 2.496).toFixed(1)
      },
      summary: 'Fat-soluble nutrient important for bone mineralization, immune balance and muscle health.'
    },
    tsh: {
      id: 'tsh',
      name: 'TSH',
      shortName: 'TSH',
      category: 'Blood · Thyroid',
      sampleType: 'Blood',
      type: 'quantitative',
      canonicalUnit: 'mIU/L',
      refLow: 0.4,
      refHigh: 4.0,
      refText: '0.40–4.00 mIU/L',
      aliases: ['tsh', 'thyroid stimulating hormone', 's. tsh', 'serum tsh', 'thyrotropin'],
      conversions: {
        'mIU/L': (v) => v,
        'µIU/mL': (v) => v,
        'uIU/mL': (v) => v
      },
      summary: 'Pituitary hormone that signals the thyroid gland to regulate metabolic rate.'
    },
    fasting_glucose: {
      id: 'fasting_glucose',
      name: 'Fasting Blood Glucose',
      shortName: 'FBS',
      category: 'Blood · Metabolic',
      sampleType: 'Blood',
      type: 'quantitative',
      canonicalUnit: 'mg/dL',
      refLow: 70,
      refHigh: 99,
      refText: '70–99 mg/dL',
      aliases: ['fasting blood glucose', 'fasting glucose', 'fbs', 'fpg', 'blood sugar fasting', 'glucose fasting'],
      conversions: {
        'mg/dL': (v) => v,
        'mmol/L': (v) => +(v * 18.0182).toFixed(1)
      },
      summary: 'Blood sugar level measured after an overnight fast of at least 8 hours.'
    },
    ldl: {
      id: 'ldl',
      name: 'LDL Cholesterol',
      shortName: 'LDL',
      category: 'Blood · Lipids',
      sampleType: 'Blood',
      type: 'quantitative',
      canonicalUnit: 'mg/dL',
      refLow: null,
      refHigh: 100,
      refText: '<100 mg/dL',
      aliases: ['ldl', 'ldl cholesterol', 'ldl-c', 'low density lipoprotein', 'bad cholesterol'],
      conversions: {
        'mg/dL': (v) => v,
        'mmol/L': (v) => +(v * 38.67).toFixed(1)
      },
      summary: 'Low-density lipoprotein cholesterol; lower values generally align with reduced long-term cardiovascular risk.'
    },
    urine_protein: {
      id: 'urine_protein',
      name: 'Urine Protein',
      shortName: 'U. Protein',
      category: 'Urine · Routine',
      sampleType: 'Urine',
      type: 'qualitative',
      canonicalUnit: '',
      refText: 'Negative',
      normalValues: ['negative', 'nil', 'absent', 'none'],
      aliases: ['urine protein', 'u. protein', 'protein (urine)', 'albumin urine', 'urinary protein'],
      conversions: {},
      summary: 'Dipstick screening for protein in urine. Qualitative wording is preserved exactly as printed on the report.'
    },
    urine_glucose: {
      id: 'urine_glucose',
      name: 'Urine Glucose',
      shortName: 'U. Glucose',
      category: 'Urine · Routine',
      sampleType: 'Urine',
      type: 'qualitative',
      canonicalUnit: '',
      refText: 'Negative',
      normalValues: ['negative', 'nil', 'absent', 'none'],
      aliases: ['urine glucose', 'u. glucose', 'glucose (urine)', 'urine sugar'],
      conversions: {},
      summary: 'Qualitative dipstick test checking for glucose in urine.'
    },
    urine_blood: {
      id: 'urine_blood',
      name: 'Urine Blood / RBC',
      shortName: 'U. Blood',
      category: 'Urine · Routine',
      sampleType: 'Urine',
      type: 'qualitative',
      canonicalUnit: '',
      refText: 'Negative',
      normalValues: ['negative', 'nil', 'absent', 'none'],
      aliases: ['urine blood', 'urine blood / rbc', 'u. blood', 'urine rbc', 'occult blood urine', 'haematuria screen'],
      conversions: {},
      summary: 'Qualitative screen for trace or visible red blood cells in a urine sample.'
    },
    urine_ketones: {
      id: 'urine_ketones',
      name: 'Urine Ketones',
      shortName: 'U. Ketones',
      category: 'Urine · Routine',
      sampleType: 'Urine',
      type: 'qualitative',
      canonicalUnit: '',
      refText: 'Negative',
      normalValues: ['negative', 'nil', 'absent', 'none'],
      aliases: ['urine ketones', 'u. ketones', 'ketones (urine)', 'ketone bodies'],
      conversions: {},
      summary: 'Checks for ketones in urine; trace findings can occur with fasting, dehydration or low-carbohydrate intake.'
    }
  };

  // Alias lookup helper
  function resolveBiomarker(rawName) {
    if (!rawName) return null;
    const cleaned = rawName.trim().toLowerCase().replace(/\s+/g, ' ');
    for (const key of Object.keys(BIOMARKERS)) {
      const bm = BIOMARKERS[key];
      if (bm.name.toLowerCase() === cleaned || bm.aliases.includes(cleaned)) {
        return { biomarker: bm, matchedAlias: rawName.trim(), isExact: bm.name.toLowerCase() === cleaned };
      }
    }
    // Partial safe containment check for obvious matches
    for (const key of Object.keys(BIOMARKERS)) {
      const bm = BIOMARKERS[key];
      for (const alias of bm.aliases) {
        if (alias.length >= 3 && (cleaned === alias || cleaned.replace(/[._-]/g, ' ').trim() === alias)) {
          return { biomarker: bm, matchedAlias: rawName.trim(), isExact: false };
        }
      }
    }
    return null;
  }

  // Unit compatibility validator & safe converter
  function verifyUnit(biomarkerId, inputValue, inputUnit) {
    const bm = BIOMARKERS[biomarkerId];
    if (!bm) {
      return { status: 'unknown', compatible: true, message: 'Custom biomarker — no prior unit rule registered.' };
    }
    const trimmedVal = String(inputValue).trim();
    const isNumeric = trimmedVal !== '' && !isNaN(Number(trimmedVal));

    if (bm.type === 'qualitative') {
      if (isNumeric) {
        return {
          status: 'incompatible',
          compatible: false,
          message: `Expected qualitative text (e.g., "Negative", "Trace", "1+") for ${bm.name}, not a numeric value.`
        };
      }
      return { status: 'ok', compatible: true, normalizedValue: trimmedVal, normalizedUnit: '' };
    }

    if (!isNumeric) {
      return {
        status: 'incompatible',
        compatible: false,
        message: `Expected a numeric result for ${bm.name} (${bm.canonicalUnit}), not text ("${trimmedVal}").`
      };
    }

    const numVal = Number(trimmedVal);
    const u = (inputUnit || '').trim();
    if (!u || u.toLowerCase() === bm.canonicalUnit.toLowerCase()) {
      return { status: 'ok', compatible: true, normalizedValue: numVal, normalizedUnit: bm.canonicalUnit };
    }

    const matchKey = Object.keys(bm.conversions).find((k) => k.toLowerCase() === u.toLowerCase());
    if (matchKey) {
      const converted = bm.conversions[matchKey](numVal);
      return {
        status: 'convertible',
        compatible: true,
        originalValue: numVal,
        originalUnit: u,
        normalizedValue: converted,
        normalizedUnit: bm.canonicalUnit,
        message: `Unit mismatch detected (${u} vs canonical ${bm.canonicalUnit}). Safe conversion available: ${numVal} ${u} = ${converted} ${bm.canonicalUnit}.`
      };
    }

    return {
      status: 'incompatible',
      compatible: false,
      message: `Incompatible unit "${u}" for ${bm.name} (stored in ${bm.canonicalUnit}). Comparison paused to prevent misleading trends.`
    };
  }

  // Rule-based recommendation engine with reliable medical references
  const RECOMMENDATIONS = {
    ferritin_low: {
      biomarkerId: 'ferritin',
      trigger: 'Low / Unresolved Low',
      severity: 'attention',
      title: 'Low Ferritin (Reduced Iron Stores)',
      explanation:
        'Ferritin reflects stored iron. A value below the laboratory reference range can indicate depleted iron reserves even if haemoglobin has later returned to the normal range. Because no follow-up ferritin test appears in recent uploaded reports, whether iron stores have recovered remains unverified.',
      dietary: [
        'Plant iron sources: spinach, amaranth (rajgira), lentils (masoor/moong dal), chickpeas, tofu, pumpkin seeds and roasted sesame.',
        'Pair non-heme iron with vitamin C–rich foods (amla, lemon juice, guava, bell peppers, oranges) to support absorption.',
        'Where culturally appropriate, lean meats, fish or eggs provide readily absorbed heme iron.'
      ],
      precautions: [
        'Avoid tea, coffee or calcium-rich drinks immediately around iron-rich meals, as polyphenols and calcium reduce absorption.',
        'Do not start or adjust iron supplements without medical guidance — excess iron can be harmful.',
        'Note any recent blood donations, heavy periods or gastrointestinal symptoms to share with your clinician.'
      ],
      questions: [
        'Should a repeat serum ferritin and complete iron panel (iron, TIBC, transferrin saturation) be ordered now that haemoglobin is in range?',
        'Is my dietary iron intake sufficient, or do you recommend evaluating for underlying causes of low iron stores?'
      ],
      references: [
        { label: 'WHO — Serum Ferritin Concentrations for Assessing Iron Status', url: 'https://www.who.int/publications/i/item/9789240000124' },
        { label: 'NIH Office of Dietary Supplements — Iron Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/Iron-Consumer/' },
        { label: 'MedlinePlus — Ferritin Blood Test', url: 'https://medlineplus.gov/lab-tests/ferritin-blood-test/' }
      ]
    },
    vitamin_b12_trend: {
      biomarkerId: 'vitamin_b12',
      trigger: '4-Point Downward Trend (Within Range)',
      severity: 'watch',
      title: 'Gradually Declining Vitamin B12',
      explanation:
        'Each result remains technically inside the 200–900 pg/mL laboratory reference range, yet your measurements fell consistently across four consecutive tests (238 → 226 → 213 → 204 pg/mL, −14.3% overall). Values approaching the lower cut-off may warrant discussion, especially with dietary changes such as reduced dairy.',
      dietary: [
        'Dairy options: milk, curd/yogurt, paneer and fortified plant-based milks.',
        'Eggs, fish and lean poultry if included in your diet.',
        'Fortified breakfast cereals or nutritional yeast for predominantly vegetarian or vegan diets.'
      ],
      precautions: [
        'Avoid self-prescribing high-dose injections or megadoses before consulting a clinician.',
        'Some medications (such as long-term metformin or acid-suppressing drugs) can affect B12 absorption — bring your medication list.'
      ],
      questions: [
        'Given the steady downward trend toward 200 pg/mL, should we check active B12 (holotranscobalamin), MMA or homocysteine?',
        'Could my reduced dairy intake explain this decline, and when should I retest Vitamin B12?'
      ],
      references: [
        { label: 'NIH Office of Dietary Supplements — Vitamin B12', url: 'https://ods.od.nih.gov/factsheets/VitaminB12-Consumer/' },
        { label: 'NICE — Vitamin B12 Deficiency Guidance (NG239)', url: 'https://www.nice.org.uk/guidance/ng239' },
        { label: 'ICMR-NIN — Dietary Guidelines for Indians (2024)', url: 'https://www.nin.res.in/' }
      ]
    },
    haemoglobin_low: {
      biomarkerId: 'haemoglobin',
      trigger: 'Previous Low · Now Normal',
      severity: 'resolved',
      title: 'Haemoglobin Recovery Check',
      explanation:
        'Your haemoglobin moved from 11.6 g/dL (below range in Jan 2026) to 12.8 g/dL (within range in Oct 2026). While encouraging, normal haemoglobin alone does not confirm that stored iron (ferritin) or vitamin B12 reserves are fully replenished.',
      dietary: [
        'Maintain a balanced intake of iron, folate (leafy greens, beans), vitamin B12 and adequate protein.',
        'Keep pairing plant-based iron with fresh citrus or bell peppers.'
      ],
      precautions: [
        'Report any persistent fatigue, dizziness, breathlessness or pale skin even if haemoglobin falls within standard range.'
      ],
      questions: [
        'Now that my haemoglobin has steadily improved to 12.8 g/dL, what target range and retesting interval fit me best?'
      ],
      references: [
        { label: 'WHO — Haemoglobin Cutoffs to Define Anaemia', url: 'https://www.who.int/publications/i/item/9789240088542' },
        { label: 'MedlinePlus — Hemoglobin Test', url: 'https://medlineplus.gov/lab-tests/hemoglobin-test/' }
      ]
    },
    vitamin_d_resolved: {
      biomarkerId: 'vitamin_d',
      trigger: 'Resolved Within Range',
      severity: 'resolved',
      title: 'Vitamin D Returned Within Range',
      explanation:
        'Your 25-OH Vitamin D increased from 18.2 ng/mL (Jan 2026) to 37.4 ng/mL (Oct 2026), returning within the 30.0–100.0 ng/mL reference range following your logged physician-guided supplementation course.',
      dietary: [
        'Safe sunlight exposure as advised for your skin type and climate.',
        'Dietary sources such as fortified milk/oils, eggs, fatty fish and UV-exposed mushrooms.'
      ],
      precautions: [
        'Because Vitamin D is fat-soluble, avoid continuing high-dose supplements indefinitely without periodic review.'
      ],
      questions: [
        'After completing my Vitamin D3 course, what maintenance plan and next testing date do you recommend?'
      ],
      references: [
        { label: 'NIH Office of Dietary Supplements — Vitamin D', url: 'https://ods.od.nih.gov/factsheets/VitaminD-Consumer/' },
        { label: 'MedlinePlus — Vitamin D Test', url: 'https://medlineplus.gov/lab-tests/vitamin-d-test/' }
      ]
    },
    urine_ketones_trace: {
      biomarkerId: 'urine_ketones',
      trigger: 'Qualitative Finding: "Trace"',
      severity: 'watch',
      title: 'Urine Ketones Reported as "Trace"',
      explanation:
        'Qualitative dipstick wording is preserved verbatim as "Trace" rather than converted to a number. A trace ketone result can commonly appear after overnight fasting before blood draw, mild dehydration, prolonged exercise or low carbohydrate intake.',
      dietary: [
        'Hydrate adequately with water before routine follow-up urine tests (unless instructed otherwise).',
        'Avoid prolonged skipping of meals prior to non-fasting samples.'
      ],
      precautions: [
        'Seek timely medical evaluation if trace or higher ketones occur alongside excessive thirst, frequent urination, nausea, abdominal pain or elevated blood glucose.'
      ],
      questions: [
        'Could overnight fasting before my annual lab draw explain the trace urine ketones, especially with fasting glucose at 87 mg/dL?',
        'Would a repeat routine urinalysis on a hydrated sample be worthwhile?'
      ],
      references: [
        { label: 'MedlinePlus — Ketones in Urine', url: 'https://medlineplus.gov/lab-tests/ketones-in-urine/' }
      ]
    },
    ldl_resolved: {
      biomarkerId: 'ldl',
      trigger: 'Resolved Below 100 mg/dL',
      severity: 'resolved',
      title: 'LDL Cholesterol Downward Improvement',
      explanation:
        'Your LDL cholesterol declined steadily across four tests (118 → 109 → 101 → 95 mg/dL), moving from above range into the <100 mg/dL reference window alongside logged dietary and walking changes.',
      dietary: [
        'Continue emphasizing soluble fibre (oats, barley, beans, flaxseed, apples) and unsaturated fats (nuts, olive/mustard oil).',
        'Keep limiting deep-fried foods, trans fats and high-saturated-fat snacks.'
      ],
      precautions: [
        'Individual cardiovascular lipid targets vary based on age, blood pressure, family history and other factors — lab ranges are general guides.'
      ],
      questions: [
        'Is an LDL level of 95 mg/dL appropriate for my overall health profile, and should we check ApoB or a full lipid panel next year?'
      ],
      references: [
        { label: 'MedlinePlus — LDL: The "Bad" Cholesterol', url: 'https://medlineplus.gov/ldlthebadcholesterol.html' }
      ]
    }
  };

  // Realistic 4-report longitudinal dataset
  const INITIAL_REPORTS = [
    {
      id: 'RPT-2026-01',
      date: '2026-01-14',
      displayDate: '14 Jan 2026',
      lab: 'Metropolis Diagnostics',
      sampleType: 'Blood & Urine',
      fileName: 'jan_2026_metropolis_cbc_urine.pdf',
      fileSize: '428 KB',
      interventionNote: 'Baseline routine checkup. No supplements or structured dietary changes reported.',
      interventions: [],
      results: [
        { biomarkerId: 'haemoglobin', rawName: 'Hgb', value: 11.6, unit: 'g/dL', refLow: 12.0, refHigh: 15.5, refText: '12.0–15.5 g/dL' },
        { biomarkerId: 'ferritin', rawName: 'S. Ferritin', value: 11.4, unit: 'ng/mL', refLow: 15.0, refHigh: 150.0, refText: '15.0–150.0 ng/mL' },
        { biomarkerId: 'vitamin_b12', rawName: 'Vit B12', value: 238, unit: 'pg/mL', refLow: 200, refHigh: 900, refText: '200–900 pg/mL' },
        { biomarkerId: 'vitamin_d', rawName: '25-OH Vit D', value: 18.2, unit: 'ng/mL', refLow: 30.0, refHigh: 100.0, refText: '30.0–100.0 ng/mL' },
        { biomarkerId: 'tsh', rawName: 'TSH', value: 2.1, unit: 'mIU/L', refLow: 0.4, refHigh: 4.0, refText: '0.40–4.00 mIU/L' },
        { biomarkerId: 'fasting_glucose', rawName: 'FBS', value: 94, unit: 'mg/dL', refLow: 70, refHigh: 99, refText: '70–99 mg/dL' },
        { biomarkerId: 'ldl', rawName: 'LDL-C', value: 118, unit: 'mg/dL', refLow: null, refHigh: 100, refText: '<100 mg/dL' },
        { biomarkerId: 'urine_protein', rawName: 'Urine Protein', value: 'Negative', unit: '', refText: 'Negative' },
        { biomarkerId: 'urine_glucose', rawName: 'Urine Glucose', value: 'Negative', unit: '', refText: 'Negative' },
        { biomarkerId: 'urine_ketones', rawName: 'Urine Ketones', value: 'Negative', unit: '', refText: 'Negative' },
        { biomarkerId: 'urine_blood', rawName: 'Urine Blood / RBC', value: 'Trace', unit: '', refText: 'Negative' }
      ]
    },
    {
      id: 'RPT-2026-04',
      date: '2026-04-18',
      displayDate: '18 Apr 2026',
      lab: 'Dr Lal PathLabs',
      sampleType: 'Blood',
      fileName: 'apr_2026_lalpath_followup.pdf',
      fileSize: '312 KB',
      interventionNote: 'Increased dietary iron (spinach, lentils with lemon), started physician-prescribed Vitamin D3 2000 IU daily, and reduced saturated fats.',
      interventions: ['Dietary iron + vitamin C pairing', 'Vitamin D3 2000 IU daily (prescribed)', 'Lower saturated fat intake'],
      results: [
        { biomarkerId: 'haemoglobin', rawName: 'Haemoglobin', value: 12.1, unit: 'g/dL', refLow: 12.0, refHigh: 15.5, refText: '12.0–15.5 g/dL' },
        { biomarkerId: 'vitamin_b12', rawName: 'Vitamin B12', value: 226, unit: 'pg/mL', refLow: 200, refHigh: 900, refText: '200–900 pg/mL' },
        { biomarkerId: 'vitamin_d', rawName: 'Vitamin D (25-OH)', value: 26.5, unit: 'ng/mL', refLow: 30.0, refHigh: 100.0, refText: '30.0–100.0 ng/mL' },
        { biomarkerId: 'tsh', rawName: 'Thyroid Stimulating Hormone', value: 2.18, unit: 'mIU/L', refLow: 0.4, refHigh: 4.0, refText: '0.40–4.00 mIU/L' },
        { biomarkerId: 'fasting_glucose', rawName: 'Fasting Blood Glucose', value: 92, unit: 'mg/dL', refLow: 70, refHigh: 99, refText: '70–99 mg/dL' },
        { biomarkerId: 'ldl', rawName: 'LDL Cholesterol', value: 109, unit: 'mg/dL', refLow: null, refHigh: 100, refText: '<100 mg/dL' }
      ]
    },
    {
      id: 'RPT-2026-07',
      date: '2026-07-22',
      displayDate: '22 Jul 2026',
      lab: 'Thyrocare Laboratories',
      sampleType: 'Blood & Urine',
      fileName: 'jul_2026_thyrocare_panel.pdf',
      fileSize: '395 KB',
      interventionNote: 'Continued Vitamin D3 2000 IU daily, added brisk morning walks 4×/week, shifted to vegetarian meals with fewer dairy portions.',
      interventions: ['Continued Vitamin D3 2000 IU', 'Brisk walking 4×/week', 'Vegetarian diet · less dairy'],
      results: [
        { biomarkerId: 'haemoglobin', rawName: 'Hemoglobin', value: 12.5, unit: 'g/dL', refLow: 12.0, refHigh: 15.5, refText: '12.0–15.5 g/dL' },
        { biomarkerId: 'vitamin_b12', rawName: 'Cobalamin', value: 213, unit: 'pg/mL', refLow: 200, refHigh: 900, refText: '200–900 pg/mL' },
        { biomarkerId: 'vitamin_d', rawName: '25-OH Vitamin D', value: 34.8, unit: 'ng/mL', refLow: 30.0, refHigh: 100.0, refText: '30.0–100.0 ng/mL' },
        { biomarkerId: 'tsh', rawName: 'S. TSH', value: 2.22, unit: 'mIU/L', refLow: 0.4, refHigh: 4.0, refText: '0.40–4.00 mIU/L' },
        { biomarkerId: 'fasting_glucose', rawName: 'Fasting Glucose', value: 89, unit: 'mg/dL', refLow: 70, refHigh: 99, refText: '70–99 mg/dL' },
        { biomarkerId: 'ldl', rawName: 'LDL', value: 101, unit: 'mg/dL', refLow: null, refHigh: 100, refText: '<100 mg/dL' },
        { biomarkerId: 'urine_protein', rawName: 'U. Protein', value: 'Negative', unit: '', refText: 'Negative' },
        { biomarkerId: 'urine_glucose', rawName: 'U. Glucose', value: 'Negative', unit: '', refText: 'Negative' },
        { biomarkerId: 'urine_blood', rawName: 'Urine RBC', value: 'Negative', unit: '', refText: 'Negative' }
      ]
    },
    {
      id: 'RPT-2026-10',
      date: '2026-10-19',
      displayDate: '19 Oct 2026',
      lab: 'Metropolis Diagnostics',
      sampleType: 'Blood & Urine',
      fileName: 'oct_2026_metropolis_annual.pdf',
      fileSize: '462 KB',
      interventionNote: 'Completed prescribed Vitamin D3 course; switched to maintenance sunlight exposure; kept regular walking; no B12 supplementation.',
      interventions: ['Completed Vitamin D3 course', 'Maintenance walking & fibre', 'No B12 supplement taken'],
      results: [
        { biomarkerId: 'haemoglobin', rawName: 'Hb', value: 12.8, unit: 'g/dL', refLow: 12.0, refHigh: 15.5, refText: '12.0–15.5 g/dL' },
        { biomarkerId: 'vitamin_b12', rawName: 'B12', value: 204, unit: 'pg/mL', refLow: 200, refHigh: 900, refText: '200–900 pg/mL' },
        { biomarkerId: 'vitamin_d', rawName: 'Vitamin D (25-OH)', value: 37.4, unit: 'ng/mL', refLow: 30.0, refHigh: 100.0, refText: '30.0–100.0 ng/mL' },
        { biomarkerId: 'tsh', rawName: 'TSH', value: 2.28, unit: 'mIU/L', refLow: 0.4, refHigh: 4.0, refText: '0.40–4.00 mIU/L' },
        { biomarkerId: 'fasting_glucose', rawName: 'Glucose Fasting', value: 87, unit: 'mg/dL', refLow: 70, refHigh: 99, refText: '70–99 mg/dL' },
        { biomarkerId: 'ldl', rawName: 'LDL Cholesterol', value: 95, unit: 'mg/dL', refLow: null, refHigh: 100, refText: '<100 mg/dL' },
        { biomarkerId: 'urine_protein', rawName: 'Urine Protein', value: 'Negative', unit: '', refText: 'Negative' },
        { biomarkerId: 'urine_glucose', rawName: 'Urine Glucose', value: 'Negative', unit: '', refText: 'Negative' },
        { biomarkerId: 'urine_ketones', rawName: 'Urine Ketones', value: 'Trace', unit: '', refText: 'Negative' }
      ]
    }
  ];

  const TECH_STACK = [
    { name: 'Python 3.12', role: 'Core Application & Alias/Unit Engine', desc: 'Deterministic matching of equivalent biomarker names, unit conversion safeguards and rule evaluation.' },
    { name: 'CustomTkinter', role: 'Desktop Graphical Interface', desc: 'Clean, modern cross-platform desktop UI designed for comfortable longitudinal reading.' },
    { name: 'SQLite', role: 'Local Privacy-First Database', desc: 'All laboratory records, interventions and report file links stay encrypted/local on the user’s computer.' },
    { name: 'Pandas & NumPy', role: 'Numerical & Trend Analysis', desc: 'Personal baseline statistics, monotonic decline detection and pre/post intervention delta calculations.' },
    { name: 'Matplotlib', role: 'Historical Visualization', desc: 'Time-series biomarker charts with laboratory reference bands and intervention event markers.' },
    { name: 'ReportLab', role: 'Consolidated PDF Summaries', desc: 'Generates clean, structured appointment summaries linking every metric back to its original report.' }
  ];

  return {
    BIOMARKERS,
    RECOMMENDATIONS,
    INITIAL_REPORTS,
    TECH_STACK,
    resolveBiomarker,
    verifyUnit
  };
})();
