import JSZip from 'jszip';

export interface ClientZipInspectionResult {
  archiveName: string;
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

const MAX_SINGLE_FILE_READ_BYTES = 180 * 1024;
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

function normalizePosix(raw: string): string {
  const parts = raw.replace(/\\/g, '/').split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function isSafeRelativePath(entryName: string): boolean {
  if (!entryName || entryName.includes('\0')) return false;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryName)) return false;
  const cleaned = entryName.replace(/\\/g, '/');
  if (cleaned.split('/').some((seg) => seg === '..')) return false;
  return true;
}

function shouldIgnore(normalizedPath: string): boolean {
  const lower = normalizedPath.toLowerCase();
  return IGNORED_DIRS.some((dir) => lower.startsWith(dir) || lower.includes(`/${dir}`));
}

function getExt(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.blade.php')) return '.blade.php';
  const base = lower.slice(lower.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot) : '';
}

function detectLanguage(filePath: string): string | null {
  return LANG_MAP[getExt(filePath)] ?? null;
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + '\n... [truncated]';
}

export async function inspectZipFileInBrowser(
  file: File,
  onProgress?: (stage: string, percent: number) => void,
): Promise<ClientZipInspectionResult> {
  onProgress?.('Reading ZIP directory locally (skipping dependencies & binaries)...', 10);

  const zip = await JSZip.loadAsync(file, { checkCRC32: false });
  const entries = Object.values(zip.files);

  let fileCount = 0;
  let totalSizeBytes = 0;
  let skippedSecurityCount = 0;
  const langCounts = new Map<string, number>();
  const detectedManifests: string[] = [];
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

    const cleanPath = normalizePosix(entry.name);
    if (!cleanPath || shouldIgnore(cleanPath)) continue;

    fileCount += 1;
    const approxSize = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    if (approxSize > 0) {
      totalSizeBytes += approxSize;
    }

    if (directorySample.length < 160) {
      directorySample.push(cleanPath);
    }

    const lang = detectLanguage(cleanPath);
    if (lang) {
      langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
    }

    const lower = cleanPath.toLowerCase();
    const base = lower.slice(lower.lastIndexOf('/') + 1);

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

    if (isDeployConfig) configAndDeployFiles.push(cleanPath);
    if (isManifest) detectedManifests.push(cleanPath);

    if (approxSize <= MAX_SINGLE_FILE_READ_BYTES) {
      if (isManifest && manifestTargets.length < 10) {
        manifestTargets.push({ entry, path: cleanPath, approxSize });
      } else if (isSchemaOrSql && schemaTargets.length < 16) {
        schemaTargets.push({ entry, path: cleanPath, approxSize });
      } else if (isRouteOrController && routeTargets.length < 16) {
        routeTargets.push({ entry, path: cleanPath, approxSize });
      } else if (isAuthOrRole && authTargets.length < 12) {
        authTargets.push({ entry, path: cleanPath, approxSize });
      }
    }
  }

  onProgress?.(`Extracting key code evidence from ${fileCount.toLocaleString()} project files...`, 45);

  const readGroup = async (
    items: { entry: JSZip.JSZipObject; path: string; approxSize: number }[],
    maxLen: number,
  ): Promise<string[]> => {
    const settled = await Promise.all(
      items.map(async ({ entry, path: cleanPath, approxSize }) => {
        try {
          const text = await entry.async('string');
          if (text.includes('\0')) return null;
          if (approxSize === 0) {
            totalSizeBytes += text.length;
          }
          return `FILE: ${cleanPath}\n${truncateText(text, maxLen)}`;
        } catch {
          return null;
        }
      }),
    );
    return settled.filter((item): item is string => item !== null);
  };

  const [dependencySnippets, sqlAndSchemaSnippets, routeAndControllerSnippets, authAndRoleSnippets] =
    await Promise.all([
      readGroup(manifestTargets, 2000),
      readGroup(schemaTargets, 1600),
      readGroup(routeTargets, 1600),
      readGroup(authTargets, 1500),
    ]);

  onProgress?.('Evidence extracted — sending compact summary for System Knowledge Profile...', 75);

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
    archiveName: file.name,
    fileCount,
    totalSizeBytes,
    languages,
    detectedManifests: detectedManifests.slice(0, 20),
    dependencySnippets,
    sqlAndSchemaSnippets,
    routeAndControllerSnippets,
    authAndRoleSnippets,
    configAndDeployFiles: configAndDeployFiles.slice(0, 25),
    directorySample,
    skippedSecurityCount,
  };
}
