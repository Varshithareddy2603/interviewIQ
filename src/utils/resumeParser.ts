import type { ParsedResumeData } from '../types';

const KNOWN_SKILLS_CATALOG: { label: string; pattern: RegExp }[] = [
  { label: 'Python', pattern: /\bpython\b/i },
  { label: 'JavaScript', pattern: /\b(javascript|ecmascript|es6)\b/i },
  { label: 'TypeScript', pattern: /\btypescript\b/i },
  { label: 'Java', pattern: /\bjava\b(?!script)/i },
  { label: 'C++', pattern: /\bc\+\+\b|\bcpp\b/i },
  { label: 'C#', pattern: /\bc#\b|\bdotnet\b|\.net\b/i },
  { label: 'Go', pattern: /\bgolang\b|\bgo\b(?=\s*[,/|)]|\s+micro|\s+backend|\s+service)/i },
  { label: 'Rust', pattern: /\brust\b/i },
  { label: 'React', pattern: /\breact(?:\.js|js)?\b/i },
  { label: 'Next.js', pattern: /\bnext(?:\.js|js)\b/i },
  { label: 'Vue.js', pattern: /\bvue(?:\.js|js)?\b/i },
  { label: 'Angular', pattern: /\bangular\b/i },
  { label: 'Node.js', pattern: /\bnode(?:\.js|js)\b/i },
  { label: 'Express', pattern: /\bexpress(?:\.js|js)?\b/i },
  { label: 'FastAPI', pattern: /\bfastapi\b/i },
  { label: 'Django', pattern: /\bdjango\b/i },
  { label: 'Flask', pattern: /\bflask\b/i },
  { label: 'Spring Boot', pattern: /\bspring\s*boot\b|\bspring\b/i },
  { label: 'HTML/CSS', pattern: /\b(html5?|css3?)\b/i },
  { label: 'Tailwind CSS', pattern: /\btailwind(?:\s*css)?\b/i },
  { label: 'SQL', pattern: /\bsql\b/i },
  { label: 'PostgreSQL', pattern: /\bpostgres(?:ql)?\b/i },
  { label: 'MySQL', pattern: /\bmysql\b/i },
  { label: 'MongoDB', pattern: /\bmongo(?:db)?\b/i },
  { label: 'Redis', pattern: /\bredis\b/i },
  { label: 'GraphQL', pattern: /\bgraphql\b/i },
  { label: 'REST APIs', pattern: /\brest(?:ful)?\s*apis?\b|\brest\b/i },
  { label: 'Docker', pattern: /\bdocker\b/i },
  { label: 'Kubernetes', pattern: /\bkubernetes\b|\bk8s\b/i },
  { label: 'AWS', pattern: /\baws\b|\bamazon web services\b|\bec2\b|\bs3\b|\blambda\b/i },
  { label: 'GCP', pattern: /\bgcp\b|\bgoogle cloud\b|\bbigquery\b/i },
  { label: 'Azure', pattern: /\bazure\b/i },
  { label: 'CI/CD', pattern: /\bci\s*\/\s*cd\b|\bgithub actions\b|\bjenkins\b/i },
  { label: 'Git', pattern: /\bgit\b/i },
  { label: 'Microservices', pattern: /\bmicroservices?\b/i },
  { label: 'Kafka', pattern: /\bkafka\b/i },
  { label: 'PyTorch', pattern: /\bpytorch\b/i },
  { label: 'TensorFlow', pattern: /\btensorflow\b/i },
  { label: 'Scikit-Learn', pattern: /\bscikit[- ]?learn\b|\bsklearn\b/i },
  { label: 'Pandas', pattern: /\bpandas\b/i },
  { label: 'NumPy', pattern: /\bnumpy\b/i },
  { label: 'LangChain', pattern: /\blangchain\b|\blanggraph\b/i },
  { label: 'RAG', pattern: /\brag\b|\bretrieval[- ]augmented\b/i },
  { label: 'LLMs', pattern: /\b(llm|llms|openai|gemini|gpt-4|claude)\b/i },
  { label: 'Linux', pattern: /\blinux\b/i },
  { label: 'WebSockets', pattern: /\bwebsockets?\b|\bsocket\.io\b/i },
  { label: 'Testing', pattern: /\b(jest|pytest|junit|vitest|cypress|playwright)\b/i },
];

function cleanLine(line: string): string {
  return line
    .replace(/^[\s•●▪◦\-–—*]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitRunOnResumeLines(raw: string): string {
  // If PDF extraction collapsed everything onto 1-2 lines, restore structural breaks cleanly
  const lineCount = raw.split('\n').filter((l) => l.trim().length > 0).length;
  let expanded = raw;
  if (lineCount <= 4 || raw.length / Math.max(1, lineCount) > 160) {
    expanded = expanded
      .replace(/[•●▪◦‣]/g, '\n• ')
      .replace(
        /\s+(?=(?:Work\s+Experience|Professional\s+Experience|Experience|Internships?|Key\s+Projects|Personal\s+Projects|Academic\s+Projects|Projects|Technical\s+Skills|Skills|Education|Academic\s+Background|Certifications?|Achievements?|Summary|Profile)\b[:\s])/gi,
        '\n'
      );
  }
  return expanded;
}

export function sanitizeResumePlainText(raw: string): string {
  const noOctals = raw.replace(/\\[0-7]{3}/g, ' ');
  let clean = '';
  for (let i = 0; i < noOctals.length; i++) {
    const code = noOctals.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)) {
      clean += noOctals[i];
    } else {
      clean += ' ';
    }
  }
  return clean
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function analyzeResumeText(rawText: string): ParsedResumeData {
  const sanitized = sanitizeResumePlainText(rawText);
  const normalized = splitRunOnResumeLines(sanitized);
  if (!normalized) {
    return { skills: [], projects: [], experienceItems: [], education: [], highlights: [] };
  }

  // 1. Detect skills directly mentioned in the resume
  const skillsSet = new Set<string>();
  for (const entry of KNOWN_SKILLS_CATALOG) {
    if (entry.pattern.test(normalized)) {
      skillsSet.add(entry.label);
    }
  }

  // 2. Partition into logical resume sections
  const lines = normalized.split('\n').map(cleanLine).filter(Boolean);
  let section: 'header' | 'experience' | 'projects' | 'skills' | 'education' | 'achievements' = 'header';
  const projects: string[] = [];
  const experienceItems: string[] = [];
  const education: string[] = [];
  const highlights: string[] = [];

  for (const line of lines) {
    const lower = line.toLowerCase().replace(/[:\-|]+$/g, '').trim();
    if (/^(work\s*)?(experience|employment|internships?|career\s*history|professional\s*experience)$/.test(lower)) {
      section = 'experience';
      continue;
    }
    if (/^(key\s*)?(projects?|personal\s*projects?|academic\s*projects?|notable\s*projects?)$/.test(lower)) {
      section = 'projects';
      continue;
    }
    if (/^(technical\s*)?(skills?|technologies|tech\s*stack|core\s*competencies|tools)$/.test(lower)) {
      section = 'skills';
      continue;
    }
    if (/^(education|academic|academic\s*background|qualifications?|degree)$/.test(lower)) {
      section = 'education';
      continue;
    }
    if (/^(certifications?|awards?|achievements?|publications?|honors?)$/.test(lower)) {
      section = 'achievements';
      continue;
    }

    // Handle inline heading like "Skills: Python, React, SQL" or "Projects: Built X..."
    const inlineMatch = line.match(
      /^(experience|work\s*experience|internships?|projects?|personal\s*projects?|technical\s*skills|skills?|education|achievements?|certifications?|summary)\s*[:\-–|]+\s*(.+)$/i
    );
    if (inlineMatch) {
      const heading = inlineMatch[1].toLowerCase();
      const rest = cleanLine(inlineMatch[2]);
      if (/skill/.test(heading)) {
        section = 'skills';
        for (const tok of rest.split(/[,|/]/).map((t) => t.trim()).filter((t) => t.length >= 2 && t.length <= 32)) {
          skillsSet.add(tok);
        }
        continue;
      }
      if (/project/.test(heading)) {
        section = 'projects';
        if (rest.length >= 10) {
          projects.push(rest.slice(0, 160));
          highlights.push(rest.slice(0, 160));
        }
        continue;
      }
      if (/experience|intern/.test(heading)) {
        section = 'experience';
        if (rest.length >= 10) {
          experienceItems.push(rest.slice(0, 160));
          highlights.push(rest.slice(0, 160));
        }
        continue;
      }
      if (/education/.test(heading)) {
        section = 'education';
        if (rest.length >= 4) education.push(rest.slice(0, 140));
        continue;
      }
    }

    if (line.length < 4) continue;

    // Extract custom skill tokens listed cleanly inside Skills lines
    if (section === 'skills') {
      const tokens = line
        .replace(/^[^:]+:\s*/, '')
        .split(/[,|/]/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && t.length <= 28);
      for (const tok of tokens) {
        if (!skillsSet.has(tok) && !/^(skills?|languages?|frameworks?|tools?|databases?)$/i.test(tok)) {
          skillsSet.add(tok);
        }
      }
      continue;
    }

    if (section === 'education') {
      if (education.length < 5) education.push(line.slice(0, 140));
      continue;
    }

    if (section === 'projects') {
      if (line.length >= 10 && projects.length < 10) {
        projects.push(line.slice(0, 160));
        if (highlights.length < 14) highlights.push(line.slice(0, 160));
      }
      continue;
    }

    if (section === 'experience') {
      if (line.length >= 10 && experienceItems.length < 12) {
        experienceItems.push(line.slice(0, 160));
        if (highlights.length < 14) highlights.push(line.slice(0, 160));
      }
      continue;
    }

    if (section === 'achievements') {
      if (line.length >= 10 && highlights.length < 14) {
        highlights.push(line.slice(0, 160));
      }
      continue;
    }

    // Fallback heuristics when resume has minimal/unrecognized headings
    if (
      /\b(built|developed|designed|created|implemented|architected|led|engineered|deployed|optimized|automated|reduced|improved|integrated)\b/i.test(
        line
      ) &&
      line.length >= 18
    ) {
      if (/\bproject\b/i.test(line) && projects.length < 8) {
        projects.push(line.slice(0, 160));
      } else if (experienceItems.length < 8) {
        experienceItems.push(line.slice(0, 160));
      }
      if (highlights.length < 14) highlights.push(line.slice(0, 160));
    }
  }

  // Last-resort sentence chunking so single-paragraph / unformatted PDFs still populate anchors
  if (projects.length === 0 && experienceItems.length === 0 && highlights.length === 0) {
    const sentences = normalized
      .split(/(?<=[.!?])\s+|\n+/)
      .map(cleanLine)
      .filter((s) => s.length >= 24 && /[a-z]/i.test(s) && !/^https?:\/\//i.test(s));
    for (const s of sentences.slice(0, 6)) {
      highlights.push(s.slice(0, 160));
    }
  }

  return {
    skills: Array.from(skillsSet).slice(0, 18),
    projects,
    experienceItems,
    education,
    highlights,
  };
}

async function decompressBytes(bytes: Uint8Array, format: 'deflate-raw' | 'deflate'): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const sliceCopy = new Uint8Array(bytes.byteLength);
    sliceCopy.set(bytes);
    const stream = new Blob([sliceCopy]).stream().pipeThrough(new DecompressionStream(format));
    const outBuf = await new Response(stream).arrayBuffer();
    return new Uint8Array(outBuf);
  } catch {
    return null;
  }
}

async function extractTextFromDocx(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let i = 0;

  while (i + 30 < bytes.length) {
    // ZIP Local File Header signature: 0x04034b50
    if (view.getUint32(i, true) === 0x04034b50) {
      const compression = view.getUint16(i + 8, true);
      const compSize = view.getUint32(i + 18, true);
      const nameLen = view.getUint16(i + 26, true);
      const extraLen = view.getUint16(i + 28, true);
      const nameStart = i + 30;
      const dataStart = nameStart + nameLen + extraLen;
      const fileName = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));

      if (fileName === 'word/document.xml' && compSize > 0 && dataStart + compSize <= bytes.length) {
        const compressed = bytes.subarray(dataStart, dataStart + compSize);
        let xmlBytes: Uint8Array | null = null;
        if (compression === 0) xmlBytes = compressed;
        else if (compression === 8) xmlBytes = await decompressBytes(compressed, 'deflate-raw');
        if (xmlBytes) {
          const xml = decoder.decode(xmlBytes);
          return xml
            .replace(/<\/w:p>/g, '\n')
            .replace(/<w:tab[^>]*\/>/g, ' ')
            .replace(/<w:br[^>]*\/>/g, '\n')
            .replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/[ \t]+\n/g, '\n')
            .trim();
        }
      }
      if (compSize > 0 && dataStart + compSize > i) {
        i = dataStart + compSize;
        continue;
      }
    }
    i++;
  }
  return '';
}

export async function parseResumeFile(
  file: File
): Promise<{ text: string; parsed: ParsedResumeData; isPdf?: boolean; warning?: string }> {
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';

  if (isPdf) {
    return {
      text: '',
      parsed: { skills: [], projects: [], experienceItems: [], education: [], highlights: [] },
      isPdf: true,
    };
  }

  let text = '';
  try {
    if (lower.endsWith('.docx')) {
      const buf = await file.arrayBuffer();
      text = sanitizeResumePlainText(await extractTextFromDocx(buf));
    } else if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.rtf') || file.type.startsWith('text/')) {
      text = sanitizeResumePlainText(await file.text());
    } else {
      text = sanitizeResumePlainText(await file.text());
    }
  } catch {
    text = '';
  }

  if (text.replace(/[^A-Za-z0-9]/g, '').length < 25) {
    return {
      text: '',
      parsed: { skills: [], projects: [], experienceItems: [], education: [], highlights: [] },
      warning:
        'Could not read plain UTF-8 text from this file. Paste your resume content below so Aria has accurate context.',
    };
  }

  return {
    text,
    parsed: analyzeResumeText(text),
  };
}
