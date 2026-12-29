import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { runStructuredJson, formatGeminiHttpError } from './gemini.ts';
import { inspectZipBuffer } from './zipInspector.ts';

const router = express.Router();

const zipUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ok =
      file.originalname.toLowerCase().endsWith('.zip') ||
      file.mimetype === 'application/zip' ||
      file.mimetype === 'application/x-zip-compressed';
    if (!ok) {
      cb(new Error('Only .zip archive files are accepted.'));
      return;
    }
    cb(null, true);
  },
});

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ok =
      file.originalname.toLowerCase().endsWith('.pdf') ||
      file.mimetype === 'application/pdf';
    if (!ok) {
      cb(new Error('Only .pdf files are accepted.'));
      return;
    }
    cb(null, true);
  },
});

const writingProfileSchema = z.object({
  name: z.string().min(1).max(120),
  baseStyle: z.enum([
    'Natural Writing',
    'High School Level',
    'College Level',
    'Avoid Jargon',
    'Simple English',
  ]),
  formality: z.enum(['Casual', 'Balanced', 'Formal']),
  sentenceLength: z.enum(['Short', 'Balanced', 'Detailed']),
  vocabularyComplexity: z.enum(['Basic', 'Moderate', 'Advanced']),
  technicalTerminology: z.enum(['Avoid', 'Explain', 'Allow']),
  paragraphLength: z.enum(['Short', 'Medium', 'Long']),
  perspective: z.enum(['First-person plural', 'Third-person', 'Neutral']),
  notes: z.string().max(800).optional(),
});

// 1. AI Writing Assistant & Writing Style Selector
router.post('/ai/writing', async (req: Request, res: Response) => {
  const schema = z.object({
    text: z.string().min(10).max(20000),
    operation: z.enum([
      'Style Rewrite',
      'Grammar Correction',
      'Academic Tone Improvement',
      'Simplification',
      'Expansion',
      'Conciseness',
      'Transition Improvement',
      'Repetition Detection',
      'Clarity Improvement',
      'Terminology Consistency',
      'Paragraph Coherence',
    ]),
    profile: writingProfileSchema,
    chapterContext: z.string().max(200).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid writing request payload.', details: parsed.error.flatten() });
    return;
  }

  const { text, operation, profile, chapterContext } = parsed.data;

  try {
    const result = await runStructuredJson<{
      rewrittenText: string;
      explanation: string;
      keyChanges: string[];
      preservedCheck: string;
      repeatedPhrases: string[];
    }>({
      systemInstruction: `You are THESISMATE AI's Academic Writing Assistant.
Strictly obey these rules:
- Preserve the author's original meaning, technical accuracy, facts, and voice.
- NEVER fabricate research findings, statistics, technical features, citations, or references.
- Apply the requested operation AND the exact Writing Style Profile below:
  • Profile Name: ${profile.name}
  • Base Style: ${profile.baseStyle}
  • Formality: ${profile.formality}
  • Sentence Length: ${profile.sentenceLength}
  • Vocabulary Complexity: ${profile.vocabularyComplexity}
  • Technical Terminology: ${profile.technicalTerminology}
  • Paragraph Length: ${profile.paragraphLength}
  • Writing Perspective: ${profile.perspective}
  ${profile.notes ? `• Additional Notes: ${profile.notes}` : ''}
- Always respond in clean academic prose suited for human review before acceptance.`,
      input: `Operation: ${operation}\nChapter Context: ${chapterContext || 'General Manuscript Section'}\n\nORIGINAL TEXT:\n${text}`,
      schema: {
        type: 'object',
        properties: {
          rewrittenText: { type: 'string', description: 'The complete revised paragraph(s) ready for review.' },
          explanation: { type: 'string', description: 'Concise explanation of what was improved and why.' },
          keyChanges: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of 2-6 specific changes made.',
          },
          preservedCheck: {
            type: 'string',
            description: 'Brief note confirming original facts and technical claims were preserved.',
          },
          repeatedPhrases: {
            type: 'array',
            items: { type: 'string' },
            description: 'Repeated words or phrases detected in the original text (empty if none).',
          },
        },
        required: ['rewrittenText', 'explanation', 'keyChanges', 'preservedCheck', 'repeatedPhrases'],
      },
    });

    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 2. Writing Style Analyzer
router.post('/ai/style-analyze', async (req: Request, res: Response) => {
  const schema = z.object({
    text: z.string().min(20).max(25000),
    targetProfile: writingProfileSchema.optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide at least 20 characters of text to analyze.' });
    return;
  }

  try {
    const result = await runStructuredJson<{
      detectedStyle: string;
      readabilityLevel: string;
      formalityAssessment: string;
      perspectiveDetected: string;
      jargonDensity: string;
      passiveVoiceEstimate: string;
      coherenceSummary: string;
      strengths: string[];
      issues: string[];
      recommendations: string[];
      repeatedTerms: string[];
    }>({
      systemInstruction: `You are an objective academic Writing Style Analyzer. Analyze ONLY the supplied text. Do not invent facts or exaggerate metrics. Provide actionable, evidence-based editorial feedback. If a target writing profile is provided, compare the text against it.`,
      input: `${parsed.data.targetProfile ? `TARGET PROFILE: ${JSON.stringify(parsed.data.targetProfile)}\n\n` : ''}TEXT TO ANALYZE:\n${parsed.data.text}`,
      schema: {
        type: 'object',
        properties: {
          detectedStyle: { type: 'string' },
          readabilityLevel: { type: 'string' },
          formalityAssessment: { type: 'string' },
          perspectiveDetected: { type: 'string' },
          jargonDensity: { type: 'string' },
          passiveVoiceEstimate: { type: 'string' },
          coherenceSummary: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          issues: { type: 'array', items: { type: 'string' } },
          recommendations: { type: 'array', items: { type: 'string' } },
          repeatedTerms: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'detectedStyle',
          'readabilityLevel',
          'formalityAssessment',
          'perspectiveDetected',
          'jargonDensity',
          'passiveVoiceEstimate',
          'coherenceSummary',
          'strengths',
          'issues',
          'recommendations',
          'repeatedTerms',
        ],
      },
    });

    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Shared helper to build a factual System Knowledge Profile from static evidence
async function buildSystemProfileFromEvidence(params: {
  archiveName: string;
  fileCount: number;
  totalSizeBytes: number;
  skippedSecurityCount: number;
  languages: { name: string; files: number; percentage: number }[];
  configAndDeployFiles: string[];
  directorySample: string[];
  dependencySnippets: string[];
  sqlAndSchemaSnippets: string[];
  routeAndControllerSnippets: string[];
  authAndRoleSnippets: string[];
}) {
  const evidencePayload = [
    `ARCHIVE: ${params.archiveName}`,
    `FILES COUNTED: ${params.fileCount}`,
    `TOTAL SIZE (approx bytes): ${params.totalSizeBytes}`,
    `SKIPPED UNSAFE PATHS: ${params.skippedSecurityCount}`,
    `LANGUAGES: ${JSON.stringify(params.languages)}`,
    `DEPLOY/CONFIG FILES: ${params.configAndDeployFiles.join(', ') || 'None detected'}`,
    `DIRECTORY SAMPLE:\n${params.directorySample.slice(0, 120).join('\n')}`,
    `DEPENDENCY MANIFESTS:\n${params.dependencySnippets.join('\n\n') || 'None'}`,
    `DATABASE/SCHEMA FILES:\n${params.sqlAndSchemaSnippets.join('\n\n') || 'None'}`,
    `ROUTES/API/CONTROLLER FILES:\n${params.routeAndControllerSnippets.join('\n\n') || 'None'}`,
    `AUTH/ROLE/SECURITY FILES:\n${params.authAndRoleSnippets.join('\n\n') || 'None'}`,
  ].join('\n\n---\n\n');

  const aiProfile = await runStructuredJson<{
    frameworks: string[];
    dependencies: string[];
    modules: { name: string; purpose: string; evidencePath: string }[];
    databaseTables: { name: string; columnsSummary: string; relationships: string; evidencePath: string }[];
    apiEndpoints: { method: string; path: string; purpose: string; evidencePath: string }[];
    authSummary: string;
    rolesSummary: string;
    workflows: { name: string; steps: string; evidencePath: string }[];
    features: { name: string; status: string; evidence: string; filePath: string }[];
    architectureNotes: string;
  }>({
    systemInstruction: `You are a Principal Software Architect building a factual System Knowledge Profile from static source-code inspection.
CRITICAL RULES:
- Base EVERY finding strictly on the actual file paths, manifests, SQL definitions, routes, and code excerpts supplied.
- NEVER invent tables, endpoints, frameworks, or features that do not appear in the evidence.
- Classify every detected feature status strictly as one of: "Implemented", "Partially Implemented", "Planned", "Unverified", "Not Found".
- Always cite real relative file paths from the archive in evidencePath / filePath.`,
    input: evidencePayload.slice(0, 65000),
    schema: {
      type: 'object',
      properties: {
        frameworks: { type: 'array', items: { type: 'string' } },
        dependencies: { type: 'array', items: { type: 'string' } },
        modules: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              purpose: { type: 'string' },
              evidencePath: { type: 'string' },
            },
            required: ['name', 'purpose', 'evidencePath'],
          },
        },
        databaseTables: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              columnsSummary: { type: 'string' },
              relationships: { type: 'string' },
              evidencePath: { type: 'string' },
            },
            required: ['name', 'columnsSummary', 'relationships', 'evidencePath'],
          },
        },
        apiEndpoints: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              method: { type: 'string' },
              path: { type: 'string' },
              purpose: { type: 'string' },
              evidencePath: { type: 'string' },
            },
            required: ['method', 'path', 'purpose', 'evidencePath'],
          },
        },
        authSummary: { type: 'string' },
        rolesSummary: { type: 'string' },
        workflows: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              steps: { type: 'string' },
              evidencePath: { type: 'string' },
            },
            required: ['name', 'steps', 'evidencePath'],
          },
        },
        features: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              status: { type: 'string' },
              evidence: { type: 'string' },
              filePath: { type: 'string' },
            },
            required: ['name', 'status', 'evidence', 'filePath'],
          },
        },
        architectureNotes: { type: 'string' },
      },
      required: [
        'frameworks',
        'dependencies',
        'modules',
        'databaseTables',
        'apiEndpoints',
        'authSummary',
        'rolesSummary',
        'workflows',
        'features',
        'architectureNotes',
      ],
    },
  });

  return {
    archiveName: params.archiveName,
    fileCount: params.fileCount,
    totalSizeBytes: params.totalSizeBytes,
    languages: params.languages,
    ...aiProfile,
  };
}

// 3a. Fast ZIP evidence analyzer (accepts compact client-inspected JSON evidence; skips uploading raw ZIP/node_modules)
router.post('/analyze/zip-evidence', async (req: Request, res: Response) => {
  const schema = z.object({
    archiveName: z.string().min(1).max(240),
    fileCount: z.number().int().min(1),
    totalSizeBytes: z.number().min(0),
    skippedSecurityCount: z.number().int().min(0).default(0),
    languages: z.array(z.object({ name: z.string().max(80), files: z.number().int().min(0), percentage: z.number().min(0).max(100) })).max(30),
    configAndDeployFiles: z.array(z.string().max(300)).max(40).default([]),
    directorySample: z.array(z.string().max(300)).max(200).default([]),
    dependencySnippets: z.array(z.string().max(4000)).max(15).default([]),
    sqlAndSchemaSnippets: z.array(z.string().max(4000)).max(20).default([]),
    routeAndControllerSnippets: z.array(z.string().max(4000)).max(20).default([]),
    authAndRoleSnippets: z.array(z.string().max(4000)).max(15).default([]),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid ZIP evidence payload.', details: parsed.error.flatten() });
    return;
  }

  try {
    const profile = await buildSystemProfileFromEvidence(parsed.data);
    res.json(profile);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 3b. Large ZIP System Analyzer (safe static inspection + Gemini System Knowledge Profile)
router.post('/analyze/zip', (req: Request, res: Response) => {
  zipUpload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'ZIP upload failed.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No ZIP archive file was uploaded.' });
      return;
    }

    try {
      const inspection = await inspectZipBuffer(file.buffer);
      if (inspection.fileCount === 0) {
        res.status(400).json({ error: 'The uploaded ZIP archive contains no readable project files.' });
        return;
      }

      const profile = await buildSystemProfileFromEvidence({
        archiveName: file.originalname,
        fileCount: inspection.fileCount,
        totalSizeBytes: inspection.totalSizeBytes,
        skippedSecurityCount: inspection.skippedSecurityCount,
        languages: inspection.languages,
        configAndDeployFiles: inspection.configAndDeployFiles,
        directorySample: inspection.directorySample,
        dependencySnippets: inspection.dependencySnippets,
        sqlAndSchemaSnippets: inspection.sqlAndSchemaSnippets,
        routeAndControllerSnippets: inspection.routeAndControllerSnippets,
        authAndRoleSnippets: inspection.authAndRoleSnippets,
      });

      res.json(profile);
    } catch (error) {
      const mapped = formatGeminiHttpError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
});

// Shared helper for PDF formatting profile extraction (supports native PDFs and compact browser-extracted PDF evidence)
async function analyzeFormatProfileInput(
  sourceFileName: string,
  inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'document'; mime_type: string; data: string }
    | { type: 'image'; mime_type: string; data: string }
  >,
) {
  const result = await runStructuredJson<{
    isScannedOcr: boolean;
    paperSize: string;
    margins: string;
    fontFamily: string;
    fontSize: string;
    lineSpacing: string;
    paragraphSpacing: string;
    indentation: string;
    headingRules: string;
    chapterTitleRules: string;
    pageNumbering: string;
    headersFooters: string;
    captionRules: string;
    citationStyle: string;
    referenceRules: string;
    preliminaryPages: string;
    appendices: string;
    uncertainRules: string[];
    discrepancies: {
      location: string;
      actualFormatting: string;
      requiredFormatting: string;
      severity: string;
      suggestedCorrection: string;
    }[];
    extractedSummary: string;
  }>({
    systemInstruction: `You are an Academic Thesis Formatting Compliance Analyzer.
Read the uploaded PDF document or extracted PDF text, geometry measurements, and page preview images visually and textually (including scanned pages via OCR if applicable).
CRITICAL RULES:
- NEVER assume or invent formatting rules that are not explicitly stated or visually verifiable in the supplied PDF evidence.
- If a rule is not clearly specified or is ambiguous in the PDF, write "Not specified in uploaded reference" and list it in uncertainRules so the researcher can review it.
- If a manuscript excerpt is provided, compare it strictly against the verified requirements from the PDF and list any real discrepancies.`,
    input: inputBlocks,
    schema: {
      type: 'object',
      properties: {
        isScannedOcr: { type: 'boolean' },
        paperSize: { type: 'string' },
        margins: { type: 'string' },
        fontFamily: { type: 'string' },
        fontSize: { type: 'string' },
        lineSpacing: { type: 'string' },
        paragraphSpacing: { type: 'string' },
        indentation: { type: 'string' },
        headingRules: { type: 'string' },
        chapterTitleRules: { type: 'string' },
        pageNumbering: { type: 'string' },
        headersFooters: { type: 'string' },
        captionRules: { type: 'string' },
        citationStyle: { type: 'string' },
        referenceRules: { type: 'string' },
        preliminaryPages: { type: 'string' },
        appendices: { type: 'string' },
        uncertainRules: { type: 'array', items: { type: 'string' } },
        discrepancies: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              location: { type: 'string' },
              actualFormatting: { type: 'string' },
              requiredFormatting: { type: 'string' },
              severity: { type: 'string' },
              suggestedCorrection: { type: 'string' },
            },
            required: ['location', 'actualFormatting', 'requiredFormatting', 'severity', 'suggestedCorrection'],
          },
        },
        extractedSummary: { type: 'string' },
      },
      required: [
        'isScannedOcr',
        'paperSize',
        'margins',
        'fontFamily',
        'fontSize',
        'lineSpacing',
        'paragraphSpacing',
        'indentation',
        'headingRules',
        'chapterTitleRules',
        'pageNumbering',
        'headersFooters',
        'captionRules',
        'citationStyle',
        'referenceRules',
        'preliminaryPages',
        'appendices',
        'uncertainRules',
        'discrepancies',
        'extractedSummary',
      ],
    },
  });

  return {
    sourceFileName,
    ...result,
  };
}

// 4a. Fast / large-PDF format analyzer (accepts compact client-extracted PDF geometry, fonts, text, and JPEG previews)
router.post('/analyze/pdf-evidence', async (req: Request, res: Response) => {
  const schema = z.object({
    sourceFileName: z.string().min(1).max(240),
    pageCount: z.number().int().min(1),
    fileSizeBytes: z.number().min(0).optional(),
    paperSizeGuess: z.string().max(300).optional(),
    marginEstimates: z.string().max(600).optional(),
    detectedFonts: z.array(z.string().max(200)).max(30).default([]),
    isLikelyScanned: z.boolean().default(false),
    extractedText: z.string().max(40000).default(''),
    pageImages: z
      .array(
        z.object({
          pageNumber: z.number().int().min(1),
          mimeType: z.enum(['image/jpeg', 'image/png']),
          data: z.string().min(10).max(2_200_000),
        }),
      )
      .max(8)
      .default([]),
    manuscriptExcerpt: z.string().max(15000).default(''),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid PDF evidence payload.', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'document'; mime_type: string; data: string }
    | { type: 'image'; mime_type: string; data: string }
  > = [];

  for (const img of d.pageImages) {
    inputBlocks.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.data,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: [
      `SOURCE PDF: ${d.sourceFileName} (${d.pageCount} pages)`,
      `MEASURED PAPER SIZE: ${d.paperSizeGuess || 'Not measured'}`,
      `MEASURED MARGINS: ${d.marginEstimates || 'Not measured'}`,
      `DETECTED FONTS: ${d.detectedFonts.join('; ') || 'None embedded / scanned PDF'}`,
      `LIKELY SCANNED PDF: ${d.isLikelyScanned ? 'Yes (use attached page preview images for OCR)' : 'No (native text PDF)'}`,
      d.pageImages.length > 0 ? `ATTACHED VISUAL PREVIEW PAGES: ${d.pageImages.map((i) => i.pageNumber).join(', ')}` : 'NO PREVIEW IMAGES ATTACHED',
      `EXTRACTED TEXT SAMPLE:\n${d.extractedText || '[No embedded text layer detected — rely on preview images]'}`,
      d.manuscriptExcerpt
        ? `CURRENT MANUSCRIPT TEXT EXCERPT FOR COMPARISON:\n${d.manuscriptExcerpt}`
        : 'No manuscript excerpt was attached for comparison yet; keep discrepancies empty unless visible inside the sample itself.',
      'Extract a reusable Project Formatting Profile following all instructions.',
    ].join('\n\n'),
  });

  try {
    const profile = await analyzeFormatProfileInput(d.sourceFileName, inputBlocks);
    res.json(profile);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 4b. PDF Format Reference Analyzer (native PDF + scanned OCR via Gemini multimodal document input)
router.post('/analyze/pdf', (req: Request, res: Response) => {
  pdfUpload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'PDF upload failed.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No PDF file was uploaded.' });
      return;
    }

    const manuscriptExcerpt = typeof req.body?.manuscriptExcerpt === 'string'
      ? req.body.manuscriptExcerpt.slice(0, 15000)
      : '';

    try {
      const base64Data = file.buffer.toString('base64');
      const profile = await analyzeFormatProfileInput(file.originalname, [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: base64Data,
        },
        {
          type: 'text',
          text: `Analyze this uploaded academic formatting guide or sample manuscript PDF (${file.originalname}). Extract a reusable Project Formatting Profile.${
            manuscriptExcerpt
              ? `\n\nCompare against this current manuscript text excerpt:\n${manuscriptExcerpt}`
              : '\n\nNo manuscript excerpt was attached for comparison yet; keep discrepancies empty unless visible inside the sample itself.'
          }`,
        },
      ]);

      res.json(profile);
    } catch (error) {
      const mapped = formatGeminiHttpError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
});

// 5. Manuscript & System Consistency Checker
router.post('/ai/consistency', async (req: Request, res: Response) => {
  const schema = z.object({
    projectTitle: z.string().max(240),
    objectives: z.string().max(5000).optional(),
    chapters: z.array(
      z.object({
        code: z.string().max(40),
        title: z.string().max(200),
        plainText: z.string().max(25000),
      }),
    ),
    systemProfileSummary: z.string().max(25000).optional(),
    referencesSummary: z.string().max(10000).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid consistency check request.' });
    return;
  }

  try {
    const chapterBlock = parsed.data.chapters
      .map((c) => `### ${c.code}: ${c.title}\n${c.plainText.slice(0, 8000) || '[Empty chapter]'}`)
      .join('\n\n');

    const result = await runStructuredJson<{
      summary: string;
      chapterScores: { chapter: string; alignmentNote: string; issueCount: number; status: string }[];
      findings: {
        severity: string;
        chapter: string;
        category: string;
        explanation: string;
        evidence: string;
        recommendedCorrection: string;
      }[];
    }>({
      systemInstruction: `You are THESISMATE AI's Manuscript & System Consistency Checker.
Audit Chapters 1 to 5 against the provided System Knowledge Profile, objectives, and references.
CRITICAL RULES:
- Identify unsupported claims, contradictions, missing documentation, inaccurate technical descriptions, or citation gaps.
- NEVER fabricate source-code evidence or citations that were not supplied.
- If no ZIP System Profile was supplied, explicitly note that code-level claims are Unverified pending ZIP upload.
- Assign severity strictly from: "Low", "Medium", "High", "Critical".`,
      input: [
        `PROJECT TITLE: ${parsed.data.projectTitle}`,
        `RESEARCH OBJECTIVES: ${parsed.data.objectives || 'Not specified'}`,
        `SYSTEM KNOWLEDGE PROFILE:\n${parsed.data.systemProfileSummary || 'No ZIP System Profile uploaded yet.'}`,
        `REFERENCES LIST:\n${parsed.data.referencesSummary || 'No references added yet.'}`,
        `MANUSCRIPT CHAPTERS:\n${chapterBlock}`,
      ].join('\n\n---\n\n'),
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          chapterScores: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                chapter: { type: 'string' },
                alignmentNote: { type: 'string' },
                issueCount: { type: 'number' },
                status: { type: 'string' },
              },
              required: ['chapter', 'alignmentNote', 'issueCount', 'status'],
            },
          },
          findings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                severity: { type: 'string' },
                chapter: { type: 'string' },
                category: { type: 'string' },
                explanation: { type: 'string' },
                evidence: { type: 'string' },
                recommendedCorrection: { type: 'string' },
              },
              required: ['severity', 'chapter', 'category', 'explanation', 'evidence', 'recommendedCorrection'],
            },
          },
        },
        required: ['summary', 'chapterScores', 'findings'],
      },
    });

    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 6. Evidence-Backed Manuscript Evaluation Dashboard
router.post('/ai/evaluate', async (req: Request, res: Response) => {
  const schema = z.object({
    projectTitle: z.string().max(240),
    wordCounts: z.array(z.object({ code: z.string(), title: z.string(), wordCount: z.number(), excerpt: z.string().max(4000) })),
    hasSystemProfile: z.boolean(),
    hasFormatProfile: z.boolean(),
    referenceCount: z.number(),
    resolvedTaskCount: z.number(),
    openCriticalCount: z.number(),
    consistencySummary: z.string().max(4000).optional(),
    formatSummary: z.string().max(3000).optional(),
    systemSummary: z.string().max(4000).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid evaluation payload.' });
    return;
  }

  try {
    const result = await runStructuredJson<{
      overallScore: number;
      evidenceSummary: string;
      scores: {
        dimension: string;
        score: number;
        calculationBasis: string;
        supportingEvidence: string;
        priorityAction: string;
      }[];
    }>({
      systemInstruction: `You are an objective Academic Manuscript Evaluator.
Score the EXACT 10 required dimensions from 0 to 100 based strictly on the real submitted evidence:
1. Technical Accuracy
2. System Alignment
3. Chapter Consistency
4. Academic Structure
5. Writing Quality
6. Research Alignment
7. Evidence Completeness
8. Citation Quality
9. Formatting Compliance
10. Defense Readiness

CRITICAL RULES:
- Never inflate or fabricate evidence. If chapters are empty or missing, score conservatively and explain why.
- If no ZIP System Profile exists, Technical Accuracy & System Alignment must clearly state that source-code verification has not been uploaded yet.
- If no PDF Format Profile exists, Formatting Compliance must state that no official PDF guide is attached.
- Do NOT claim to predict actual defense outcomes.`,
      input: JSON.stringify(parsed.data, null, 2),
      schema: {
        type: 'object',
        properties: {
          overallScore: { type: 'number' },
          evidenceSummary: { type: 'string' },
          scores: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                dimension: { type: 'string' },
                score: { type: 'number' },
                calculationBasis: { type: 'string' },
                supportingEvidence: { type: 'string' },
                priorityAction: { type: 'string' },
              },
              required: ['dimension', 'score', 'calculationBasis', 'supportingEvidence', 'priorityAction'],
            },
          },
        },
        required: ['overallScore', 'evidenceSummary', 'scores'],
      },
    });

    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 7. Interactive AI Thesis Defense Simulator
router.post('/ai/defense', async (req: Request, res: Response) => {
  const schema = z.object({
    mode: z.enum(['question', 'evaluate']),
    panelistRole: z.enum([
      'General Panelist',
      'Technical Panelist',
      'Research Methodology Panelist',
      'Database and Architecture Panelist',
      'System Analyst Panelist',
      'Critical Examiner',
    ]),
    focusTopic: z.string().min(2).max(200),
    projectTitle: z.string().max(240),
    manuscriptContext: z.string().max(18000).optional(),
    systemContext: z.string().max(10000).optional(),
    previousQuestions: z.array(z.string().max(600)).max(20).optional(),
    question: z.string().max(2000).optional(),
    userAnswer: z.string().max(6000).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid defense simulator payload.' });
    return;
  }

  const d = parsed.data;

  try {
    if (d.mode === 'question') {
      const result = await runStructuredJson<{
        question: string;
        intent: string;
        evidenceReferenced: string;
      }>({
        systemInstruction: `You are acting strictly as a "${d.panelistRole}" in a formal academic thesis defense panel.
Ask ONE sharp, realistic, evidence-grounded defense question focused on "${d.focusTopic}".
Reference actual manuscript details or system architecture details when supplied. Do not repeat previously asked questions. Do not invent features not present in the context.`,
        input: `PROJECT: ${d.projectTitle}\nMANUSCRIPT CONTEXT:\n${d.manuscriptContext || 'None supplied yet'}\n\nSYSTEM CONTEXT:\n${d.systemContext || 'No ZIP System Profile uploaded yet'}\n\nPREVIOUSLY ASKED:\n${(d.previousQuestions ?? []).join('\n') || 'None'}`,
        schema: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            intent: { type: 'string', description: 'What competency the panelist is testing.' },
            evidenceReferenced: { type: 'string', description: 'Manuscript/code element this question draws from.' },
          },
          required: ['question', 'intent', 'evidenceReferenced'],
        },
      });
      res.json(result);
      return;
    }

    if (!d.question || !d.userAnswer) {
      res.status(400).json({ error: 'Question and student answer are required for evaluation.' });
      return;
    }

    const result = await runStructuredJson<{
      score: number;
      criteria: {
        accuracy: number;
        completeness: number;
        technicalUnderstanding: number;
        clarity: number;
        relevance: number;
      };
      feedback: string;
      missingPoints: string[];
      suggestedImprovements: string[];
      supportingEvidence: string;
    }>({
      systemInstruction: `You are a "${d.panelistRole}" evaluating a candidate's thesis defense answer.
Score strictly and constructively from 0 to 100 across accuracy, completeness, technical understanding, clarity, and relevance. Do not fabricate project evidence.`,
      input: `PROJECT: ${d.projectTitle}\nQUESTION: ${d.question}\nCANDIDATE ANSWER: ${d.userAnswer}\n\nMANUSCRIPT CONTEXT:\n${d.manuscriptContext || 'None'}\n\nSYSTEM CONTEXT:\n${d.systemContext || 'None'}`,
      schema: {
        type: 'object',
        properties: {
          score: { type: 'number' },
          criteria: {
            type: 'object',
            properties: {
              accuracy: { type: 'number' },
              completeness: { type: 'number' },
              technicalUnderstanding: { type: 'number' },
              clarity: { type: 'number' },
              relevance: { type: 'number' },
            },
            required: ['accuracy', 'completeness', 'technicalUnderstanding', 'clarity', 'relevance'],
          },
          feedback: { type: 'string' },
          missingPoints: { type: 'array', items: { type: 'string' } },
          suggestedImprovements: { type: 'array', items: { type: 'string' } },
          supportingEvidence: { type: 'string' },
        },
        required: [
          'score',
          'criteria',
          'feedback',
          'missingPoints',
          'suggestedImprovements',
          'supportingEvidence',
        ],
      },
    });
    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 8. Figure & Diagram Prompt Generator (Mermaid + PlantUML + visual prompt)
router.post('/ai/figure-prompt', async (req: Request, res: Response) => {
  const schema = z.object({
    projectTitle: z.string().max(240),
    figureNumber: z.string().min(1).max(40),
    title: z.string().min(2).max(200),
    diagramType: z.enum([
      'System Architecture',
      'Use Case Diagram',
      'ERD',
      'DFD',
      'Context Diagram',
      'Flowchart',
      'Activity Diagram',
      'Sequence Diagram',
      'Deployment Diagram',
      'Class Diagram',
      'Network Diagram',
      'System Workflow',
    ]),
    placement: z.string().max(200),
    visualStyle: z.string().max(500).optional(),
    systemContext: z.string().max(15000).optional(),
    customNotes: z.string().max(4000).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid figure prompt request.' });
    return;
  }

  const d = parsed.data;

  try {
    const result = await runStructuredJson<{
      promptText: string;
      components: string;
      mermaidSource: string;
      plantUmlSource: string;
    }>({
      systemInstruction: `You are a Technical Documentation & Diagram Architect.
Generate a complete, editable diagram specification including:
1. Detailed diagram-generation prompt (including figure number, title, components, relationships, data flows, labels, layout, visual style, and manuscript placement).
2. Concise components & relationships summary.
3. Valid, syntactically clean Mermaid diagram source (NO markdown code fences, pure Mermaid code only!).
4. Valid PlantUML diagram source (@startuml ... @enduml, NO markdown code fences).

CRITICAL RULE:
- NEVER invent system components, database tables, or relationships that are not supported by the supplied System Context or custom notes. If details are minimal, use clearly labeled generic placeholders matching the user's notes and explicitly note what should be confirmed.`,
      input: `PROJECT: ${d.projectTitle}
FIGURE: ${d.figureNumber} — ${d.title}
TYPE: ${d.diagramType}
PLACEMENT: ${d.placement}
VISUAL STYLE: ${d.visualStyle || 'Clean flat academic monochrome with subtle indigo accents, white background, crisp vector lines, legible sans-serif labels'}
SYSTEM CONTEXT:\n${d.systemContext || 'No System Knowledge Profile uploaded yet.'}
USER NOTES:\n${d.customNotes || 'None'}`,
      schema: {
        type: 'object',
        properties: {
          promptText: { type: 'string' },
          components: { type: 'string' },
          mermaidSource: { type: 'string' },
          plantUmlSource: { type: 'string' },
        },
        required: ['promptText', 'components', 'mermaidSource', 'plantUmlSource'],
      },
    });

    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

export default router;
