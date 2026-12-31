const MAX_DOC_CHARS = 16000;
const REQUEST_TIMEOUT_MS = 15000;
const VALID_CATEGORIES = ['Coding', 'Design', 'DevOps', 'Research', 'General'];

export class GitHubImportError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'GitHubImportError';
    this.statusCode = statusCode;
  }
}

/**
 * Parses and validates a GitHub URL (repo root, /tree/branch/subpath, or /blob/branch/file).
 */
export function parseGitHubUrl(rawUrl) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    throw new GitHubImportError('Vui lòng nhập link GitHub.', 400);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new GitHubImportError('Link GitHub không hợp lệ.', 400);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new GitHubImportError('Link GitHub phải dùng http:// hoặc https://.', 400);
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new GitHubImportError('Chỉ hỗ trợ link từ github.com.', 400);
  }

  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) {
    throw new GitHubImportError('Link GitHub cần có dạng https://github.com/owner/repo.', 400);
  }

  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!owner || !repo) {
    throw new GitHubImportError('Không xác định được owner/repo từ link GitHub.', 400);
  }

  let kind = 'repo';
  let branch = '';
  let subpath = '';

  if (parts.length >= 4 && (parts[2] === 'tree' || parts[2] === 'blob')) {
    kind = parts[2];
    branch = parts[3];
    subpath = parts.slice(4).join('/');
  }

  return {
    owner,
    repo,
    kind,
    branch,
    subpath,
    canonicalUrl: `https://github.com/${owner}/${repo}${
      kind !== 'repo' && branch ? `/${kind}/${branch}${subpath ? `/${subpath}` : ''}` : ''
    }`,
  };
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildGitHubHeaders(accept = 'application/vnd.github+json') {
  const headers = {
    Accept: accept,
    'User-Agent': 'My-DevTools-Skill-Importer/1.0',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }
  return headers;
}

async function fetchRepoMetadata(owner, repo) {
  try {
    const res = await fetchWithTimeout(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: buildGitHubHeaders(),
    });
    if (res.status === 404) {
      throw new GitHubImportError('Không tìm thấy repository trên GitHub (404).', 404);
    }
    if (!res.ok) {
      return null;
    }
    return await res.json();
  } catch (err) {
    if (err instanceof GitHubImportError) throw err;
    return null;
  }
}

async function fetchRawFile(owner, repo, branch, filePath) {
  const cleanPath = filePath.replace(/^\/+/, '');
  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${cleanPath}`;
  try {
    const res = await fetchWithTimeout(rawUrl, {
      headers: { 'User-Agent': 'My-DevTools-Skill-Importer/1.0' },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.trim() ? text : null;
  } catch {
    return null;
  }
}

async function fetchGitHubDocuments(parsed, meta) {
  const branches = [...new Set([parsed.branch, meta?.default_branch, 'main', 'master'].filter(Boolean))];
  const candidates = [];

  if (parsed.kind === 'blob' && parsed.subpath) {
    candidates.push(parsed.subpath);
    const parentDir = parsed.subpath.includes('/')
      ? parsed.subpath.slice(0, parsed.subpath.lastIndexOf('/'))
      : '';
    if (parentDir) {
      candidates.push(`${parentDir}/SKILL.md`, `${parentDir}/README.md`);
    }
  } else if (parsed.kind === 'tree' && parsed.subpath) {
    candidates.push(`${parsed.subpath}/SKILL.md`, `${parsed.subpath}/README.md`, `${parsed.subpath}/skill.md`);
  }

  candidates.push('SKILL.md', 'README.md', 'readme.md');
  const uniqueCandidates = [...new Set(candidates)];

  let skillDoc = '';
  let readmeDoc = '';

  for (const branch of branches) {
    for (const filePath of uniqueCandidates) {
      const content = await fetchRawFile(parsed.owner, parsed.repo, branch, filePath);
      if (!content) continue;

      const lower = filePath.toLowerCase();
      if (lower.endsWith('skill.md') && !skillDoc) {
        skillDoc = content;
      } else if (!readmeDoc) {
        readmeDoc = content;
      }

      if (skillDoc && readmeDoc) break;
    }
    if (skillDoc || readmeDoc) break;
  }

  const combined = [
    skillDoc ? `=== SKILL.md ===\n${skillDoc}` : '',
    readmeDoc ? `=== README / DOC ===\n${readmeDoc}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, MAX_DOC_CHARS);

  return {
    skillDoc,
    readmeDoc,
    combined,
  };
}

function parseYamlFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && val) data[key] = val;
  }
  return data;
}

function extractInstallCommand(text, parsed) {
  const patterns = [
    /npx\s+skills\s+add\s+[^\r\n`]+/i,
    /npx\s+agentskillsforall\s+add\s+[^\r\n`]+/i,
    /\/plugin\s+install\s+[^\r\n`]+/i,
    /npm\s+(?:install|i)\s+[^\r\n`]+/i,
    /pnpm\s+add\s+[^\r\n`]+/i,
    /git\s+clone\s+[^\r\n`]+/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[0].trim();
  }
  const subpathMatch = parsed.subpath?.match(/skills\/([^/]+)/i);
  if (subpathMatch) {
    return `npx skills add ${parsed.owner}/${parsed.repo} --skill ${subpathMatch[1]}`;
  }
  return `npx skills add ${parsed.owner}/${parsed.repo}`;
}

function inferCategory(text, topics = []) {
  const haystack = `${text} ${topics.join(' ')}`.toLowerCase();
  if (/\b(ui|ux|design|css|tailwind|figma|frontend|animation|typography)\b/.test(haystack)) {
    return 'Design';
  }
  if (/\b(docker|kubernetes|ci\/cd|deploy|terraform|devops|nginx|linux|cloud)\b/.test(haystack)) {
    return 'DevOps';
  }
  if (/\b(research|paper|analysis|scrape|search|benchmark|docs)\b/.test(haystack)) {
    return 'Research';
  }
  if (/\b(code|coding|debug|refactor|test|lint|git|typescript|javascript|python|cli)\b/.test(haystack)) {
    return 'Coding';
  }
  return 'General';
}

function formatTitleCase(slug) {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

function extractWithParser(parsed, meta, docsBundle) {
  const primaryDoc = docsBundle.skillDoc || docsBundle.readmeDoc || '';
  const fm = parseYamlFrontmatter(docsBundle.skillDoc || primaryDoc);

  const subName = parsed.subpath ? parsed.subpath.split('/').filter(Boolean).pop() : '';
  const rawName = fm.name || (subName && subName !== 'SKILL.md' ? subName : parsed.repo);
  const name = formatTitleCase(rawName).slice(0, 160);

  const summary = (fm.description || meta?.description || `Skill từ GitHub ${parsed.owner}/${parsed.repo}.`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);

  const install_command = extractInstallCommand(primaryDoc, parsed).slice(0, 500);
  const topics = Array.isArray(meta?.topics) ? meta.topics : [];
  const category = inferCategory(`${name} ${summary} ${primaryDoc.slice(0, 1500)}`, topics);
  const tags = [...new Set([parsed.repo, ...topics].map((t) => t.toLowerCase()).filter(Boolean))]
    .slice(0, 6)
    .join(', ');

  const cleanDoc = primaryDoc.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, '').trim();
  const docs = (cleanDoc || summary).slice(0, 50000);

  return {
    name,
    category,
    summary,
    install_command,
    tags,
    source_url: parsed.canonicalUrl,
    docs,
  };
}

async function extractWithGemini(parsed, meta, docsBundle) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const configuredModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite')
    .trim()
    .replace(/^models\//, '');
  const candidateModels = [...new Set([configuredModel, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'])];

  const prompt = [
    'Bạn là trợ lý trích xuất dữ liệu AI Agent Skill từ GitHub.',
    'Hãy phân tích tài liệu dưới đây và trả về DUY NHẤT JSON hợp lệ với các trường:',
    '- "name": tên skill ngắn gọn (tiếng Anh hoặc tên gốc, <= 80 ký tự).',
    `- "category": chọn 1 trong: ${VALID_CATEGORIES.join(', ')}.`,
    '- "summary": mô tả ngắn gọn bằng tiếng Việt (<= 240 ký tự).',
    '- "install_command": 1 lệnh cài đặt/chạy ngắn gọn nhất (ưu tiên npx skills add ... hoặc lệnh CLI chính trong tài liệu; nếu không có thì để chuỗi rỗng).',
    '- "tags": chuỗi các tag cách nhau bằng dấu phẩy (tối đa 5 tag, chữ thường).',
    '- "docs": hướng dẫn cài đặt, cách dùng và lưu ý chính bằng tiếng Việt rõ ràng, súc tích (dạng plain text/markdown gọn).',
    '',
    `GitHub URL: ${parsed.canonicalUrl}`,
    `Repo Description: ${meta?.description || '(không có)'}`,
    `Topics: ${Array.isArray(meta?.topics) ? meta.topics.join(', ') : '(không có)'}`,
    '',
    'Nội dung tài liệu:',
    docsBundle.combined,
  ].join('\n');

  let data = null;
  let lastError = null;

  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (res.ok) {
      data = await res.json();
      break;
    }

    const errText = await res.text().catch(() => '');
    lastError = new Error(`Gemini API HTTP ${res.status} (${model}): ${errText.slice(0, 200)}`);
    if (res.status !== 404 && res.status !== 503) {
      throw lastError;
    }
  }

  if (!data) {
    throw lastError || new Error('Gemini API unavailable');
  }
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) {
    throw new Error('Gemini returned empty response');
  }

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  const parsedJson = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);

  return {
    name: String(parsedJson.name || '').trim(),
    category: VALID_CATEGORIES.includes(parsedJson.category) ? parsedJson.category : 'Coding',
    summary: String(parsedJson.summary || '').trim(),
    install_command: String(parsedJson.install_command || '').trim(),
    tags: String(parsedJson.tags || '').trim(),
    source_url: parsed.canonicalUrl,
    docs: String(parsedJson.docs || '').trim(),
  };
}

/**
 * Fetches GitHub repo/skill docs and extracts structured skill fields for preview before saving.
 */
export async function importSkillFromGitHub(rawUrl) {
  const parsed = parseGitHubUrl(rawUrl);
  const meta = await fetchRepoMetadata(parsed.owner, parsed.repo);
  const docsBundle = await fetchGitHubDocuments(parsed, meta);

  if (!docsBundle.combined && !meta?.description) {
    throw new GitHubImportError(
      'Không tìm thấy SKILL.md hoặc README.md trong repository GitHub này.',
      404
    );
  }

  if ((process.env.GEMINI_API_KEY || '').trim()) {
    try {
      const aiSkill = await extractWithGemini(parsed, meta, docsBundle);
      if (aiSkill && aiSkill.name) {
        return {
          skill: aiSkill,
          mode: 'ai',
          note: 'Đã trích xuất hướng dẫn bằng Gemini AI. Hãy kiểm tra lại trước khi bấm Save Skill.',
        };
      }
    } catch (err) {
      console.warn('[AI Skill Import] Gemini fallback to parser:', err.message);
    }
  }

  const fallbackSkill = extractWithParser(parsed, meta, docsBundle);
  return {
    skill: fallbackSkill,
    mode: 'parser',
    note: process.env.GEMINI_API_KEY
      ? 'Gemini AI tạm thời không phản hồi, đã tự động trích xuất từ tài liệu GitHub. Hãy kiểm tra lại trước khi lưu.'
      : 'Đã tự động trích xuất từ tài liệu GitHub (thêm GEMINI_API_KEY vào .env để tóm tắt bằng AI). Hãy kiểm tra lại trước khi lưu.',
  };
}
