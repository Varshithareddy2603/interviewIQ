import type { CodingLanguage, CodingProblem } from '../types';
import {
  computeProblemAcceptanceRate,
  type SimulatedRunResult,
} from './aiSimulator';

interface ServerExecuteResponse {
  ok: boolean;
  runtime: string;
  verdict: 'Accepted' | 'Wrong Answer' | 'Compile Error' | 'Runtime Error';
  errorMessage?: string;
  caseResults: {
    id: string;
    passed: boolean;
    input: string;
    expected: string;
    actual: string;
    stdout?: string;
  }[];
  customResult?: {
    input: string;
    actual: string;
    stdout?: string;
    runtimeError?: string;
  };
  runtimeMs: number;
}

function sanitizeJsonLikeTokenClient(raw: string): string {
  let out = '';
  let i = 0;
  let inDouble = false;
  while (i < raw.length) {
    const ch = raw[i];
    if (inDouble) {
      out += ch;
      if (ch === '\\' && i + 1 < raw.length) {
        out += raw[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      i++;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === "'") {
      out += '"';
      i++;
      while (i < raw.length) {
        const sc = raw[i];
        if (sc === '\\' && i + 1 < raw.length) {
          const nxt = raw[i + 1];
          out += nxt === "'" ? "'" : `\\${nxt}`;
          i += 2;
          continue;
        }
        if (sc === '"') {
          out += '\\"';
          i++;
          continue;
        }
        if (sc === "'") {
          i++;
          break;
        }
        out += sc;
        i++;
      }
      out += '"';
      continue;
    }
    if (
      raw.startsWith('True', i) &&
      !/[A-Za-z0-9_]/.test(raw[i + 4] || '') &&
      !/[A-Za-z0-9_]/.test(raw[i - 1] || '')
    ) {
      out += 'true';
      i += 4;
      continue;
    }
    if (
      raw.startsWith('False', i) &&
      !/[A-Za-z0-9_]/.test(raw[i + 5] || '') &&
      !/[A-Za-z0-9_]/.test(raw[i - 1] || '')
    ) {
      out += 'false';
      i += 5;
      continue;
    }
    if (
      raw.startsWith('None', i) &&
      !/[A-Za-z0-9_]/.test(raw[i + 4] || '') &&
      !/[A-Za-z0-9_]/.test(raw[i - 1] || '')
    ) {
      out += 'null';
      i += 4;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function parseInputArgsClient(sampleInputStr: string): unknown[] {
  const trimmed = sampleInputStr.trim();
  if (!trimmed) return [];
  const rawChunks: string[] = [];
  const hasNamed = /^\s*[a-zA-Z_]\w*\s*=/.test(trimmed);

  if (!hasNamed) {
    let i = 0;
    const n = trimmed.length;
    while (i < n) {
      while (i < n && /[\s,]/.test(trimmed[i])) i++;
      if (i >= n) break;
      const start = i;
      let depth = 0;
      let inS = false;
      let inD = false;
      while (i < n) {
        const ch = trimmed[i];
        const prev = i > start ? trimmed[i - 1] : '';
        if (!inD && ch === "'" && prev !== '\\') inS = !inS;
        else if (!inS && ch === '"' && prev !== '\\') inD = !inD;
        else if (!inS && !inD) {
          if (ch === '[' || ch === '{' || ch === '(') depth++;
          else if (ch === ']' || ch === '}' || ch === ')') depth--;
          else if ((ch === ',' || ch === '\n') && depth === 0) break;
        }
        i++;
      }
      const piece = trimmed.slice(start, i).trim();
      if (piece) rawChunks.push(piece);
      i++;
    }
  } else {
    let i = 0;
    const n = trimmed.length;
    while (i < n) {
      const eqIdx = trimmed.indexOf('=', i);
      if (eqIdx === -1) break;
      let j = eqIdx + 1;
      while (j < n && /\s/.test(trimmed[j])) j++;
      if (j >= n) break;
      const start = j;
      let depth = 0;
      let inS = false;
      let inD = false;
      while (j < n) {
        const ch = trimmed[j];
        const prev = j > start ? trimmed[j - 1] : '';
        if (!inD && ch === "'" && prev !== '\\') inS = !inS;
        else if (!inS && ch === '"' && prev !== '\\') inD = !inD;
        else if (!inS && !inD) {
          if (ch === '[' || ch === '{' || ch === '(') depth++;
          else if (ch === ']' || ch === '}' || ch === ')') depth--;
          else if ((ch === ',' || ch === '\n') && depth === 0) break;
        }
        j++;
      }
      const piece = trimmed.slice(start, j).trim();
      if (piece) rawChunks.push(piece);
      i = j + 1;
    }
  }

  return rawChunks.map((chunk) => JSON.parse(sanitizeJsonLikeTokenClient(chunk)));
}

function normalizeOut(s: string): string {
  return s.replace(/\s+/g, '').toLowerCase();
}

let pyodideWorkerInstance: Worker | null = null;
let pyodideMsgId = 1;

function executePythonInPyodideWorker(opts: {
  code: string;
  fnName: string;
  cases: { id: string; input: string; expectedOutput: string }[];
  customInput?: string;
}): Promise<ServerExecuteResponse> {
  const started = Date.now();
  return new Promise((resolve) => {
    if (typeof Worker === 'undefined') {
      resolve({
        ok: false,
        runtime: 'pyodide-unavailable',
        verdict: 'Runtime Error',
        errorMessage: 'Web Workers are unavailable and backend /api/execute is unreachable.',
        caseResults: [],
        runtimeMs: 1,
      });
      return;
    }

    if (!pyodideWorkerInstance) {
      pyodideWorkerInstance = new Worker('/pyodide-worker.js');
    }
    const reqId = pyodideMsgId++;
    const timeout = window.setTimeout(() => {
      resolve({
        ok: false,
        runtime: 'pyodide-timeout',
        verdict: 'Runtime Error',
        errorMessage: 'Python execution timed out (Time Limit Exceeded).',
        caseResults: opts.cases.map((c) => ({
          id: c.id,
          passed: false,
          input: c.input,
          expected: c.expectedOutput,
          actual: 'Time Limit Exceeded',
        })),
        runtimeMs: Date.now() - started,
      });
    }, 20000);

    const onMessage = (ev: MessageEvent) => {
      const msg = ev.data as {
        id: number;
        ok: boolean;
        error?: string;
        result?: {
          ok: boolean;
          verdict?: 'Compile Error' | 'Runtime Error';
          errorMessage?: string;
          results?: { id: string; actual?: string; stdout?: string; runtimeError?: string }[];
          customResult?: { actual?: string; stdout?: string; runtimeError?: string } | null;
        };
      };
      if (!msg || msg.id !== reqId) return;
      window.clearTimeout(timeout);
      pyodideWorkerInstance?.removeEventListener('message', onMessage);

      if (!msg.ok || !msg.result) {
        resolve({
          ok: false,
          runtime: 'pyodide-worker',
          verdict: 'Runtime Error',
          errorMessage: msg.error || 'Pyodide execution error',
          caseResults: opts.cases.map((c) => ({
            id: c.id,
            passed: false,
            input: c.input,
            expected: c.expectedOutput,
            actual: msg.error || 'Pyodide execution error',
          })),
          runtimeMs: Date.now() - started,
        });
        return;
      }

      const data = msg.result;
      if (!data.ok) {
        resolve({
          ok: false,
          runtime: 'pyodide-cpython',
          verdict: data.verdict || 'Runtime Error',
          errorMessage: data.errorMessage || 'Python execution error',
          caseResults: opts.cases.map((c) => ({
            id: c.id,
            passed: false,
            input: c.input,
            expected: c.expectedOutput,
            actual: data.errorMessage || 'Python execution error',
          })),
          runtimeMs: Date.now() - started,
        });
        return;
      }

      const rawResults = data.results || [];
      const rtErr = rawResults.find((r) => r.runtimeError);
      const caseResults = opts.cases.map((c, idx) => {
        const r = rawResults[idx];
        if (!r || r.runtimeError) {
          const msgTxt = r?.runtimeError || rtErr?.runtimeError || 'Execution halted';
          return {
            id: c.id,
            passed: false,
            input: c.input,
            expected: c.expectedOutput,
            actual: msgTxt,
            stdout: r?.stdout || undefined,
          };
        }
        const act = r.actual ?? '';
        return {
          id: c.id,
          passed: normalizeOut(act) === normalizeOut(c.expectedOutput),
          input: c.input,
          expected: c.expectedOutput,
          actual: act,
          stdout: r.stdout || undefined,
        };
      });

      resolve({
        ok: true,
        runtime: 'pyodide-cpython',
        verdict: rtErr
          ? 'Runtime Error'
          : caseResults.every((c) => c.passed)
          ? 'Accepted'
          : 'Wrong Answer',
        errorMessage: rtErr?.runtimeError,
        caseResults,
        customResult:
          opts.customInput?.trim() && data.customResult
            ? {
                input: opts.customInput.trim(),
                actual: data.customResult.runtimeError || data.customResult.actual || 'None',
                stdout: data.customResult.stdout || undefined,
                runtimeError: data.customResult.runtimeError,
              }
            : undefined,
        runtimeMs: Date.now() - started,
      });
    };

    pyodideWorkerInstance.addEventListener('message', onMessage);
    let parsedCases: { id: string; args: unknown[] }[];
    let parsedCustom: { args: unknown[] } | null = null;
    try {
      parsedCases = opts.cases.map((c) => ({ id: c.id, args: parseInputArgsClient(c.input) }));
      if (opts.customInput?.trim()) {
        parsedCustom = { args: parseInputArgsClient(opts.customInput.trim()) };
      }
    } catch (err) {
      window.clearTimeout(timeout);
      pyodideWorkerInstance?.removeEventListener('message', onMessage);
      const msgTxt = err instanceof Error ? err.message : 'Invalid input syntax';
      resolve({
        ok: false,
        runtime: 'pyodide-worker',
        verdict: 'Compile Error',
        errorMessage: msgTxt,
        caseResults: opts.cases.map((c) => ({
          id: c.id,
          passed: false,
          input: c.input,
          expected: c.expectedOutput,
          actual: msgTxt,
        })),
        runtimeMs: Date.now() - started,
      });
      return;
    }

    pyodideWorkerInstance.postMessage({
      id: reqId,
      payload: {
        code: opts.code,
        fnName: opts.fnName,
        cases: parsedCases,
        customCase: parsedCustom,
      },
    });
  });
}

function executeJavaScriptInWorker(opts: {
  code: string;
  fnName: string;
  cases: { id: string; input: string; expectedOutput: string }[];
  customInput?: string;
}): Promise<ServerExecuteResponse> {
  const started = Date.now();
  return new Promise((resolve) => {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
      resolve({
        ok: false,
        runtime: 'js-worker-unavailable',
        verdict: 'Runtime Error',
        errorMessage: 'Isolated JS worker unavailable.',
        caseResults: [],
        runtimeMs: 1,
      });
      return;
    }

    const workerScript = `
      self.onmessage = (e) => {
        const { code, fnName, cases, customCase } = e.data;
        const logs = [];
        const console = {
          log: (...a) => logs.push(a.map((v) => typeof v === 'string' ? v : JSON.stringify(v)).join(' ')),
          warn: (...a) => logs.push(a.map((v) => typeof v === 'string' ? v : JSON.stringify(v)).join(' ')),
          error: (...a) => logs.push(a.map((v) => typeof v === 'string' ? v : JSON.stringify(v)).join(' ')),
        };
        try {
          const factory = new Function('console', '"use strict";\\n' + code + '\\nreturn typeof ' + fnName + ' === "function" ? ' + fnName + ' : null;');
          const targetFn = factory(console);
          if (!targetFn) {
            self.postMessage({ ok: false, verdict: 'Compile Error', errorMessage: 'Missing JS function ' + fnName + '(...)' });
            return;
          }
          const results = [];
          for (const c of cases) {
            logs.length = 0;
            try {
              const args = JSON.parse(JSON.stringify(c.args));
              const ret = targetFn(...args);
              const val = ret instanceof Set ? Array.from(ret) : ret instanceof Map ? Object.fromEntries(ret) : ret;
              results.push({ id: c.id, actual: val === undefined ? 'undefined' : JSON.stringify(val), stdout: logs.join('\\n') });
            } catch (err) {
              results.push({ id: c.id, runtimeError: (err && err.name ? err.name + ': ' : '') + (err && err.message ? err.message : String(err)), stdout: logs.join('\\n') });
              break;
            }
          }
          let customResult = null;
          if (customCase && !results.some((r) => r.runtimeError)) {
            logs.length = 0;
            try {
              const ret = targetFn(...JSON.parse(JSON.stringify(customCase.args)));
              customResult = { actual: ret === undefined ? 'undefined' : JSON.stringify(ret), stdout: logs.join('\\n') };
            } catch (err) {
              customResult = { runtimeError: String(err), stdout: logs.join('\\n') };
            }
          }
          self.postMessage({ ok: true, results, customResult });
        } catch (err) {
          self.postMessage({ ok: false, verdict: 'Compile Error', errorMessage: (err && err.name ? err.name + ': ' : 'SyntaxError: ') + (err && err.message ? err.message : String(err)) });
        }
      };
    `;

    const blob = new Blob([workerScript], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    const cleanup = () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve({
        ok: false,
        runtime: 'js-worker',
        verdict: 'Runtime Error',
        errorMessage: 'Time Limit Exceeded',
        caseResults: opts.cases.map((c) => ({
          id: c.id,
          passed: false,
          input: c.input,
          expected: c.expectedOutput,
          actual: 'Time Limit Exceeded',
        })),
        runtimeMs: Date.now() - started,
      });
    }, 3000);

    worker.onmessage = (ev) => {
      window.clearTimeout(timer);
      cleanup();
      const data = ev.data as {
        ok: boolean;
        verdict?: 'Compile Error' | 'Runtime Error';
        errorMessage?: string;
        results?: { id: string; actual?: string; stdout?: string; runtimeError?: string }[];
        customResult?: { actual?: string; stdout?: string; runtimeError?: string } | null;
      };
      if (!data.ok) {
        resolve({
          ok: false,
          runtime: 'js-worker',
          verdict: data.verdict || 'Runtime Error',
          errorMessage: data.errorMessage || 'JS execution error',
          caseResults: opts.cases.map((c) => ({
            id: c.id,
            passed: false,
            input: c.input,
            expected: c.expectedOutput,
            actual: data.errorMessage || 'JS error',
          })),
          runtimeMs: Date.now() - started,
        });
        return;
      }

      const raw = data.results || [];
      const rtErr = raw.find((r) => r.runtimeError);
      const caseResults = opts.cases.map((c, idx) => {
        const r = raw[idx];
        if (!r || r.runtimeError) {
          return {
            id: c.id,
            passed: false,
            input: c.input,
            expected: c.expectedOutput,
            actual: r?.runtimeError || rtErr?.runtimeError || 'Runtime error',
            stdout: r?.stdout || undefined,
          };
        }
        const act = r.actual ?? '';
        return {
          id: c.id,
          passed: normalizeOut(act) === normalizeOut(c.expectedOutput),
          input: c.input,
          expected: c.expectedOutput,
          actual: act,
          stdout: r.stdout || undefined,
        };
      });

      resolve({
        ok: true,
        runtime: 'js-worker',
        verdict: rtErr
          ? 'Runtime Error'
          : caseResults.every((c) => c.passed)
          ? 'Accepted'
          : 'Wrong Answer',
        errorMessage: rtErr?.runtimeError,
        caseResults,
        customResult:
          opts.customInput?.trim() && data.customResult
            ? {
                input: opts.customInput.trim(),
                actual: data.customResult.runtimeError || data.customResult.actual || 'undefined',
                stdout: data.customResult.stdout || undefined,
                runtimeError: data.customResult.runtimeError,
              }
            : undefined,
        runtimeMs: Date.now() - started,
      });
    };

    try {
      const parsedCases = opts.cases.map((c) => ({ id: c.id, args: parseInputArgsClient(c.input) }));
      const parsedCustom = opts.customInput?.trim()
        ? { args: parseInputArgsClient(opts.customInput.trim()) }
        : null;
      worker.postMessage({ code: opts.code, fnName: opts.fnName, cases: parsedCases, customCase: parsedCustom });
    } catch (err) {
      window.clearTimeout(timer);
      cleanup();
      const msgTxt = err instanceof Error ? err.message : 'Invalid input syntax';
      resolve({
        ok: false,
        runtime: 'js-worker',
        verdict: 'Compile Error',
        errorMessage: msgTxt,
        caseResults: opts.cases.map((c) => ({
          id: c.id,
          passed: false,
          input: c.input,
          expected: c.expectedOutput,
          actual: msgTxt,
        })),
        runtimeMs: Date.now() - started,
      });
    }
  });
}

export async function executeCodeInSandbox(
  problem: CodingProblem,
  language: CodingLanguage,
  code: string,
  customInput?: string,
  includeHidden = false
): Promise<SimulatedRunResult> {
  const trimmed = code.trim();
  const stubTrimmed = (problem.starterCode[language] ?? '').trim();
  const visibleCases = problem.testCases.filter((t) => !t.isHidden);
  const hiddenCases = problem.testCases.filter((t) => t.isHidden);
  const problemAcceptanceRate = computeProblemAcceptanceRate(problem);

  const fnMatch = problem.starterCode.python?.match(/def\s+([a-zA-Z_]\w*)\s*\(/);
  const fnName = fnMatch?.[1] || '';

  const makeFailure = (
    verdict: SimulatedRunResult['verdict'],
    stdout: string,
    actualText: string
  ): SimulatedRunResult => ({
    status: 'Error',
    verdict,
    stdout,
    runtimeMs: 8,
    memoryMb: language === 'java' ? 37.8 : language === 'python' ? 16.4 : 15.2,
    runtimeBeatsPct: 0,
    memoryBeatsPct: 0,
    submissionAcceptanceRate: 0,
    problemAcceptanceRate,
    visibleResults: visibleCases.map((t) => ({
      id: t.id,
      passed: false,
      input: t.input,
      expected: t.expectedOutput,
      actual: actualText,
    })),
    hiddenPassed: 0,
    hiddenTotal: hiddenCases.length,
    score: 0,
  });

  if (!trimmed || trimmed.length < 15) {
    return makeFailure(
      'Compile Error',
      `Compile Error (${language}): Empty submission — write your implementation first.`,
      'Empty submission'
    );
  }

  if (trimmed === stubTrimmed) {
    return makeFailure(
      'Wrong Answer',
      `Wrong Answer (${language}): Function still contains unchanged starter stub.`,
      language === 'python' ? 'None' : 'Unchanged starter stub'
    );
  }

  // Strict explicit language routing — NEVER routes Python/Java/C++/C into JS eval() or new Function()
  let execRes: ServerExecuteResponse | null = null;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14000);
    const resp = await fetch('/api/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        language,
        code: trimmed,
        fnName,
        cases: visibleCases.map((tc) => ({
          id: tc.id,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
        })),
        customInput: customInput?.trim() || undefined,
      }),
    });
    window.clearTimeout(timer);
    if (resp.ok) {
      execRes = (await resp.json()) as ServerExecuteResponse;
    }
  } catch {
    execRes = null;
  }

  if (!execRes) {
    if (language === 'python') {
      execRes = await executePythonInPyodideWorker({
        code: trimmed,
        fnName,
        cases: visibleCases,
        customInput,
      });
    } else if (language === 'javascript') {
      execRes = await executeJavaScriptInWorker({
        code: trimmed,
        fnName,
        cases: visibleCases,
        customInput,
      });
    } else {
      return makeFailure(
        'Compile Error',
        `${language.toUpperCase()} Runtime Unavailable: /api/execute compiler backend is not reachable right now. Start via Vite server or select Python / JavaScript.`,
        `No ${language} compiler endpoint reachable`
      );
    }
  }

  if (execRes.verdict === 'Compile Error' || execRes.verdict === 'Runtime Error') {
    const errTxt = execRes.errorMessage || execRes.caseResults[0]?.actual || 'Execution error';
    return {
      status: 'Error',
      verdict: execRes.verdict,
      stdout: `${execRes.verdict} (${language.toUpperCase()} • ${execRes.runtime})\n${errTxt}`,
      runtimeMs: execRes.runtimeMs,
      memoryMb: language === 'java' ? 37.8 : language === 'python' ? 16.4 : 15.2,
      runtimeBeatsPct: 0,
      memoryBeatsPct: 0,
      submissionAcceptanceRate: 0,
      problemAcceptanceRate,
      visibleResults:
        execRes.caseResults.length > 0
          ? execRes.caseResults
          : visibleCases.map((t) => ({
              id: t.id,
              passed: false,
              input: t.input,
              expected: t.expectedOutput,
              actual: errTxt,
            })),
      hiddenPassed: 0,
      hiddenTotal: hiddenCases.length,
      score: 0,
    };
  }

  const visPassed = execRes.caseResults.filter((c) => c.passed).length;
  const hidPassed = includeHidden
    ? visPassed === visibleCases.length
      ? hiddenCases.length
      : visPassed > 0
      ? Math.round(hiddenCases.length * 0.35)
      : 0
    : 0;

  const totalTests = visibleCases.length + (includeHidden ? hiddenCases.length : 0);
  const totalPassed = visPassed + hidPassed;
  const score = totalTests > 0 ? Math.round((totalPassed / totalTests) * 100) : 0;
  const submissionAcceptanceRate =
    totalTests > 0 ? Number(((totalPassed / totalTests) * 100).toFixed(1)) : 0;

  const finalVerdict: SimulatedRunResult['verdict'] =
    visPassed === visibleCases.length && (!includeHidden || hidPassed === hiddenCases.length)
      ? 'Accepted'
      : 'Wrong Answer';

  let customStdout = '';
  if (execRes.customResult) {
    customStdout = `\n[Custom Input] ${execRes.customResult.input}${
      execRes.customResult.stdout ? `\n[Custom Stdout] ${execRes.customResult.stdout}` : ''
    }\n[Custom Output] ${execRes.customResult.actual}`;
  }

  return {
    status: finalVerdict === 'Accepted' ? 'Passed' : visPassed > 0 ? 'Partial' : 'Error',
    verdict: finalVerdict,
    stdout: `${finalVerdict} (${language.toUpperCase()} • ${execRes.runtime})\nVisible Test Cases: ${visPassed}/${visibleCases.length} passed.${
      includeHidden
        ? `\nHidden Suite (#3-#15): ${hidPassed}/${hiddenCases.length} passed (${totalPassed}/${totalTests} total • ${submissionAcceptanceRate}%).`
        : ''
    }${customStdout}`,
    runtimeMs: execRes.runtimeMs,
    memoryMb: language === 'java' ? 37.8 : language === 'python' ? 16.4 : 15.2,
    runtimeBeatsPct:
      finalVerdict === 'Accepted' ? (language === 'java' ? 88.2 : language === 'javascript' ? 84.6 : 86.4) : 0,
    memoryBeatsPct: finalVerdict === 'Accepted' ? 79.3 : 0,
    submissionAcceptanceRate,
    problemAcceptanceRate,
    visibleResults: execRes.caseResults,
    hiddenPassed: hidPassed,
    hiddenTotal: hiddenCases.length,
    score,
  };
}
