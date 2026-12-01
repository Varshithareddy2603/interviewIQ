import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export type LlmProvider = 'gemini' | 'openai';

export interface LlmRuntimeConfig {
  provider: LlmProvider | null;
  geminiKey: string;
  openaiKey: string;
  model: string;
}

interface StoredResumeBinary {
  fileName: string;
  mimeType: string;
  base64: string;
  uploadedAt: number;
}

const ENV_PATH = path.resolve(process.cwd(), '.env');
const ENV_LOCAL_PATH = path.resolve(process.cwd(), '.env.local');
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

let runtimeOverride: Partial<{ provider: LlmProvider | null; geminiKey: string; openaiKey: string; model: string }> = {};
const uploadedResumeCache = new Map<string, StoredResumeBinary>();

function parseEnvFile(filePath: string): Record<string, string> {
  const result: Record<string, string> = {};
  try {
    if (!fs.existsSync(filePath)) return result;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      result[key] = val;
    }
  } catch {
    // Ignore unreadable .env.local
  }
  return result;
}

function writeLlmEnvLocal(patch: Record<string, string | null>): void {
  const existing = fs.existsSync(ENV_LOCAL_PATH)
    ? fs.readFileSync(ENV_LOCAL_PATH, 'utf8').split(/\r?\n/)
    : [];
  const managedKeys = new Set(Object.keys(patch));
  const preserved = existing.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return Boolean(trimmed);
    const eqIdx = trimmed.indexOf('=');
    const key = eqIdx > 0 ? trimmed.slice(0, eqIdx).trim() : '';
    return !managedKeys.has(key);
  });

  for (const [k, v] of Object.entries(patch)) {
    if (v && v.trim()) {
      preserved.push(`${k}=${v.trim()}`);
    }
  }

  const content = preserved.filter(Boolean).join('\n') + (preserved.length ? '\n' : '');
  fs.writeFileSync(ENV_LOCAL_PATH, content, 'utf8');
}

export function resolveLlmConfig(): LlmRuntimeConfig {
  const fileEnv = {
    ...parseEnvFile(ENV_PATH),
    ...parseEnvFile(ENV_LOCAL_PATH),
  };
  const geminiKey = (
    runtimeOverride.geminiKey ??
    process.env.GEMINI_API_KEY ??
    process.env.GOOGLE_API_KEY ??
    fileEnv.GEMINI_API_KEY ??
    fileEnv.GOOGLE_API_KEY ??
    ''
  ).trim();
  const openaiKey = (
    runtimeOverride.openaiKey ??
    process.env.OPENAI_API_KEY ??
    fileEnv.OPENAI_API_KEY ??
    ''
  ).trim();

  const rawPref = (
    runtimeOverride.provider ??
    process.env.LLM_PROVIDER ??
    fileEnv.LLM_PROVIDER ??
    ''
  ).toLowerCase();

  let provider: LlmProvider | null = null;
  if (rawPref === 'openai' && openaiKey) provider = 'openai';
  else if (rawPref === 'gemini' && geminiKey) provider = 'gemini';
  else if (geminiKey) provider = 'gemini';
  else if (openaiKey) provider = 'openai';

  const defaultModel = provider === 'openai' ? DEFAULT_OPENAI_MODEL : DEFAULT_GEMINI_MODEL;
  const model = (
    runtimeOverride.model ??
    process.env.LLM_MODEL ??
    fileEnv.LLM_MODEL ??
    defaultModel
  ).trim();

  return { provider, geminiKey, openaiKey, model };
}

function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      if (body.length < 6_000_000) body += chunk.toString('utf8');
    });
    req.on('end', () => {
      try {
        resolve((body ? JSON.parse(body) : {}) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

function extractGeminiResponseText(data: Record<string, unknown>): string {
  const candidates = Array.isArray(data.candidates)
    ? (data.candidates as Array<Record<string, unknown>>)
    : [];
  const parts = Array.isArray((candidates[0]?.content as Record<string, unknown> | undefined)?.parts)
    ? (((candidates[0].content as Record<string, unknown>).parts) as Array<Record<string, unknown>>)
    : [];
  const collected: string[] = [];
  for (const p of parts) {
    if (typeof p?.text === 'string' && p.text.trim()) {
      collected.push(p.text);
    }
  }
  if (collected.length > 0) return collected.join('\n').trim();
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  return '';
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  pdfDoc?: { base64: string; mimeType: string };
  temperature?: number;
  timeoutMs?: number;
}): Promise<string> {
  const modelsToTry = Array.from(
    new Set([params.model || DEFAULT_GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-flash-latest'])
  );
  let lastError = 'Gemini request failed';

  const userParts: Array<Record<string, unknown>> = [];
  if (params.pdfDoc?.base64) {
    userParts.push({
      inlineData: {
        data: params.pdfDoc.base64,
        mimeType: params.pdfDoc.mimeType || 'application/pdf',
      },
    });
  }
  userParts.push({ text: params.userPrompt });

  for (const mdl of modelsToTry) {
    const controller = new AbortController();
    const timeout = params.timeoutMs ?? (params.pdfDoc ? 24_000 : 12_000);
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': params.apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: params.systemInstruction }],
            },
            contents: [
              {
                role: 'user',
                parts: userParts,
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: params.temperature ?? 0.85,
            },
          }),
          signal: controller.signal,
        }
      );

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        lastError = `Gemini (${mdl}) HTTP ${resp.status}: ${errBody.slice(0, 240)}`;
        if (resp.status === 401 || resp.status === 403) {
          throw new Error(lastError);
        }
        continue;
      }

      const json = (await resp.json()) as Record<string, unknown>;
      const text = extractGeminiResponseText(json);
      if (text) return text;
      lastError = `Gemini (${mdl}) returned empty output`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (/401|403|API_KEY_INVALID/i.test(lastError)) throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastError);
}

async function callOpenAi(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  pdfDoc?: { fileName: string; base64: string; mimeType: string };
  timeoutMs?: number;
}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 11_000);
  try {
    const userContent: unknown = params.pdfDoc
      ? [
          {
            type: 'file',
            file: {
              filename: params.pdfDoc.fileName || 'resume.pdf',
              file_data: `data:${params.pdfDoc.mimeType};base64,${params.pdfDoc.base64}`,
            },
          },
          { type: 'text', text: params.userPrompt },
        ]
      : params.userPrompt;

    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model || DEFAULT_OPENAI_MODEL,
        response_format: { type: 'json_object' },
        temperature: 0.85,
        messages: [
          { role: 'system', content: params.systemInstruction },
          { role: 'user', content: userContent },
        ],
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      throw new Error(`OpenAI HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim() || '';
    if (!content) throw new Error('OpenAI returned empty content');
    return content;
  } finally {
    clearTimeout(timer);
  }
}

async function runConfiguredLlmJson(params: {
  cfg: LlmRuntimeConfig;
  systemInstruction: string;
  userPrompt: string;
  pdfDoc?: { fileName: string; base64: string; mimeType: string };
  temperature?: number;
  timeoutMs?: number;
}): Promise<{ data: unknown; provider: LlmProvider; model: string }> {
  if (!params.cfg.provider) {
    throw new Error('No AI provider API key configured.');
  }

  if (params.cfg.provider === 'gemini') {
    const raw = await callGemini({
      apiKey: params.cfg.geminiKey,
      model: params.cfg.model || DEFAULT_GEMINI_MODEL,
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      pdfDoc: params.pdfDoc,
      temperature: params.temperature,
      timeoutMs: params.timeoutMs,
    });
    return {
      data: extractJsonObject(raw),
      provider: 'gemini',
      model: params.cfg.model || DEFAULT_GEMINI_MODEL,
    };
  }

  const raw = await callOpenAi({
    apiKey: params.cfg.openaiKey,
    model: params.cfg.model || DEFAULT_OPENAI_MODEL,
    systemInstruction: params.systemInstruction,
    userPrompt: params.userPrompt,
    pdfDoc: params.pdfDoc,
  });
  return {
    data: extractJsonObject(raw),
    provider: 'openai',
    model: params.cfg.model || DEFAULT_OPENAI_MODEL,
  };
}

function buildCalibrationGuide(companyName: string, experienceLevel: string): string {
  const comp = (companyName || '').toLowerCase();
  const lvl = (experienceLevel || '').toLowerCase();
  const isFresher = lvl.includes('fresher') || lvl.includes('0-1');
  const isJunior = lvl.includes('junior') || lvl.includes('1-2');
  const isSenior = lvl.includes('senior') || lvl.includes('staff') || lvl.includes('lead');
  const isService = /\b(tcs|tata|infosys|wipro|cognizant|accenture|capgemini|hcl|tech mahindra|zoho)\b/.test(comp);
  const isBigTech = /\b(google|amazon|microsoft|meta|facebook|netflix|uber|apple|openai|stripe|flipkart)\b/.test(comp);

  if (isService && (isFresher || isJunior)) {
    return 'CALIBRATION (Service IT • Entry/Junior): Focus strictly on OOPs (encapsulation, polymorphism, composition vs inheritance), DBMS & SQL (JOINs, GROUP BY/HAVING, normalization, ACID), core Java/Python/JS language fundamentals, and explaining personal projects cleanly. Avoid multi-region distributed architecture.';
  }
  if (isBigTech && isFresher) {
    return 'CALIBRATION (Big Tech • Fresher 0-1 yrs): Focus strictly on DSA fundamentals (arrays, hash maps, stacks, BFS/DFS, sorting), time/space Big-O tradeoffs, core language mechanics, HTTP/API basics, and bug isolation. STRICTLY FORBID senior distributed systems, multi-region replication, sharding, or Kafka CDC.';
  }
  if (isFresher) {
    return 'CALIBRATION (Fresher 0-1 yrs): Ask clear fundamentals—data structures, complexity, SQL joins, HTTP/APIs, OOP/language quirks, and project debugging. Zero senior distributed system design.';
  }
  if (isJunior) {
    return 'CALIBRATION (Junior 1-2 yrs): Probe practical REST APIs, cursor vs offset pagination, SQL indexing tradeoffs, async/UI state races, unit vs integration testing, and real bug diagnosis.';
  }
  if (isSenior) {
    return 'CALIBRATION (Senior/Staff 5+ yrs): Probe distributed consistency, hot-key rate limiting, zero-downtime migrations, p99 tail-latency diagnosis, outbox patterns, and multi-team tradeoffs.';
  }
  return 'CALIBRATION (Mid-Level 2-5 yrs): Probe concurrency/race conditions, cache invalidation & stampedes, SQL query plan optimization, async blocking traps, API idempotency, and security tradeoffs.';
}

function syncTopicLabel(questionText: string, declaredTopic?: string): string {
  const lower = questionText.toLowerCase();
  if (/\btypescript\b|\bdiscriminated union\b|\bstrictnullchecks\b/.test(lower)) return 'TypeScript';
  if (/\breact\b|\busestate\b|\buseeffect\b|\blcp\b|\bre-render\b/.test(lower)) return 'React';
  if (/\bpython\b|\bfastapi\b|\basyncio\b|\bgil\b|\bgenerator\b/.test(lower)) return 'Python';
  if (/\bsql\b|\bpostgres|\bdatabase\b|\bjoin\b|\bb-tree\b|\bacid\b|\bnormaliz|\bindex(?:ing)?\b|\bdbms\b/.test(lower)) return 'DBMS & SQL';
  if (/\boop\b|\bpolymorph|\binheritance\b|\bjava\b|\bhashcode\b|\bspring\b|\bconcurrenthashmap\b/.test(lower)) return 'OOPs & Core Java';
  if (/\bbig-o\b|\bhash map\b|\bsort\b|\bbfs\b|\bdfs\b|\bmin-heap\b|\blinked list\b|\bstack\b|\brecursion\b/.test(lower)) return 'DSA & Complexity';
  if (/\bredis\b|\bcache\b|\bstampede\b|\bkafka\b|\bidempoten|\brace condition\b|\boutbox\b/.test(lower)) return 'Caching & Concurrency';
  if (/\bcors\b|\bjwt\b|\bcsrf\b|\bxss\b|\bhttp\b|\bpreflight\b/.test(lower)) return 'APIs & Web Security';
  if (/\brag\b|\bembedding|\bvector\b|\boverfit|\bprecision\b|\brecall\b|\bllm\b/.test(lower)) return 'AI / RAG Systems';
  if (/\bp99\b|\breplica\b|\bmigrat|\bsharding\b|\bcircuit breaker\b/.test(lower)) return 'System Design & Scale';
  return (declaredTopic || 'Technical').trim();
}

function hashQuestion(text: string): string {
  const norm = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < norm.length; i++) {
    const c = norm.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

function buildBatchSystemInstruction(): string {
  return [
    'You are a sharp, natural, senior human software engineering interviewer speaking aloud in a live technical interview.',
    'Write concise, realistic spoken questions (1–2 sentences) calibrated cleanly to the candidate experience level and company bar.',
    'STRICTLY FORBIDDEN: NEVER use template placeholders like "{skill}", NEVER repeat phrasing patterns, NEVER say "walk me through", "walk through", "concrete example", "ChatGPT", "Gemini", or "hiring manager", and NEVER say the company name or job title aloud.',
    'The focusTopic field MUST accurately match the exact domain/topic asked inside the question (e.g., if the question asks about TypeScript, focusTopic MUST be "TypeScript", never "SQL").',
    'Return ONLY valid JSON: {"questions":[{"text":"...","focusTopic":"..."}]} with zero markdown fences.',
  ].join(' ');
}

function getStoredResumeBinary(fileName?: string): StoredResumeBinary | undefined {
  if (!fileName) return undefined;
  const cached = uploadedResumeCache.get(fileName);
  if (cached && cached.mimeType === 'application/pdf') return cached;
  return undefined;
}

export function attachLlmInterviewMiddleware(middlewares: {
  use: (path: string, handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
}) {
  middlewares.use('/api/llm/status', (req, res, next) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    const cfg = resolveLlmConfig();
    sendJson(res, 200, {
      ok: true,
      configured: Boolean(cfg.provider),
      provider: cfg.provider,
      model: cfg.model,
      hasGemini: Boolean(cfg.geminiKey),
      hasOpenai: Boolean(cfg.openaiKey),
    });
  });

  middlewares.use('/api/llm/config', (req, res, next) => {
    if (req.method === 'DELETE') {
      runtimeOverride = { provider: null, geminiKey: '', openaiKey: '', model: '' };
      writeLlmEnvLocal({
        GEMINI_API_KEY: null,
        OPENAI_API_KEY: null,
        LLM_PROVIDER: null,
        LLM_MODEL: null,
      });
      sendJson(res, 200, { ok: true, configured: false });
      return;
    }

    if (req.method !== 'POST') {
      next();
      return;
    }

    void (async () => {
      try {
        const payload = await readJsonBody<{
          provider?: LlmProvider;
          apiKey?: string;
          model?: string;
        }>(req);

        const provider: LlmProvider = payload.provider === 'openai' ? 'openai' : 'gemini';
        const apiKey = (payload.apiKey || '').trim();
        const model = (
          payload.model || (provider === 'openai' ? DEFAULT_OPENAI_MODEL : DEFAULT_GEMINI_MODEL)
        ).trim();

        if (!apiKey || apiKey.length < 12) {
          sendJson(res, 400, {
            ok: false,
            error: 'Enter a valid API key.',
          });
          return;
        }

        const testCfg: LlmRuntimeConfig = {
          provider,
          geminiKey: provider === 'gemini' ? apiKey : '',
          openaiKey: provider === 'openai' ? apiKey : '',
          model,
        };
        await runConfiguredLlmJson({
          cfg: testCfg,
          systemInstruction: 'Return JSON: {"ok":true}',
          userPrompt: 'Respond with {"ok":true}',
        });

        runtimeOverride = {
          provider,
          geminiKey: provider === 'gemini' ? apiKey : runtimeOverride.geminiKey,
          openaiKey: provider === 'openai' ? apiKey : runtimeOverride.openaiKey,
          model,
        };

        writeLlmEnvLocal({
          ...(provider === 'gemini' ? { GEMINI_API_KEY: apiKey } : { OPENAI_API_KEY: apiKey }),
          LLM_PROVIDER: provider,
          LLM_MODEL: model,
        });

        sendJson(res, 200, {
          ok: true,
          configured: true,
          provider,
          model,
          message: 'AI question engine connected and verified.',
        });
      } catch (err) {
        sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to verify API key.',
        });
      }
    })();
  });

  // Step 1: Parse uploaded PDF (native inlineData) or UTF-8 DOCX/TXT into clean structured JSON
  middlewares.use('/api/llm/extract-resume', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }

    void (async () => {
      try {
        const payload = await readJsonBody<{
          fileName?: string;
          mimeType?: string;
          base64?: string;
          fallbackText?: string;
        }>(req);

        const fileName = (payload.fileName || 'resume.pdf').trim();
        const mimeType = (payload.mimeType || 'application/pdf').trim();
        const base64 = (payload.base64 || '').trim();
        const noOctalFallback = (payload.fallbackText || '').replace(/\\[0-7]{3}/g, ' ');
        let plainFallback = '';
        for (let i = 0; i < noOctalFallback.length; i++) {
          const code = noOctalFallback.charCodeAt(i);
          plainFallback +=
            code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)
              ? noOctalFallback[i]
              : ' ';
        }
        plainFallback = plainFallback.trim();

        const isPdfUpload = mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf');

        if (isPdfUpload && base64 && base64.length <= 8_000_000) {
          uploadedResumeCache.set(fileName, {
            fileName,
            mimeType: 'application/pdf',
            base64,
            uploadedAt: Date.now(),
          });
          if (uploadedResumeCache.size > 10) {
            const oldestKey = uploadedResumeCache.keys().next().value;
            if (oldestKey) uploadedResumeCache.delete(oldestKey);
          }
        }

        const cfg = resolveLlmConfig();
        if (!cfg.provider) {
          sendJson(res, 200, {
            ok: false,
            configured: false,
            text: isPdfUpload ? '' : plainFallback,
            error: 'Add GEMINI_API_KEY (or OPENAI_API_KEY) in .env to parse uploaded PDF resumes.',
          });
          return;
        }

        if (isPdfUpload && !base64) {
          sendJson(res, 200, { ok: false, configured: true, text: '', error: 'Missing PDF content.' });
          return;
        }

        const sysPrompt = [
          'You are a precision resume parser.',
          'Extract clean, accurately spaced, human-readable text and structured fields from the resume.',
          'Fix any spacing or formatting quirks cleanly so zero words are merged and zero control codes appear.',
          'Return ONLY valid JSON with this exact schema:',
          '{"candidateName":"string","skills":["string"],"projects":[{"title":"Clean Project Title","techStack":["Tech1","Tech2"],"summary":"1-2 sentence summary"}],"experience":[{"role":"Role Title","company":"Company Name","duration":"Dates","summary":"1-2 sentence summary"}],"internships":["Internship role & impact"],"education":["Degree & institution"],"cleanText":"Full clean multi-line readable resume summary"}',
        ].join(' ');

        const result = await runConfiguredLlmJson({
          cfg,
          systemInstruction: sysPrompt,
          userPrompt: isPdfUpload
            ? 'Read the attached PDF resume directly and return the exact structured JSON summary.'
            : `Parse the following UTF-8 resume text and return the exact structured JSON summary:\n\n${plainFallback.slice(0, 12_000)}`,
          pdfDoc: isPdfUpload ? { fileName, base64, mimeType: 'application/pdf' } : undefined,
          temperature: 0.1,
          timeoutMs: 25_000,
        });

        const parsed = result.data as {
          candidateName?: string;
          skills?: unknown[];
          projects?: Array<{ title?: string; techStack?: unknown[]; summary?: string } | string>;
          experience?: Array<{ role?: string; company?: string; duration?: string; summary?: string } | string>;
          internships?: unknown[];
          education?: unknown[];
          cleanText?: string;
        };

        const skills = Array.isArray(parsed?.skills)
          ? parsed.skills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
          : [];

        const projects = Array.isArray(parsed?.projects)
          ? parsed.projects
              .map((p) => {
                if (typeof p === 'string') return p.trim();
                const title = typeof p?.title === 'string' ? p.title.trim() : '';
                const stack = Array.isArray(p?.techStack)
                  ? p.techStack.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).join(', ')
                  : '';
                const summary = typeof p?.summary === 'string' ? p.summary.trim() : '';
                if (!title && !summary) return '';
                return [title, stack ? `(${stack})` : '', summary ? `— ${summary}` : ''].filter(Boolean).join(' ');
              })
              .filter(Boolean)
          : [];

        const experienceItems = Array.isArray(parsed?.experience)
          ? parsed.experience
              .map((e) => {
                if (typeof e === 'string') return e.trim();
                const head = [e?.role, e?.company].filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).join(' @ ');
                const dur = typeof e?.duration === 'string' && e.duration.trim() ? ` (${e.duration.trim()})` : '';
                const sum = typeof e?.summary === 'string' && e.summary.trim() ? ` — ${e.summary.trim()}` : '';
                return `${head}${dur}${sum}`.trim();
              })
              .filter(Boolean)
          : [];

        const internships = Array.isArray(parsed?.internships)
          ? parsed.internships.filter((i): i is string => typeof i === 'string' && i.trim().length > 0).map((i) => i.trim())
          : [];

        const education = Array.isArray(parsed?.education)
          ? parsed.education.filter((e): e is string => typeof e === 'string' && e.trim().length > 0).map((e) => e.trim())
          : [];

        const structured = {
          candidateName: typeof parsed?.candidateName === 'string' ? parsed.candidateName.trim() : undefined,
          skills,
          projects,
          experienceItems: [...experienceItems, ...internships],
          internships,
          education,
          highlights: [...projects, ...experienceItems, ...internships].slice(0, 12),
        };

        const assembledText =
          typeof parsed?.cleanText === 'string' && parsed.cleanText.trim().length >= 30
            ? parsed.cleanText.trim()
            : [
                structured.candidateName ? `Candidate: ${structured.candidateName}` : '',
                structured.skills.length ? `Skills: ${structured.skills.join(', ')}` : '',
                structured.projects.length ? `Projects:\n- ${structured.projects.join('\n- ')}` : '',
                structured.experienceItems.length ? `Experience:\n- ${structured.experienceItems.join('\n- ')}` : '',
                structured.education.length ? `Education:\n- ${structured.education.join('\n- ')}` : '',
              ]
                .filter(Boolean)
                .join('\n\n');

        sendJson(res, 200, {
          ok: Boolean(assembledText && assembledText.length > 25),
          configured: true,
          text: assembledText,
          structured,
        });
      } catch (err) {
        sendJson(res, 200, {
          ok: false,
          configured: true,
          text: '',
          error: err instanceof Error ? err.message : 'Resume parsing failed',
        });
      }
    })();
  });

  middlewares.use('/api/llm/generate-questions', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }

    void (async () => {
      try {
        const cfg = resolveLlmConfig();
        if (!cfg.provider) {
          sendJson(res, 200, { ok: false, configured: false, questions: [] });
          return;
        }

        const body = await readJsonBody<{
          assessmentMode?: string;
          companyName?: string;
          companyStyleHint?: string;
          roleTitle?: string;
          interviewType?: string;
          experienceLevel?: string;
          difficulty?: string;
          durationMinutes?: number;
          skills?: string[];
          resumeFileName?: string;
          resumeText?: string;
          resumeParsed?: {
            skills?: string[];
            projects?: string[];
            experienceItems?: string[];
            education?: string[];
          };
          count?: number;
          randomSeed?: number;
          excludeHashes?: string[];
          excludeQuestions?: string[];
        }>(req);

        const hasUploadedResume = Boolean(
          body.resumeText?.trim() ||
            body.resumeParsed?.projects?.length ||
            body.resumeParsed?.experienceItems?.length ||
            body.resumeFileName
        );
        const isHybridCodingWithResume =
          body.assessmentMode === 'interview_plus_coding' && hasUploadedResume;
        const count = Math.min(18, Math.max(8, Number(body.count) || 14));
        const excludeList = (body.excludeQuestions || []).slice(-45);
        const excludeHashSet = new Set([
          ...(body.excludeHashes || []),
          ...excludeList.map(hashQuestion),
        ]);
        const pdfDoc = isHybridCodingWithResume ? getStoredResumeBinary(body.resumeFileName) : undefined;
        const calibrationGuide = buildCalibrationGuide(
          body.companyName || '',
          body.experienceLevel || ''
        );

        const parsedSummary = body.resumeParsed
          ? [
              body.resumeParsed.projects?.length
                ? `Listed Projects:\n- ${body.resumeParsed.projects.join('\n- ')}`
                : '',
              body.resumeParsed.experienceItems?.length
                ? `Work / Internships:\n- ${body.resumeParsed.experienceItems.join('\n- ')}`
                : '',
              body.resumeParsed.skills?.length
                ? `Resume Stack: ${body.resumeParsed.skills.join(', ')}`
                : '',
            ]
              .filter(Boolean)
              .join('\n\n')
          : '';

        const userPrompt = [
          `Session Random Seed: ${body.randomSeed || Date.now()} — randomize topic order completely.`,
          calibrationGuide,
          `Specifications (calibrate depth & topics from these; NEVER say company/role names aloud):`,
          `- Target Company Profile: ${body.companyName || 'Tech'} (${body.companyStyleHint || 'engineering fundamentals and practical tradeoffs'})`,
          `- Role / Track: ${body.roleTitle || 'Software Engineer'} (${body.interviewType || 'Technical'})`,
          `- Experience Level: ${body.experienceLevel || 'Mid-Level (2-5 yrs)'} | Difficulty: ${body.difficulty || 'Intermediate'}`,
          `- Candidate Skills (cover in random order): ${(body.skills || []).slice().sort(() => Math.random() - 0.5).join(', ') || 'Core Software Engineering'}`,
          `- Duration: ${body.durationMinutes || 30} minutes`,
          isHybridCodingWithResume && (parsedSummary || body.resumeText)
            ? `Candidate Resume Context (blend practical questions tied to their actual projects & stack alongside role calibration):\n${parsedSummary}\n${(body.resumeText || '').slice(0, 4000)}`
            : '',
          `Generate ${count} genuinely distinct, well-tagged questions matching each topic accurately.`,
          excludeList.length
            ? `DO NOT repeat or closely paraphrase any of these previously asked questions:\n${excludeList.map((q, i) => `${i + 1}. ${q}`).join('\n')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const result = await runConfiguredLlmJson({
          cfg,
          systemInstruction: buildBatchSystemInstruction(),
          userPrompt,
          pdfDoc,
          timeoutMs: 20_000,
        });

        const rawList = Array.isArray((result.data as { questions?: unknown[] })?.questions)
          ? ((result.data as { questions: Array<{ text?: string; focusTopic?: string }> }).questions)
          : [];

        const questions = rawList
          .filter((item) => {
            if (typeof item?.text !== 'string' || item.text.trim().length <= 12) return false;
            return !excludeHashSet.has(hashQuestion(item.text));
          })
          .map((item, idx) => {
            const qText = item.text!.trim();
            return {
              id: `q-${Date.now()}-${idx + 1}`,
              text: qText,
              type: 'Primary' as const,
              focusTopic: syncTopicLabel(qText, item.focusTopic),
            };
          });

        sendJson(res, 200, {
          ok: questions.length > 0,
          configured: true,
          questions,
        });
      } catch (err) {
        sendJson(res, 200, {
          ok: false,
          configured: true,
          error: err instanceof Error ? err.message : 'Question generation failed',
          questions: [],
        });
      }
    })();
  });

  middlewares.use('/api/llm/next-question', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }

    void (async () => {
      try {
        const cfg = resolveLlmConfig();
        if (!cfg.provider) {
          sendJson(res, 200, { ok: false, configured: false });
          return;
        }

        const body = await readJsonBody<{
          assessmentMode?: string;
          companyName?: string;
          companyStyleHint?: string;
          roleTitle?: string;
          experienceLevel?: string;
          difficulty?: string;
          skills?: string[];
          resumeFileName?: string;
          resumeText?: string;
          resumeParsed?: {
            candidateName?: string;
            skills?: string[];
            projects?: string[];
            experienceItems?: string[];
          };
          conversationHistory?: Array<{ question?: string; answer?: string }>;
          previousQuestion?: string;
          candidateAnswer?: string;
          skipped?: boolean;
          consecutiveFollowUps?: number;
          currentTopic?: string;
          askedQuestions?: string[];
        }>(req);

        const hasResumeContext = Boolean(body.resumeText?.trim() || body.resumeParsed?.projects?.length);
        const pdfDoc = hasResumeContext ? getStoredResumeBinary(body.resumeFileName) : undefined;
        const followUpsUsed = Number(body.consecutiveFollowUps) || 0;
        const canFollowUp = !body.skipped && followUpsUsed < 2 && Boolean(body.candidateAnswer?.trim());
        const calibrationGuide = buildCalibrationGuide(
          body.companyName || '',
          body.experienceLevel || ''
        );

        const sys = [
          buildBatchSystemInstruction(),
          'Return ONLY JSON: {"text":"...","rawQuestion":"...","type":"Follow-up"|"Primary","focusTopic":"...","interviewerFocus":"..."}.',
          'STRICT TOPIC SYNC: focusTopic MUST match the actual technical topic of rawQuestion and text (never mismatch, e.g. never put SQL on a TypeScript question).',
          'FORBIDDEN TRANSITION: NEVER start with "No problem at all — let’s move to a fresh topic." Always vary natural human transitions organically.',
          'NEVER repeat or paraphrase any question in askedQuestions.',
        ].join(' ');

        const structuredResumeSummary = body.resumeParsed
          ? [
              body.resumeParsed.candidateName ? `Candidate: ${body.resumeParsed.candidateName}` : '',
              body.resumeParsed.projects?.length
                ? `Projects:\n- ${body.resumeParsed.projects.join('\n- ')}`
                : '',
              body.resumeParsed.experienceItems?.length
                ? `Experience / Internships:\n- ${body.resumeParsed.experienceItems.join('\n- ')}`
                : '',
              body.resumeParsed.skills?.length
                ? `Skills: ${body.resumeParsed.skills.join(', ')}`
                : '',
            ]
              .filter(Boolean)
              .join('\n')
          : '';

        const dialogTranscript = Array.isArray(body.conversationHistory) && body.conversationHistory.length > 0
          ? body.conversationHistory
              .slice(-6)
              .map((turn, idx) => `Turn ${idx + 1} Q: ${turn.question || ''}\nTurn ${idx + 1} Candidate: ${turn.answer || '(skipped)'}`)
              .join('\n\n')
          : '';

        const prompt = [
          calibrationGuide,
          `Level: ${body.experienceLevel || 'Mid-Level (2-5 yrs)'} (${body.difficulty || 'Intermediate'}) | Current Topic: ${body.currentTopic || 'Technical'} | Skills: ${(body.skills || []).join(', ')}.`,
          hasResumeContext
            ? `CANDIDATE RESUME CONTEXT (ground project probes cleanly):\n${structuredResumeSummary}\n${(body.resumeText || '').slice(0, 7500)}`
            : '',
          dialogTranscript ? `Recent Interview Conversation History:\n${dialogTranscript}` : '',
          `Previous Question: ${body.previousQuestion || '(None)'}`,
          body.skipped
            ? `Candidate SKIPPED the previous question on "${body.currentTopic || 'that topic'}". Switch naturally with a brief, fresh transition (different from past transitions) to an UNASKED topic/project, set type="Primary", and update focusTopic to the new topic.`
            : canFollowUp
            ? `Candidate Answer: "${(body.candidateAnswer || '').slice(0, 1500)}"\nConsecutive Follow-Ups Already Asked on This Topic: ${followUpsUsed}/2.\nEvaluate the substance of what the candidate actually said right above and ask ONE sharp, targeted follow-up question probing a gap, tradeoff, or claim from their response. Set type="Follow-up" and keep focusTopic aligned.`
            : `Candidate Answer: "${(body.candidateAnswer || '').slice(0, 1500)}"\nYou already asked ${followUpsUsed} follow-up(s) on "${body.currentTopic || 'this topic'}". Acknowledge what they covered briefly in 1 varied conversational clause, switch cleanly to a brand-new UNASKED topic/project, set type="Primary", and synchronize focusTopic to the new topic.`,
          `Already Asked / Skipped (MUST NOT REPEAT):\n${(body.askedQuestions || []).slice(-35).map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const result = await runConfiguredLlmJson({
          cfg,
          systemInstruction: sys,
          userPrompt: prompt,
          pdfDoc,
          timeoutMs: 14_000,
        });

        const parsed = result.data as Record<string, unknown>;
        const text = typeof parsed.text === 'string' ? parsed.text.trim() : '';
        if (!text) {
          sendJson(res, 200, { ok: false, configured: true });
          return;
        }
        const rawQuestion =
          typeof parsed.rawQuestion === 'string' && parsed.rawQuestion.trim()
            ? parsed.rawQuestion.trim()
            : text;
        const resolvedTopic = syncTopicLabel(
          rawQuestion,
          typeof parsed.focusTopic === 'string' ? parsed.focusTopic : body.currentTopic
        );
        const resolvedType = parsed.type === 'Follow-up' && canFollowUp ? 'Follow-up' : 'Primary';

        sendJson(res, 200, {
          ok: true,
          configured: true,
          question: {
            text,
            rawQuestion,
            type: resolvedType,
            focusTopic: resolvedTopic,
            interviewerFocus:
              resolvedType === 'Follow-up'
                ? `Probing deeper on ${resolvedTopic}`
                : `Moved to ${resolvedTopic}`,
          },
        });
      } catch (err) {
        sendJson(res, 200, {
          ok: false,
          configured: true,
          error: err instanceof Error ? err.message : 'Next question generation failed',
        });
      }
    })();
  });

  middlewares.use('/api/llm/evaluate-code', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    void (async () => {
      try {
        const cfg = resolveLlmConfig();
        if (!cfg.provider) {
          sendJson(res, 200, { ok: false, configured: false });
          return;
        }
        const body = await readJsonBody<{
          companyName?: string;
          experienceLevel?: string;
          problemTitle?: string;
          problemDescription?: string;
          expectedTime?: string;
          expectedSpace?: string;
          language?: string;
          submittedCode?: string;
          score?: number;
          verdict?: string;
          visiblePassed?: number;
          visibleTotal?: number;
          hiddenPassed?: number;
          hiddenTotal?: number;
        }>(req);

        const sys = [
          'You are Aria, a senior software engineer reviewing live interview code.',
          'Never mention AI providers, ChatGPT, or Gemini.',
          'Return ONLY JSON: {"codeQualityFeedback":"2-sentence sharp review citing exact logic/complexity in the code","aiSuggestions":["actionable fix 1","actionable optimization 2"],"followUpQuestion":"one natural follow-up question probing complexity, edge cases, or scaling of their exact implementation"}.',
        ].join(' ');

        const userPrompt = [
          buildCalibrationGuide(body.companyName || '', body.experienceLevel || ''),
          `Problem: ${body.problemTitle || 'Coding Challenge'}`,
          `Expected Complexity: Time ${body.expectedTime || 'O(n)'}, Space ${body.expectedSpace || 'O(n)'}`,
          `Language: ${body.language || 'python'} | Verdict: ${body.verdict || 'Evaluated'} (${body.score ?? 0}%) | Visible ${body.visiblePassed ?? 0}/${body.visibleTotal ?? 0}, Hidden ${body.hiddenPassed ?? 0}/${body.hiddenTotal ?? 0}`,
          `Candidate Code:\n\`\`\`\n${(body.submittedCode || '').slice(0, 4500)}\n\`\`\``,
        ].join('\n\n');

        const result = await runConfiguredLlmJson({
          cfg,
          systemInstruction: sys,
          userPrompt,
        });
        const data = result.data as Record<string, unknown>;
        const feedback = typeof data.codeQualityFeedback === 'string' ? data.codeQualityFeedback.trim() : '';
        const rawSuggestions = Array.isArray(data.aiSuggestions) ? data.aiSuggestions : [];
        const aiSuggestions = rawSuggestions
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 3);
        const followUpQuestion =
          typeof data.followUpQuestion === 'string' ? data.followUpQuestion.trim() : '';

        if (!feedback) {
          sendJson(res, 200, { ok: false, configured: true });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          configured: true,
          review: {
            codeQualityFeedback: feedback,
            aiSuggestions,
            followUpQuestion,
          },
        });
      } catch (err) {
        sendJson(res, 200, {
          ok: false,
          configured: true,
          error: err instanceof Error ? err.message : 'Code evaluation failed',
        });
      }
    })();
  });
}
