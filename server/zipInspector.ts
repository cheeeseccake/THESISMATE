import JSZip from 'jszip';
import path from 'node:path';

export interface ZipInspectionResult {
  fileCount: number;
  totalSizeBytes: number;
  languages: { name: string; files: number; percentage: number }[];
  detectedManifests: string[];
  dependencySnippets: string[];
  sqlAndSchemaSnippets: string[];
  routeAndControllerSnippets: string[];
  authAndRoleSnippets: string[];
  configAndDeployFiles: string[];
  directorySample: string[];
  skippedSecurityCount: number;
}

const MAX_SINGLE_FILE_READ_BYTES = 180 * 1024; // 180 KB per inspected text file snippet

const IGNORED_DIRS = [
  'node_modules/',
  'vendor/',
  '.git/',
  'dist/',
  'build/',
  '.next/',
  '__pycache__/',
  '.venv/',
  'storage/framework/',
  'storage/logs/',
  'bootstrap/cache/',
];

const LANG_MAP: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript (React)',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript (React)',
  '.php': 'PHP',
  '.py': 'Python',
  '.java': 'Java',
  '.cs': 'C#',
  '.go': 'Go',
  '.rb': 'Ruby',
  '.sql': 'SQL',
  '.html': 'HTML',
  '.css': 'CSS',
  '.scss': 'SCSS',
  '.vue': 'Vue',
  '.svelte': 'Svelte',
  '.dart': 'Dart',
  '.kt': 'Kotlin',
  '.swift': 'Swift',
  '.json': 'JSON',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.xml': 'XML',
  '.prisma': 'Prisma Schema',
  '.blade.php': 'Blade Template',
};

function isSafeRelativePath(entryName: string): boolean {
  if (!entryName || entryName.includes('\0')) return false;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryName)) return false;
  const normalized = path.posix.normalize(entryName.replaceAll('\\', '/'));
  if (normalized.startsWith('../') || normalized === '..') return false;
  return true;
}

function shouldIgnore(normalizedPath: string): boolean {
  const lower = normalizedPath.toLowerCase();
  return IGNORED_DIRS.some((dir) => lower.startsWith(dir) || lower.includes(`/${dir}`));
}

function detectLanguage(filePath: string): string | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.blade.php')) return 'Blade Template';
  const ext = path.posix.extname(lower);
  return LANG_MAP[ext] ?? null;
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + '\n... [truncated]';
}

export async function inspectZipBuffer(buffer: Buffer): Promise<ZipInspectionResult> {
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: false });
  const entries = Object.values(zip.files);

  let fileCount = 0;
  let totalSizeBytes = 0;
  let skippedSecurityCount = 0;
  const langCounts = new Map<string, number>();
  const detectedManifests: string[] = [];
  const dependencySnippets: string[] = [];
  const sqlAndSchemaSnippets: string[] = [];
  const routeAndControllerSnippets: string[] = [];
  const authAndRoleSnippets: string[] = [];
  const configAndDeployFiles: string[] = [];
  const directorySample: string[] = [];

  const manifestTargets: { entry: JSZip.JSZipObject; path: string; approxSize: number }[] = [];
  const schemaTargets: { entry: JSZip.JSZipObject; path: string; approxSize: number }[] = [];
  const routeTargets: { entry: JSZip.JSZipObject; path: string; approxSize: number }[] = [];
  const authTargets: { entry: JSZip.JSZipObject; path: string; approxSize: number }[] = [];

  for (const entry of entries) {
    if (entry.dir) continue;
    if (!isSafeRelativePath(entry.name)) {
      skippedSecurityCount += 1;
      continue;
    }

    const cleanPath = path.posix.normalize(entry.name.replaceAll('\\', '/'));
    if (shouldIgnore(cleanPath)) continue;

    fileCount += 1;
    // Note: JSZip stores uncompressed size inside internal _data metadata when present
    const approxSize = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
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

    const isManifest =
      base === 'package.json' ||
      base === 'composer.json' ||
      base === 'requirements.txt' ||
      base === 'pyproject.toml' ||
      base === 'pom.xml' ||
      base === 'build.gradle' ||
      base === 'go.mod' ||
      base === 'pubspec.yaml' ||
      base === 'cargo.toml';

    const isDeployConfig =
      base === 'dockerfile' ||
      base.startsWith('docker-compose') ||
      base === 'vercel.json' ||
      base === 'netlify.toml' ||
      base === 'firebase.json' ||
      base === 'firestore.rules' ||
      base === 'nginx.conf' ||
      lower.includes('.github/workflows/');

    const isSchemaOrSql =
      base.endsWith('.sql') ||
      base.endsWith('.prisma') ||
      lower.includes('/migrations/') ||
      lower.includes('database/migrations') ||
      base === 'schema.ts' ||
      base === 'schema.js' ||
      base === 'models.py' ||
      lower.includes('/models/') ||
      lower.includes('/entities/');

    const isRouteOrController =
      lower.includes('/routes/') ||
      lower.includes('/controllers/') ||
      lower.includes('/api/') ||
      base === 'server.ts' ||
      base === 'server.js' ||
      base === 'app.py' ||
      base === 'urls.py' ||
      base === 'views.py';

    const isAuthOrRole =
      lower.includes('auth') ||
      lower.includes('middleware') ||
      lower.includes('permission') ||
      lower.includes('policy') ||
      lower.includes('policies') ||
      lower.includes('role') ||
      lower.includes('sanctum') ||
      lower.includes('guard');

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

  const readGroup = async (
    items: { entry: JSZip.JSZipObject; path: string; approxSize: number }[],
    maxLen: number,
  ): Promise<string[]> => {
    const results = await Promise.all(
      items.map(async ({ entry, path: cleanPath, approxSize }) => {
        try {
          const text = await entry.async('string');
          if (text.includes('\0')) return null;
          if (approxSize === 0) {
            totalSizeBytes += Buffer.byteLength(text, 'utf8');
          }
          return `FILE: ${cleanPath}\n${truncateText(text, maxLen)}`;
        } catch {
          return null;
        }
      }),
    );
    return results.filter((item): item is string => item !== null);
  };

  const [mSnips, sSnips, rSnips, aSnips] = await Promise.all([
    readGroup(manifestTargets, 2200),
    readGroup(schemaTargets, 1800),
    readGroup(routeTargets, 1800),
    readGroup(authTargets, 1600),
  ]);

  dependencySnippets.push(...mSnips);
  sqlAndSchemaSnippets.push(...sSnips);
  routeAndControllerSnippets.push(...rSnips);
  authAndRoleSnippets.push(...aSnips);

  const totalLangFiles = Array.from(langCounts.values()).reduce((sum, n) => sum + n, 0) || 1;
  const languages = Array.from(langCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([name, files]) => ({
      name,
      files,
      percentage: Math.round((files / totalLangFiles) * 100),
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
    skippedSecurityCount,
  };
}
