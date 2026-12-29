// server/vercelEntry.ts
import express3 from "express";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "ai-studio-applet-webapp-30689",
  appId: "1:626027575421:web:e18f699153452b61fe5914",
  apiKey: "AIzaSyCGUXKUA8ht4m9JChdZrPRA1EoMkugJzmY",
  authDomain: "ai-studio-applet-webapp-30689.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-ec7d5597-70f7-4b96-87a1-f12e5258c093",
  storageBucket: "ai-studio-applet-webapp-30689.firebasestorage.app",
  messagingSenderId: "626027575421",
  measurementId: "",
  oAuthClientId: "626027575421-eodgg33t6ju5hf19ce8hcgto93h2phbc.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// server/app.ts
import express2 from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path2 from "node:path";
import { fileURLToPath } from "node:url";

// server/aiRoutes.ts
import express from "express";
import multer from "multer";
import { z } from "zod";

// server/gemini.ts
import { GoogleGenAI } from "@google/genai";
var GEMINI_MODEL = "gemini-helium";
var cachedClient = null;
var cachedApiKey = "";
function sanitizeErrorText(text) {
  return text.replace(/AIza[0-9A-Za-z_-]{10,}/g, "[redacted]").slice(0, 260);
}
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in server environment. Add it in AI Studio Settings > Secrets (or Vercel Settings > Environment Variables, then redeploy).");
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}
async function runStructuredJson(params) {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: params.systemInstruction,
    input: params.input,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: params.schema
    }
  });
  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error("Empty response received from Gemini API.");
  }
  return JSON.parse(raw);
}
function formatGeminiHttpError(error) {
  const raw = error instanceof Error ? error.message : String(error);
  const safeRaw = sanitizeErrorText(raw);
  const lower = raw.toLowerCase();
  if (lower.includes("gemini_api_key is not configured")) {
    return {
      status: 503,
      message: safeRaw
    };
  }
  if (lower.includes("api_key") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message: `Gemini API rejected the key or request (${safeRaw}). Check GEMINI_API_KEY in AI Studio Settings > Secrets or Vercel Environment Variables and redeploy.`
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Please wait a moment and try again or check Settings > Secrets."
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: `Configured Gemini model was not found (${safeRaw}). Please verify model availability for your API key.`
    };
  }
  return {
    status: 500,
    message: safeRaw || "Unexpected error calling Gemini API."
  };
}

// server/zipInspector.ts
import JSZip from "jszip";
import path from "node:path";
var MAX_SINGLE_FILE_READ_BYTES = 180 * 1024;
var IGNORED_DIRS = [
  "node_modules/",
  "vendor/",
  ".git/",
  "dist/",
  "build/",
  ".next/",
  "__pycache__/",
  ".venv/",
  "storage/framework/",
  "storage/logs/",
  "bootstrap/cache/"
];
var LANG_MAP = {
  ".ts": "TypeScript",
  ".tsx": "TypeScript (React)",
  ".js": "JavaScript",
  ".jsx": "JavaScript (React)",
  ".php": "PHP",
  ".py": "Python",
  ".java": "Java",
  ".cs": "C#",
  ".go": "Go",
  ".rb": "Ruby",
  ".sql": "SQL",
  ".html": "HTML",
  ".css": "CSS",
  ".scss": "SCSS",
  ".vue": "Vue",
  ".svelte": "Svelte",
  ".dart": "Dart",
  ".kt": "Kotlin",
  ".swift": "Swift",
  ".json": "JSON",
  ".yaml": "YAML",
  ".yml": "YAML",
  ".xml": "XML",
  ".prisma": "Prisma Schema",
  ".blade.php": "Blade Template"
};
function isSafeRelativePath(entryName) {
  if (!entryName || entryName.includes("\0")) return false;
  if (entryName.startsWith("/") || entryName.startsWith("\\")) return false;
  if (/^[a-zA-Z]:/.test(entryName)) return false;
  const normalized = path.posix.normalize(entryName.replaceAll("\\", "/"));
  if (normalized.startsWith("../") || normalized === "..") return false;
  return true;
}
function shouldIgnore(normalizedPath) {
  const lower = normalizedPath.toLowerCase();
  return IGNORED_DIRS.some((dir) => lower.startsWith(dir) || lower.includes(`/${dir}`));
}
function detectLanguage(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".blade.php")) return "Blade Template";
  const ext = path.posix.extname(lower);
  return LANG_MAP[ext] ?? null;
}
function truncateText(text, maxLen) {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + "\n... [truncated]";
}
async function inspectZipBuffer(buffer) {
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: false });
  const entries = Object.values(zip.files);
  let fileCount = 0;
  let totalSizeBytes = 0;
  let skippedSecurityCount = 0;
  const langCounts = /* @__PURE__ */ new Map();
  const detectedManifests = [];
  const dependencySnippets = [];
  const sqlAndSchemaSnippets = [];
  const routeAndControllerSnippets = [];
  const authAndRoleSnippets = [];
  const configAndDeployFiles = [];
  const directorySample = [];
  const manifestTargets = [];
  const schemaTargets = [];
  const routeTargets = [];
  const authTargets = [];
  for (const entry of entries) {
    if (entry.dir) continue;
    if (!isSafeRelativePath(entry.name)) {
      skippedSecurityCount += 1;
      continue;
    }
    const cleanPath = path.posix.normalize(entry.name.replaceAll("\\", "/"));
    if (shouldIgnore(cleanPath)) continue;
    fileCount += 1;
    const approxSize = entry._data?.uncompressedSize ?? 0;
    if (approxSize > 0) {
      totalSizeBytes += approxSize;
    }
    if (directorySample.length < 180) {
      directorySample.push(cleanPath);
    }
    const lang = detectLanguage(cleanPath);
    if (lang) {
      langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
    }
    const lower = cleanPath.toLowerCase();
    const base = path.posix.basename(lower);
    const isManifest = base === "package.json" || base === "composer.json" || base === "requirements.txt" || base === "pyproject.toml" || base === "pom.xml" || base === "build.gradle" || base === "go.mod" || base === "pubspec.yaml" || base === "cargo.toml";
    const isDeployConfig = base === "dockerfile" || base.startsWith("docker-compose") || base === "vercel.json" || base === "netlify.toml" || base === "firebase.json" || base === "firestore.rules" || base === "nginx.conf" || lower.includes(".github/workflows/");
    const isSchemaOrSql = base.endsWith(".sql") || base.endsWith(".prisma") || lower.includes("/migrations/") || lower.includes("database/migrations") || base === "schema.ts" || base === "schema.js" || base === "models.py" || lower.includes("/models/") || lower.includes("/entities/");
    const isRouteOrController = lower.includes("/routes/") || lower.includes("/controllers/") || lower.includes("/api/") || base === "server.ts" || base === "server.js" || base === "app.py" || base === "urls.py" || base === "views.py";
    const isAuthOrRole = lower.includes("auth") || lower.includes("middleware") || lower.includes("permission") || lower.includes("policy") || lower.includes("policies") || lower.includes("role") || lower.includes("sanctum") || lower.includes("guard");
    if (isDeployConfig) {
      configAndDeployFiles.push(cleanPath);
    }
    if (isManifest) {
      detectedManifests.push(cleanPath);
    }
    if (approxSize <= MAX_SINGLE_FILE_READ_BYTES) {
      if (isManifest && manifestTargets.length < 10) {
        manifestTargets.push({ entry, path: cleanPath, approxSize });
      } else if (isSchemaOrSql && schemaTargets.length < 18) {
        schemaTargets.push({ entry, path: cleanPath, approxSize });
      } else if (isRouteOrController && routeTargets.length < 18) {
        routeTargets.push({ entry, path: cleanPath, approxSize });
      } else if (isAuthOrRole && authTargets.length < 12) {
        authTargets.push({ entry, path: cleanPath, approxSize });
      }
    }
  }
  const readGroup = async (items, maxLen) => {
    const results = await Promise.all(
      items.map(async ({ entry, path: cleanPath, approxSize }) => {
        try {
          const text = await entry.async("string");
          if (text.includes("\0")) return null;
          if (approxSize === 0) {
            totalSizeBytes += Buffer.byteLength(text, "utf8");
          }
          return `FILE: ${cleanPath}
${truncateText(text, maxLen)}`;
        } catch {
          return null;
        }
      })
    );
    return results.filter((item) => item !== null);
  };
  const [mSnips, sSnips, rSnips, aSnips] = await Promise.all([
    readGroup(manifestTargets, 2200),
    readGroup(schemaTargets, 1800),
    readGroup(routeTargets, 1800),
    readGroup(authTargets, 1600)
  ]);
  dependencySnippets.push(...mSnips);
  sqlAndSchemaSnippets.push(...sSnips);
  routeAndControllerSnippets.push(...rSnips);
  authAndRoleSnippets.push(...aSnips);
  const totalLangFiles = Array.from(langCounts.values()).reduce((sum, n) => sum + n, 0) || 1;
  const languages = Array.from(langCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, files]) => ({
    name,
    files,
    percentage: Math.round(files / totalLangFiles * 100)
  }));
  return {
    fileCount,
    totalSizeBytes,
    languages,
    detectedManifests,
    dependencySnippets,
    sqlAndSchemaSnippets,
    routeAndControllerSnippets,
    authAndRoleSnippets,
    configAndDeployFiles: configAndDeployFiles.slice(0, 25),
    directorySample,
    skippedSecurityCount
  };
}

// server/aiRoutes.ts
var router = express.Router();
var zipUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ok = file.originalname.toLowerCase().endsWith(".zip") || file.mimetype === "application/zip" || file.mimetype === "application/x-zip-compressed";
    if (!ok) {
      cb(new Error("Only .zip archive files are accepted."));
      return;
    }
    cb(null, true);
  }
});
var pdfUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ok = file.originalname.toLowerCase().endsWith(".pdf") || file.mimetype === "application/pdf";
    if (!ok) {
      cb(new Error("Only .pdf files are accepted."));
      return;
    }
    cb(null, true);
  }
});
var writingProfileSchema = z.object({
  name: z.string().min(1).max(120),
  baseStyle: z.enum([
    "Natural Writing",
    "High School Level",
    "College Level",
    "Avoid Jargon",
    "Simple English"
  ]),
  formality: z.enum(["Casual", "Balanced", "Formal"]),
  sentenceLength: z.enum(["Short", "Balanced", "Detailed"]),
  vocabularyComplexity: z.enum(["Basic", "Moderate", "Advanced"]),
  technicalTerminology: z.enum(["Avoid", "Explain", "Allow"]),
  paragraphLength: z.enum(["Short", "Medium", "Long"]),
  perspective: z.enum(["First-person plural", "Third-person", "Neutral"]),
  notes: z.string().max(800).optional()
});
router.post("/ai/writing", async (req, res) => {
  const schema = z.object({
    text: z.string().min(10).max(2e4),
    operation: z.enum([
      "Style Rewrite",
      "Grammar Correction",
      "Academic Tone Improvement",
      "Simplification",
      "Expansion",
      "Conciseness",
      "Transition Improvement",
      "Repetition Detection",
      "Clarity Improvement",
      "Terminology Consistency",
      "Paragraph Coherence"
    ]),
    profile: writingProfileSchema,
    chapterContext: z.string().max(200).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid writing request payload.", details: parsed.error.flatten() });
    return;
  }
  const { text, operation, profile, chapterContext } = parsed.data;
  try {
    const result = await runStructuredJson({
      systemInstruction: `You are THESISMATE AI's Academic Writing Assistant.
Strictly obey these rules:
- Preserve the author's original meaning, technical accuracy, facts, and voice.
- NEVER fabricate research findings, statistics, technical features, citations, or references.
- Apply the requested operation AND the exact Writing Style Profile below:
  \u2022 Profile Name: ${profile.name}
  \u2022 Base Style: ${profile.baseStyle}
  \u2022 Formality: ${profile.formality}
  \u2022 Sentence Length: ${profile.sentenceLength}
  \u2022 Vocabulary Complexity: ${profile.vocabularyComplexity}
  \u2022 Technical Terminology: ${profile.technicalTerminology}
  \u2022 Paragraph Length: ${profile.paragraphLength}
  \u2022 Writing Perspective: ${profile.perspective}
  ${profile.notes ? `\u2022 Additional Notes: ${profile.notes}` : ""}
- Always respond in clean academic prose suited for human review before acceptance.`,
      input: `Operation: ${operation}
Chapter Context: ${chapterContext || "General Manuscript Section"}

ORIGINAL TEXT:
${text}`,
      schema: {
        type: "object",
        properties: {
          rewrittenText: { type: "string", description: "The complete revised paragraph(s) ready for review." },
          explanation: { type: "string", description: "Concise explanation of what was improved and why." },
          keyChanges: {
            type: "array",
            items: { type: "string" },
            description: "List of 2-6 specific changes made."
          },
          preservedCheck: {
            type: "string",
            description: "Brief note confirming original facts and technical claims were preserved."
          },
          repeatedPhrases: {
            type: "array",
            items: { type: "string" },
            description: "Repeated words or phrases detected in the original text (empty if none)."
          }
        },
        required: ["rewrittenText", "explanation", "keyChanges", "preservedCheck", "repeatedPhrases"]
      }
    });
    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
router.post("/ai/style-analyze", async (req, res) => {
  const schema = z.object({
    text: z.string().min(20).max(25e3),
    targetProfile: writingProfileSchema.optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide at least 20 characters of text to analyze." });
    return;
  }
  try {
    const result = await runStructuredJson({
      systemInstruction: `You are an objective academic Writing Style Analyzer. Analyze ONLY the supplied text. Do not invent facts or exaggerate metrics. Provide actionable, evidence-based editorial feedback. If a target writing profile is provided, compare the text against it.`,
      input: `${parsed.data.targetProfile ? `TARGET PROFILE: ${JSON.stringify(parsed.data.targetProfile)}

` : ""}TEXT TO ANALYZE:
${parsed.data.text}`,
      schema: {
        type: "object",
        properties: {
          detectedStyle: { type: "string" },
          readabilityLevel: { type: "string" },
          formalityAssessment: { type: "string" },
          perspectiveDetected: { type: "string" },
          jargonDensity: { type: "string" },
          passiveVoiceEstimate: { type: "string" },
          coherenceSummary: { type: "string" },
          strengths: { type: "array", items: { type: "string" } },
          issues: { type: "array", items: { type: "string" } },
          recommendations: { type: "array", items: { type: "string" } },
          repeatedTerms: { type: "array", items: { type: "string" } }
        },
        required: [
          "detectedStyle",
          "readabilityLevel",
          "formalityAssessment",
          "perspectiveDetected",
          "jargonDensity",
          "passiveVoiceEstimate",
          "coherenceSummary",
          "strengths",
          "issues",
          "recommendations",
          "repeatedTerms"
        ]
      }
    });
    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
async function buildSystemProfileFromEvidence(params) {
  const evidencePayload = [
    `ARCHIVE: ${params.archiveName}`,
    `FILES COUNTED: ${params.fileCount}`,
    `TOTAL SIZE (approx bytes): ${params.totalSizeBytes}`,
    `SKIPPED UNSAFE PATHS: ${params.skippedSecurityCount}`,
    `LANGUAGES: ${JSON.stringify(params.languages)}`,
    `DEPLOY/CONFIG FILES: ${params.configAndDeployFiles.join(", ") || "None detected"}`,
    `DIRECTORY SAMPLE:
${params.directorySample.slice(0, 120).join("\n")}`,
    `DEPENDENCY MANIFESTS:
${params.dependencySnippets.join("\n\n") || "None"}`,
    `DATABASE/SCHEMA FILES:
${params.sqlAndSchemaSnippets.join("\n\n") || "None"}`,
    `ROUTES/API/CONTROLLER FILES:
${params.routeAndControllerSnippets.join("\n\n") || "None"}`,
    `AUTH/ROLE/SECURITY FILES:
${params.authAndRoleSnippets.join("\n\n") || "None"}`
  ].join("\n\n---\n\n");
  const aiProfile = await runStructuredJson({
    systemInstruction: `You are a Principal Software Architect building a factual System Knowledge Profile from static source-code inspection.
CRITICAL RULES:
- Base EVERY finding strictly on the actual file paths, manifests, SQL definitions, routes, and code excerpts supplied.
- NEVER invent tables, endpoints, frameworks, or features that do not appear in the evidence.
- Classify every detected feature status strictly as one of: "Implemented", "Partially Implemented", "Planned", "Unverified", "Not Found".
- Always cite real relative file paths from the archive in evidencePath / filePath.`,
    input: evidencePayload.slice(0, 65e3),
    schema: {
      type: "object",
      properties: {
        frameworks: { type: "array", items: { type: "string" } },
        dependencies: { type: "array", items: { type: "string" } },
        modules: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              purpose: { type: "string" },
              evidencePath: { type: "string" }
            },
            required: ["name", "purpose", "evidencePath"]
          }
        },
        databaseTables: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              columnsSummary: { type: "string" },
              relationships: { type: "string" },
              evidencePath: { type: "string" }
            },
            required: ["name", "columnsSummary", "relationships", "evidencePath"]
          }
        },
        apiEndpoints: {
          type: "array",
          items: {
            type: "object",
            properties: {
              method: { type: "string" },
              path: { type: "string" },
              purpose: { type: "string" },
              evidencePath: { type: "string" }
            },
            required: ["method", "path", "purpose", "evidencePath"]
          }
        },
        authSummary: { type: "string" },
        rolesSummary: { type: "string" },
        workflows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              steps: { type: "string" },
              evidencePath: { type: "string" }
            },
            required: ["name", "steps", "evidencePath"]
          }
        },
        features: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              status: { type: "string" },
              evidence: { type: "string" },
              filePath: { type: "string" }
            },
            required: ["name", "status", "evidence", "filePath"]
          }
        },
        architectureNotes: { type: "string" }
      },
      required: [
        "frameworks",
        "dependencies",
        "modules",
        "databaseTables",
        "apiEndpoints",
        "authSummary",
        "rolesSummary",
        "workflows",
        "features",
        "architectureNotes"
      ]
    }
  });
  return {
    archiveName: params.archiveName,
    fileCount: params.fileCount,
    totalSizeBytes: params.totalSizeBytes,
    languages: params.languages,
    ...aiProfile
  };
}
router.post("/analyze/zip-evidence", async (req, res) => {
  const schema = z.object({
    archiveName: z.string().min(1).max(240),
    fileCount: z.number().int().min(1),
    totalSizeBytes: z.number().min(0),
    skippedSecurityCount: z.number().int().min(0).default(0),
    languages: z.array(z.object({ name: z.string().max(80), files: z.number().int().min(0), percentage: z.number().min(0).max(100) })).max(30),
    configAndDeployFiles: z.array(z.string().max(300)).max(40).default([]),
    directorySample: z.array(z.string().max(300)).max(200).default([]),
    dependencySnippets: z.array(z.string().max(4e3)).max(15).default([]),
    sqlAndSchemaSnippets: z.array(z.string().max(4e3)).max(20).default([]),
    routeAndControllerSnippets: z.array(z.string().max(4e3)).max(20).default([]),
    authAndRoleSnippets: z.array(z.string().max(4e3)).max(15).default([])
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid ZIP evidence payload.", details: parsed.error.flatten() });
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
router.post("/analyze/zip", (req, res) => {
  zipUpload.single("file")(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || "ZIP upload failed." });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No ZIP archive file was uploaded." });
      return;
    }
    try {
      const inspection = await inspectZipBuffer(file.buffer);
      if (inspection.fileCount === 0) {
        res.status(400).json({ error: "The uploaded ZIP archive contains no readable project files." });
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
        authAndRoleSnippets: inspection.authAndRoleSnippets
      });
      res.json(profile);
    } catch (error) {
      const mapped = formatGeminiHttpError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
});
async function analyzeFormatProfileInput(sourceFileName, inputBlocks) {
  const result = await runStructuredJson({
    systemInstruction: `You are an Academic Thesis Formatting Compliance Analyzer.
Read the uploaded PDF document or extracted PDF text, geometry measurements, and page preview images visually and textually (including scanned pages via OCR if applicable).
CRITICAL RULES:
- NEVER assume or invent formatting rules that are not explicitly stated or visually verifiable in the supplied PDF evidence.
- If a rule is not clearly specified or is ambiguous in the PDF, write "Not specified in uploaded reference" and list it in uncertainRules so the researcher can review it.
- If a manuscript excerpt is provided, compare it strictly against the verified requirements from the PDF and list any real discrepancies.`,
    input: inputBlocks,
    schema: {
      type: "object",
      properties: {
        isScannedOcr: { type: "boolean" },
        paperSize: { type: "string" },
        margins: { type: "string" },
        fontFamily: { type: "string" },
        fontSize: { type: "string" },
        lineSpacing: { type: "string" },
        paragraphSpacing: { type: "string" },
        indentation: { type: "string" },
        headingRules: { type: "string" },
        chapterTitleRules: { type: "string" },
        pageNumbering: { type: "string" },
        headersFooters: { type: "string" },
        captionRules: { type: "string" },
        citationStyle: { type: "string" },
        referenceRules: { type: "string" },
        preliminaryPages: { type: "string" },
        appendices: { type: "string" },
        uncertainRules: { type: "array", items: { type: "string" } },
        discrepancies: {
          type: "array",
          items: {
            type: "object",
            properties: {
              location: { type: "string" },
              actualFormatting: { type: "string" },
              requiredFormatting: { type: "string" },
              severity: { type: "string" },
              suggestedCorrection: { type: "string" }
            },
            required: ["location", "actualFormatting", "requiredFormatting", "severity", "suggestedCorrection"]
          }
        },
        extractedSummary: { type: "string" }
      },
      required: [
        "isScannedOcr",
        "paperSize",
        "margins",
        "fontFamily",
        "fontSize",
        "lineSpacing",
        "paragraphSpacing",
        "indentation",
        "headingRules",
        "chapterTitleRules",
        "pageNumbering",
        "headersFooters",
        "captionRules",
        "citationStyle",
        "referenceRules",
        "preliminaryPages",
        "appendices",
        "uncertainRules",
        "discrepancies",
        "extractedSummary"
      ]
    }
  });
  return {
    sourceFileName,
    ...result
  };
}
router.post("/analyze/pdf-evidence", async (req, res) => {
  const schema = z.object({
    sourceFileName: z.string().min(1).max(240),
    pageCount: z.number().int().min(1),
    fileSizeBytes: z.number().min(0).optional(),
    paperSizeGuess: z.string().max(300).optional(),
    marginEstimates: z.string().max(600).optional(),
    detectedFonts: z.array(z.string().max(200)).max(30).default([]),
    isLikelyScanned: z.boolean().default(false),
    extractedText: z.string().max(4e4).default(""),
    pageImages: z.array(
      z.object({
        pageNumber: z.number().int().min(1),
        mimeType: z.enum(["image/jpeg", "image/png"]),
        data: z.string().min(10).max(22e5)
      })
    ).max(8).default([]),
    manuscriptExcerpt: z.string().max(15e3).default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid PDF evidence payload.", details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const inputBlocks = [];
  for (const img of d.pageImages) {
    inputBlocks.push({
      type: "image",
      mime_type: img.mimeType,
      data: img.data
    });
  }
  inputBlocks.push({
    type: "text",
    text: [
      `SOURCE PDF: ${d.sourceFileName} (${d.pageCount} pages)`,
      `MEASURED PAPER SIZE: ${d.paperSizeGuess || "Not measured"}`,
      `MEASURED MARGINS: ${d.marginEstimates || "Not measured"}`,
      `DETECTED FONTS: ${d.detectedFonts.join("; ") || "None embedded / scanned PDF"}`,
      `LIKELY SCANNED PDF: ${d.isLikelyScanned ? "Yes (use attached page preview images for OCR)" : "No (native text PDF)"}`,
      d.pageImages.length > 0 ? `ATTACHED VISUAL PREVIEW PAGES: ${d.pageImages.map((i) => i.pageNumber).join(", ")}` : "NO PREVIEW IMAGES ATTACHED",
      `EXTRACTED TEXT SAMPLE:
${d.extractedText || "[No embedded text layer detected \u2014 rely on preview images]"}`,
      d.manuscriptExcerpt ? `CURRENT MANUSCRIPT TEXT EXCERPT FOR COMPARISON:
${d.manuscriptExcerpt}` : "No manuscript excerpt was attached for comparison yet; keep discrepancies empty unless visible inside the sample itself.",
      "Extract a reusable Project Formatting Profile following all instructions."
    ].join("\n\n")
  });
  try {
    const profile = await analyzeFormatProfileInput(d.sourceFileName, inputBlocks);
    res.json(profile);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
router.post("/analyze/pdf", (req, res) => {
  pdfUpload.single("file")(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || "PDF upload failed." });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No PDF file was uploaded." });
      return;
    }
    const manuscriptExcerpt = typeof req.body?.manuscriptExcerpt === "string" ? req.body.manuscriptExcerpt.slice(0, 15e3) : "";
    try {
      const base64Data = file.buffer.toString("base64");
      const profile = await analyzeFormatProfileInput(file.originalname, [
        {
          type: "document",
          mime_type: "application/pdf",
          data: base64Data
        },
        {
          type: "text",
          text: `Analyze this uploaded academic formatting guide or sample manuscript PDF (${file.originalname}). Extract a reusable Project Formatting Profile.${manuscriptExcerpt ? `

Compare against this current manuscript text excerpt:
${manuscriptExcerpt}` : "\n\nNo manuscript excerpt was attached for comparison yet; keep discrepancies empty unless visible inside the sample itself."}`
        }
      ]);
      res.json(profile);
    } catch (error) {
      const mapped = formatGeminiHttpError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
});
router.post("/ai/consistency", async (req, res) => {
  const schema = z.object({
    projectTitle: z.string().max(240),
    objectives: z.string().max(5e3).optional(),
    chapters: z.array(
      z.object({
        code: z.string().max(40),
        title: z.string().max(200),
        plainText: z.string().max(25e3)
      })
    ),
    systemProfileSummary: z.string().max(25e3).optional(),
    referencesSummary: z.string().max(1e4).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid consistency check request." });
    return;
  }
  try {
    const chapterBlock = parsed.data.chapters.map((c) => `### ${c.code}: ${c.title}
${c.plainText.slice(0, 8e3) || "[Empty chapter]"}`).join("\n\n");
    const result = await runStructuredJson({
      systemInstruction: `You are THESISMATE AI's Manuscript & System Consistency Checker.
Audit Chapters 1 to 5 against the provided System Knowledge Profile, objectives, and references.
CRITICAL RULES:
- Identify unsupported claims, contradictions, missing documentation, inaccurate technical descriptions, or citation gaps.
- NEVER fabricate source-code evidence or citations that were not supplied.
- If no ZIP System Profile was supplied, explicitly note that code-level claims are Unverified pending ZIP upload.
- Assign severity strictly from: "Low", "Medium", "High", "Critical".`,
      input: [
        `PROJECT TITLE: ${parsed.data.projectTitle}`,
        `RESEARCH OBJECTIVES: ${parsed.data.objectives || "Not specified"}`,
        `SYSTEM KNOWLEDGE PROFILE:
${parsed.data.systemProfileSummary || "No ZIP System Profile uploaded yet."}`,
        `REFERENCES LIST:
${parsed.data.referencesSummary || "No references added yet."}`,
        `MANUSCRIPT CHAPTERS:
${chapterBlock}`
      ].join("\n\n---\n\n"),
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          chapterScores: {
            type: "array",
            items: {
              type: "object",
              properties: {
                chapter: { type: "string" },
                alignmentNote: { type: "string" },
                issueCount: { type: "number" },
                status: { type: "string" }
              },
              required: ["chapter", "alignmentNote", "issueCount", "status"]
            }
          },
          findings: {
            type: "array",
            items: {
              type: "object",
              properties: {
                severity: { type: "string" },
                chapter: { type: "string" },
                category: { type: "string" },
                explanation: { type: "string" },
                evidence: { type: "string" },
                recommendedCorrection: { type: "string" }
              },
              required: ["severity", "chapter", "category", "explanation", "evidence", "recommendedCorrection"]
            }
          }
        },
        required: ["summary", "chapterScores", "findings"]
      }
    });
    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
router.post("/ai/evaluate", async (req, res) => {
  const schema = z.object({
    projectTitle: z.string().max(240),
    wordCounts: z.array(z.object({ code: z.string(), title: z.string(), wordCount: z.number(), excerpt: z.string().max(4e3) })),
    hasSystemProfile: z.boolean(),
    hasFormatProfile: z.boolean(),
    referenceCount: z.number(),
    resolvedTaskCount: z.number(),
    openCriticalCount: z.number(),
    consistencySummary: z.string().max(4e3).optional(),
    formatSummary: z.string().max(3e3).optional(),
    systemSummary: z.string().max(4e3).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid evaluation payload." });
    return;
  }
  try {
    const result = await runStructuredJson({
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
        type: "object",
        properties: {
          overallScore: { type: "number" },
          evidenceSummary: { type: "string" },
          scores: {
            type: "array",
            items: {
              type: "object",
              properties: {
                dimension: { type: "string" },
                score: { type: "number" },
                calculationBasis: { type: "string" },
                supportingEvidence: { type: "string" },
                priorityAction: { type: "string" }
              },
              required: ["dimension", "score", "calculationBasis", "supportingEvidence", "priorityAction"]
            }
          }
        },
        required: ["overallScore", "evidenceSummary", "scores"]
      }
    });
    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
router.post("/ai/defense", async (req, res) => {
  const schema = z.object({
    mode: z.enum(["question", "evaluate"]),
    panelistRole: z.enum([
      "General Panelist",
      "Technical Panelist",
      "Research Methodology Panelist",
      "Database and Architecture Panelist",
      "System Analyst Panelist",
      "Critical Examiner"
    ]),
    focusTopic: z.string().min(2).max(200),
    projectTitle: z.string().max(240),
    manuscriptContext: z.string().max(18e3).optional(),
    systemContext: z.string().max(1e4).optional(),
    previousQuestions: z.array(z.string().max(600)).max(20).optional(),
    question: z.string().max(2e3).optional(),
    userAnswer: z.string().max(6e3).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid defense simulator payload." });
    return;
  }
  const d = parsed.data;
  try {
    if (d.mode === "question") {
      const result2 = await runStructuredJson({
        systemInstruction: `You are acting strictly as a "${d.panelistRole}" in a formal academic thesis defense panel.
Ask ONE sharp, realistic, evidence-grounded defense question focused on "${d.focusTopic}".
Reference actual manuscript details or system architecture details when supplied. Do not repeat previously asked questions. Do not invent features not present in the context.`,
        input: `PROJECT: ${d.projectTitle}
MANUSCRIPT CONTEXT:
${d.manuscriptContext || "None supplied yet"}

SYSTEM CONTEXT:
${d.systemContext || "No ZIP System Profile uploaded yet"}

PREVIOUSLY ASKED:
${(d.previousQuestions ?? []).join("\n") || "None"}`,
        schema: {
          type: "object",
          properties: {
            question: { type: "string" },
            intent: { type: "string", description: "What competency the panelist is testing." },
            evidenceReferenced: { type: "string", description: "Manuscript/code element this question draws from." }
          },
          required: ["question", "intent", "evidenceReferenced"]
        }
      });
      res.json(result2);
      return;
    }
    if (!d.question || !d.userAnswer) {
      res.status(400).json({ error: "Question and student answer are required for evaluation." });
      return;
    }
    const result = await runStructuredJson({
      systemInstruction: `You are a "${d.panelistRole}" evaluating a candidate's thesis defense answer.
Score strictly and constructively from 0 to 100 across accuracy, completeness, technical understanding, clarity, and relevance. Do not fabricate project evidence.`,
      input: `PROJECT: ${d.projectTitle}
QUESTION: ${d.question}
CANDIDATE ANSWER: ${d.userAnswer}

MANUSCRIPT CONTEXT:
${d.manuscriptContext || "None"}

SYSTEM CONTEXT:
${d.systemContext || "None"}`,
      schema: {
        type: "object",
        properties: {
          score: { type: "number" },
          criteria: {
            type: "object",
            properties: {
              accuracy: { type: "number" },
              completeness: { type: "number" },
              technicalUnderstanding: { type: "number" },
              clarity: { type: "number" },
              relevance: { type: "number" }
            },
            required: ["accuracy", "completeness", "technicalUnderstanding", "clarity", "relevance"]
          },
          feedback: { type: "string" },
          missingPoints: { type: "array", items: { type: "string" } },
          suggestedImprovements: { type: "array", items: { type: "string" } },
          supportingEvidence: { type: "string" }
        },
        required: [
          "score",
          "criteria",
          "feedback",
          "missingPoints",
          "suggestedImprovements",
          "supportingEvidence"
        ]
      }
    });
    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
router.post("/ai/figure-prompt", async (req, res) => {
  const schema = z.object({
    projectTitle: z.string().max(240),
    figureNumber: z.string().min(1).max(40),
    title: z.string().min(2).max(200),
    diagramType: z.enum([
      "System Architecture",
      "Use Case Diagram",
      "ERD",
      "DFD",
      "Context Diagram",
      "Flowchart",
      "Activity Diagram",
      "Sequence Diagram",
      "Deployment Diagram",
      "Class Diagram",
      "Network Diagram",
      "System Workflow"
    ]),
    placement: z.string().max(200),
    visualStyle: z.string().max(500).optional(),
    systemContext: z.string().max(15e3).optional(),
    customNotes: z.string().max(4e3).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid figure prompt request." });
    return;
  }
  const d = parsed.data;
  try {
    const result = await runStructuredJson({
      systemInstruction: `You are a Technical Documentation & Diagram Architect.
Generate a complete, editable diagram specification including:
1. Detailed diagram-generation prompt (including figure number, title, components, relationships, data flows, labels, layout, visual style, and manuscript placement).
2. Concise components & relationships summary.
3. Valid, syntactically clean Mermaid diagram source (NO markdown code fences, pure Mermaid code only!).
4. Valid PlantUML diagram source (@startuml ... @enduml, NO markdown code fences).

CRITICAL RULE:
- NEVER invent system components, database tables, or relationships that are not supported by the supplied System Context or custom notes. If details are minimal, use clearly labeled generic placeholders matching the user's notes and explicitly note what should be confirmed.`,
      input: `PROJECT: ${d.projectTitle}
FIGURE: ${d.figureNumber} \u2014 ${d.title}
TYPE: ${d.diagramType}
PLACEMENT: ${d.placement}
VISUAL STYLE: ${d.visualStyle || "Clean flat academic monochrome with subtle indigo accents, white background, crisp vector lines, legible sans-serif labels"}
SYSTEM CONTEXT:
${d.systemContext || "No System Knowledge Profile uploaded yet."}
USER NOTES:
${d.customNotes || "None"}`,
      schema: {
        type: "object",
        properties: {
          promptText: { type: "string" },
          components: { type: "string" },
          mermaidSource: { type: "string" },
          plantUmlSource: { type: "string" }
        },
        required: ["promptText", "components", "mermaidSource", "plantUmlSource"]
      }
    });
    res.json(result);
  } catch (error) {
    const mapped = formatGeminiHttpError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
var aiRoutes_default = router;

// server/app.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path2.dirname(__filename);
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var cachedCerts = null;
var certsExpiresAtMs = 0;
function resolveFirebaseProjectId() {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  if (process.env.VITE_FIREBASE_PROJECT_ID) {
    return process.env.VITE_FIREBASE_PROJECT_ID;
  }
  const candidates = [
    path2.resolve(__dirname, "../firebase-applet-config.json"),
    path2.resolve(process.cwd(), "firebase-applet-config.json")
  ];
  for (const configPath of candidates) {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
      if (parsed.projectId) {
        return parsed.projectId;
      }
    }
  }
  throw new Error("Firebase projectId is not configured. Ensure firebase-applet-config.json is present or FIREBASE_PROJECT_ID is set.");
}
async function getGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < certsExpiresAtMs) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public signing certificates (${res.status}).`);
  }
  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = certs;
  certsExpiresAtMs = now + Math.max(60, Math.min(maxAgeSec, 86400)) * 1e3;
  return certs;
}
function decodeBase64UrlJson(segment) {
  const json = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(json);
}
async function verifyFirebaseIdToken(token, projectId) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed token.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error("Malformed token segments.");
  }
  const header = decodeBase64UrlJson(headerB64);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("Invalid token algorithm or key id.");
  }
  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Signing certificate not found for token.");
  }
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(signatureB64, "base64url");
  const isValidSig = verifier.verify(certPem, signature);
  if (!isValidSig) {
    throw new Error("Invalid token signature.");
  }
  const payload = decodeBase64UrlJson(payloadB64);
  const nowSec = Math.floor(Date.now() / 1e3);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("Token expired.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 30) {
    throw new Error("Token issued in the future.");
  }
  if (payload.aud !== projectId) {
    throw new Error("Token audience mismatch.");
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error("Token issuer mismatch.");
  }
  if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128) {
    throw new Error("Invalid token subject.");
  }
  if (typeof payload.auth_time === "number" && payload.auth_time > nowSec + 30) {
    throw new Error("Invalid auth_time.");
  }
  return { uid: payload.sub, email: payload.email };
}
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Missing authentication token." });
    return;
  }
  let projectId;
  try {
    projectId = resolveFirebaseProjectId();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Firebase projectId is not configured.";
    res.status(500).json({ error: message });
    return;
  }
  try {
    const decoded = await verifyFirebaseIdToken(token, projectId);
    req.userUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: "Session expired or invalid token. Please sign in again." });
  }
}
function createApiRouter() {
  const api = express2.Router();
  api.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "thesismate-ai" });
  });
  api.use("/", requireAuth, aiRoutes_default);
  return api;
}
function apiErrorHandler(err, _req, res, _next) {
  res.status(500).json({ error: err.message || "Internal server error." });
}

// server/vercelEntry.ts
if (!process.env.FIREBASE_PROJECT_ID && firebase_applet_config_default?.projectId) {
  process.env.FIREBASE_PROJECT_ID = firebase_applet_config_default.projectId;
}
var app = express3();
app.use((req, _res, next) => {
  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("application/json") && req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    req._body = true;
  }
  next();
});
app.use(express3.json({ limit: "5mb" }));
app.use("/api", createApiRouter());
app.use(apiErrorHandler);
function handler(req, res) {
  try {
    app(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected serverless handler failure.";
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    }
  }
}
export {
  handler as default
};
