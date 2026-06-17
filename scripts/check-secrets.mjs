import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT_DIR = process.cwd();
const STAGED_ONLY = process.argv.includes("--staged");

const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".claude",
  "node_modules",
  "dist",
  "build",
  "coverage",
  "out",
  "vendor"
]);

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".pdf",
  ".zip",
  ".gz",
  ".tar",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot"
]);

const LINE_ALLOW_MARKER = "secret-scan: allow";
const FILE_ALLOW_MARKER = "secret-scan: allow-file";

const SECRET_PATTERNS = [
  {
    id: "openai-api-key",
    regex: /\bsk-[A-Za-z0-9]{20,}\b/g
  },
  {
    id: "anthropic-api-key",
    regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g
  },
  {
    id: "google-api-key",
    regex: /\bAIza[0-9A-Za-z\-_]{20,}\b/g
  },
  {
    id: "aws-access-key",
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g
  },
  {
    id: "github-token",
    regex: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g
  },
  {
    id: "slack-token",
    regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g
  },
  {
    id: "private-key",
    regex: /-----BEGIN(?: [A-Z]+)* PRIVATE KEY-----/g
  },
  {
    id: "hardcoded-bearer-token",
    regex: /\bAuthorization\b\s*[:=]\s*["'`]Bearer\s+[A-Za-z0-9._\-+/=]{12,}["'`]/g
  },
  {
    id: "generic-secret-assignment",
    regex: /\b[A-Za-z_$][\w$.-]*(?:api[_-]?key|secret|token|password|client[_-]?secret|access[_-]?token|auth[_-]?token|private[_-]?key)[\w$.-]*\s*[:=]\s*["'`][A-Za-z0-9._\-+/=:]{12,}["'`]/gi
  }
];

async function main() {
  const relativePaths = STAGED_ONLY ? getStagedFiles() : await walkFiles(ROOT_DIR);
  const findings = [];

  for (const relativePath of relativePaths) {
    if (!relativePath || shouldSkipPath(relativePath)) {
      continue;
    }

    const absolutePath = path.join(ROOT_DIR, relativePath);
    const stat = await safeStat(absolutePath);
    if (!stat || !stat.isFile()) {
      continue;
    }

    const content = await fs.readFile(absolutePath, "utf8").catch(() => null);
    if (!content || content.includes(FILE_ALLOW_MARKER)) {
      continue;
    }

    if (looksBinary(content)) {
      continue;
    }

    findings.push(...scanFile(relativePath, content));
  }

  if (findings.length === 0) {
    console.log(
      STAGED_ONLY
        ? "Secret scan passed for staged files."
        : "Secret scan passed."
    );
    return;
  }

  console.error("Potential secrets detected:");
  for (const finding of findings) {
    console.error(
      `- ${finding.path}:${finding.line} [${finding.id}] ${finding.preview}`
    );
  }
  console.error(
    `If a match is intentional, add "${LINE_ALLOW_MARKER}" to that line or "${FILE_ALLOW_MARKER}" to the file.`
  );
  process.exitCode = 1;
}

function getStagedFiles() {
  const output = execFileSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR"],
    {
      cwd: ROOT_DIR,
      encoding: "utf8"
    }
  );

  return output
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

async function walkFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nestedPaths = await Promise.all(
    entries.map(async (entry) => {
      const absolutePath = path.join(directory, entry.name);
      const relativePath = path.relative(ROOT_DIR, absolutePath);

      if (entry.isDirectory()) {
        if (IGNORED_DIRECTORIES.has(entry.name)) {
          return [];
        }
        return walkFiles(absolutePath);
      }

      return [relativePath];
    })
  );

  return nestedPaths.flat();
}

function shouldSkipPath(relativePath) {
  const normalizedPath = relativePath.split(path.sep).join("/");
  const parts = normalizedPath.split("/");
  const extension = path.extname(normalizedPath).toLowerCase();

  if (parts.some((part) => IGNORED_DIRECTORIES.has(part))) {
    return true;
  }

  return BINARY_EXTENSIONS.has(extension);
}

async function safeStat(filePath) {
  try {
    return await fs.stat(filePath);
  } catch {
    return null;
  }
}

function looksBinary(content) {
  return content.includes("\u0000");
}

function scanFile(relativePath, content) {
  const findings = [];
  const lines = content.split(/\r?\n/);

  for (const pattern of SECRET_PATTERNS) {
    for (const match of content.matchAll(pattern.regex)) {
      const matchIndex = match.index ?? 0;
      const { lineNumber, lineText } = getLineInfo(lines, content, matchIndex);

      if (lineText.includes(LINE_ALLOW_MARKER)) {
        continue;
      }

      findings.push({
        id: pattern.id,
        path: relativePath,
        line: lineNumber,
        preview: redact(lineText.trim())
      });
    }
  }

  return dedupeFindings(findings);
}

function getLineInfo(lines, content, matchIndex) {
  let runningLength = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const lineText = lines[index];
    const nextLength = runningLength + lineText.length + 1;
    if (matchIndex < nextLength) {
      return {
        lineNumber: index + 1,
        lineText
      };
    }
    runningLength = nextLength;
  }

  return {
    lineNumber: lines.length,
    lineText: lines.at(-1) || ""
  };
}

function redact(lineText) {
  return lineText.replace(/[A-Za-z0-9][A-Za-z0-9._\-+/=]{10,}/g, (value) => {
    if (value.length <= 8) {
      return "***";
    }
    return `${value.slice(0, 4)}...${value.slice(-4)}`;
  });
}

function dedupeFindings(findings) {
  const seen = new Set();
  return findings.filter((finding) => {
    const key = `${finding.path}:${finding.line}:${finding.id}:${finding.preview}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

await main();
