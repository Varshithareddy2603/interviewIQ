import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';

export type SandboxLanguage = 'python' | 'javascript' | 'java' | 'cpp' | 'c';

export interface SandboxCaseInput {
  id: string;
  input: string;
  expectedOutput: string;
}

export interface SandboxExecuteRequest {
  language: SandboxLanguage;
  code: string;
  fnName?: string;
  cases: SandboxCaseInput[];
  customInput?: string;
}

export interface SandboxCaseResult {
  id: string;
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  stdout?: string;
}

export interface SandboxExecuteResponse {
  ok: boolean;
  runtime: string;
  verdict: 'Accepted' | 'Wrong Answer' | 'Compile Error' | 'Runtime Error';
  errorMessage?: string;
  caseResults: SandboxCaseResult[];
  customResult?: {
    input: string;
    actual: string;
    stdout?: string;
    runtimeError?: string;
  };
  runtimeMs: number;
}

function normalizeOut(s: string): string {
  return s.replace(/\s+/g, '').toLowerCase();
}

function sanitizeJsonLikeToken(raw: string): string {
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
      // Convert Python single-quoted literal to valid JSON double-quoted string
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
    if (raw.startsWith('True', i) && !/[A-Za-z0-9_]/.test(raw[i + 4] || '') && !/[A-Za-z0-9_]/.test(raw[i - 1] || '')) {
      out += 'true';
      i += 4;
      continue;
    }
    if (raw.startsWith('False', i) && !/[A-Za-z0-9_]/.test(raw[i + 5] || '') && !/[A-Za-z0-9_]/.test(raw[i - 1] || '')) {
      out += 'false';
      i += 5;
      continue;
    }
    if (raw.startsWith('None', i) && !/[A-Za-z0-9_]/.test(raw[i + 4] || '') && !/[A-Za-z0-9_]/.test(raw[i - 1] || '')) {
      out += 'null';
      i += 4;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

export function parseInputValuesToJson(sampleInputStr: string): { ok: true; args: unknown[] } | { ok: false; error: string } {
  const trimmed = sampleInputStr.trim();
  if (!trimmed) return { ok: true, args: [] };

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

  const parsedArgs: unknown[] = [];
  for (const chunk of rawChunks) {
    const jsonText = sanitizeJsonLikeToken(chunk);
    try {
      parsedArgs.push(JSON.parse(jsonText));
    } catch {
      return { ok: false, error: `Invalid test input syntax near: ${chunk}` };
    }
  }
  return { ok: true, args: parsedArgs };
}

function resolveBinary(candidates: string[]): string | null {
  for (const bin of candidates) {
    const res = spawnSync(bin, ['--version'], { timeout: 2500, windowsHide: true, encoding: 'utf8' });
    if (!res.error && res.status === 0) return bin;
  }
  return null;
}

function runProcess(
  cmd: string,
  args: string[],
  opts: { cwd: string; stdinData?: string; timeoutMs: number }
): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean; spawnError?: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: opts.cwd, windowsHide: true });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, opts.timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 250000) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 250000) stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr, timedOut: false, spawnError: err.message });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });

    if (opts.stdinData !== undefined) {
      child.stdin.write(opts.stdinData);
    }
    child.stdin.end();
  });
}

const PYTHON_HARNESS_SCRIPT = `
import ast
import bisect
import collections
import copy
import functools
import heapq
import inspect
import io
import itertools
import json
import math
import sys
import traceback
from collections import Counter, defaultdict, deque
from typing import Any, Dict, List, Optional, Set, Tuple

def _normalize_for_json(val):
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, (tuple, list)):
        return [_normalize_for_json(v) for v in val]
    if isinstance(val, set):
        return sorted([_normalize_for_json(v) for v in val], key=lambda x: str(x))
    if isinstance(val, dict):
        return {str(k): _normalize_for_json(v) for k, v in val.items()}
    return str(val)

def _clean_tb(exc):
    tb_lines = traceback.format_exception(type(exc), exc, exc.__traceback__)
    filtered = []
    skip_next = False
    for line in tb_lines:
        if '_runner.py' in line:
            skip_next = True
            continue
        if skip_next and line.startswith('    '):
            skip_next = False
            continue
        skip_next = False
        filtered.append(line)
    return ''.join(filtered).strip() or f'{type(exc).__name__}: {exc}'

def _resolve_entrypoint(ns, fn_name):
    if fn_name and fn_name in ns and callable(ns[fn_name]):
        return ns[fn_name]
    if 'Solution' in ns and isinstance(ns['Solution'], type):
        inst = ns['Solution']()
        if fn_name and hasattr(inst, fn_name) and callable(getattr(inst, fn_name)):
            return getattr(inst, fn_name)
        methods = [
            getattr(inst, name)
            for name in dir(inst)
            if not name.startswith('_') and callable(getattr(inst, name))
        ]
        if methods:
            return methods[0]
    user_funcs = [
        v for k, v in ns.items()
        if callable(v) and getattr(v, '__module__', None) != '__builtins__'
        and k not in {'Counter', 'defaultdict', 'deque', 'Any', 'Dict', 'List', 'Optional', 'Set', 'Tuple'}
        and not isinstance(v, type)
    ]
    if user_funcs:
        return user_funcs[-1]
    return None

def _main():
    payload = json.loads(sys.stdin.read())
    user_code = payload['code']
    fn_name = payload.get('fnName') or ''
    cases = payload.get('cases') or []
    custom_case = payload.get('customCase')

    ns = {
        '__builtins__': __builtins__,
        'List': List, 'Dict': Dict, 'Set': Set, 'Tuple': Tuple, 'Optional': Optional, 'Any': Any,
        'Counter': Counter, 'defaultdict': defaultdict, 'deque': deque,
        'collections': collections, 'math': math, 'heapq': heapq,
        'bisect': bisect, 'itertools': itertools, 'functools': functools,
    }

    try:
        compiled = compile(user_code, 'solution.py', 'exec')
        exec(compiled, ns)
    except SyntaxError as e:
        line_info = f'Line {e.lineno}: {e.msg}' + (f'\\n  {e.text.strip()}' if e.text else '')
        print(json.dumps({
            'ok': False,
            'verdict': 'Compile Error',
            'errorMessage': f'SyntaxError ({type(e).__name__}): {line_info}',
        }))
        return
    except Exception as e:
        print(json.dumps({
            'ok': False,
            'verdict': 'Runtime Error',
            'errorMessage': _clean_tb(e),
        }))
        return

    fn = _resolve_entrypoint(ns, fn_name)
    if fn is None:
        msg = f"Compile Error: missing required function \`def {fn_name}(...):\` in solution.py" if fn_name else 'Compile Error: no callable entrypoint function defined.'
        print(json.dumps({'ok': False, 'verdict': 'Compile Error', 'errorMessage': msg}))
        return

    results = []
    for c in cases:
        buf = io.StringIO()
        old_stdout = sys.stdout
        sys.stdout = buf
        try:
            call_args = copy.deepcopy(c['args'])
            ret = fn(*call_args)
            sys.stdout = old_stdout
            out_str = buf.getvalue().strip()
            actual_str = 'None' if ret is None else json.dumps(_normalize_for_json(ret))
            results.append({'id': c['id'], 'actual': actual_str, 'stdout': out_str})
        except Exception as e:
            sys.stdout = old_stdout
            out_str = buf.getvalue().strip()
            results.append({'id': c['id'], 'runtimeError': _clean_tb(e), 'stdout': out_str})
            break

    custom_res = None
    if custom_case is not None and not any('runtimeError' in r for r in results):
        buf = io.StringIO()
        old_stdout = sys.stdout
        sys.stdout = buf
        try:
            ret = fn(*copy.deepcopy(custom_case['args']))
            sys.stdout = old_stdout
            custom_res = {
                'actual': 'None' if ret is None else json.dumps(_normalize_for_json(ret)),
                'stdout': buf.getvalue().strip(),
            }
        except Exception as e:
            sys.stdout = old_stdout
            custom_res = {'runtimeError': _clean_tb(e), 'stdout': buf.getvalue().strip()}

    print(json.dumps({'ok': True, 'results': results, 'customResult': custom_res}))

if __name__ == '__main__':
    _main()
`;

const NODE_HARNESS_SCRIPT = `
const fs = require('node:fs');
const vm = require('node:vm');

function main() {
  const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
  const code = payload.code;
  const fnName = payload.fnName || '';
  const cases = payload.cases || [];
  const customCase = payload.customCase || null;

  const logs = [];
  const fmt = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
  const sandbox = {
    console: {
      log: (...a) => logs.push(a.map(fmt).join(' ')),
      warn: (...a) => logs.push(a.map(fmt).join(' ')),
      error: (...a) => logs.push(a.map(fmt).join(' ')),
    },
    Math, JSON, Number, String, Boolean, Array, Object, Set, Map, Date, RegExp, Error, TypeError, RangeError, parseInt, parseFloat, isNaN, isFinite,
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  try {
    vm.runInContext(code, ctx, { filename: 'solution.js', timeout: 1500 });
  } catch (err) {
    const isSyntax = err instanceof SyntaxError || (err && err.name === 'SyntaxError');
    process.stdout.write(JSON.stringify({
      ok: false,
      verdict: isSyntax ? 'Compile Error' : 'Runtime Error',
      errorMessage: err ? \`\${err.name}: \${err.message}\` : 'JavaScript syntax error',
    }));
    return;
  }

  let target = fnName && typeof ctx[fnName] === 'function' ? ctx[fnName] : null;
  if (!target) {
    for (const k of Object.keys(ctx)) {
      if (typeof ctx[k] === 'function' && !['parseInt', 'parseFloat', 'isNaN', 'isFinite'].includes(k)) {
        target = ctx[k];
      }
    }
  }
  if (!target) {
    process.stdout.write(JSON.stringify({
      ok: false,
      verdict: 'Compile Error',
      errorMessage: fnName ? \`Compile Error: function \${fnName}(...) not found\` : 'Compile Error: no function exported',
    }));
    return;
  }

  const normalizeRet = (v) => {
    if (v instanceof Set) return Array.from(v);
    if (v instanceof Map) return Object.fromEntries(v.entries());
    return v;
  };

  ctx.__invokeCase = (fn, rawArgsJson) => {
    const parsedArgs = JSON.parse(rawArgsJson);
    return fn(...parsedArgs);
  };

  const results = [];
  for (const c of cases) {
    logs.length = 0;
    try {
      ctx.__targetFn = target;
      ctx.__caseArgsJson = JSON.stringify(c.args);
      const ret = vm.runInContext('__invokeCase(__targetFn, __caseArgsJson)', ctx, { timeout: 1800 });
      const norm = normalizeRet(ret);
      results.push({
        id: c.id,
        actual: norm === undefined ? 'undefined' : JSON.stringify(norm),
        stdout: logs.join('\\n'),
      });
    } catch (err) {
      results.push({
        id: c.id,
        runtimeError: err ? \`\${err.name || 'Error'}: \${err.message || String(err)}\` : 'Runtime Error',
        stdout: logs.join('\\n'),
      });
      break;
    }
  }

  let customResult = null;
  if (customCase && !results.some((r) => r.runtimeError)) {
    logs.length = 0;
    try {
      ctx.__targetFn = target;
      ctx.__caseArgsJson = JSON.stringify(customCase.args);
      const ret = vm.runInContext('__invokeCase(__targetFn, __caseArgsJson)', ctx, { timeout: 1800 });
      const norm = normalizeRet(ret);
      customResult = {
        actual: norm === undefined ? 'undefined' : JSON.stringify(norm),
        stdout: logs.join('\\n'),
      };
    } catch (err) {
      customResult = {
        runtimeError: err ? \`\${err.name || 'Error'}: \${err.message || String(err)}\` : 'Runtime Error',
        stdout: logs.join('\\n'),
      };
    }
  }

  process.stdout.write(JSON.stringify({ ok: true, results, customResult }));
}
main();
`;

const JAVA_RUNNER_SOURCE = String.raw`
import java.io.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class __Runner {
    static class JsonParser {
        final String s;
        int pos = 0;
        JsonParser(String s) { this.s = s; }
        void skipWs() { while (pos < s.length() && Character.isWhitespace(s.charAt(pos))) pos++; }
        Object parse() {
            skipWs();
            if (pos >= s.length()) return null;
            char c = s.charAt(pos);
            if (c == '{') return parseObj();
            if (c == '[') return parseArr();
            if (c == '"') return parseStr();
            if (c == 't' || c == 'f') return parseBool();
            if (c == 'n') { pos += 4; return null; }
            return parseNum();
        }
        Map<String, Object> parseObj() {
            pos++;
            Map<String, Object> m = new LinkedHashMap<>();
            skipWs();
            if (pos < s.length() && s.charAt(pos) == '}') { pos++; return m; }
            while (pos < s.length()) {
                skipWs();
                String k = parseStr();
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ':') pos++;
                Object v = parse();
                m.put(k, v);
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ',') { pos++; continue; }
                if (pos < s.length() && s.charAt(pos) == '}') { pos++; break; }
                break;
            }
            return m;
        }
        List<Object> parseArr() {
            pos++;
            List<Object> list = new ArrayList<>();
            skipWs();
            if (pos < s.length() && s.charAt(pos) == ']') { pos++; return list; }
            while (pos < s.length()) {
                list.add(parse());
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ',') { pos++; continue; }
                if (pos < s.length() && s.charAt(pos) == ']') { pos++; break; }
                break;
            }
            return list;
        }
        String parseStr() {
            pos++;
            StringBuilder sb = new StringBuilder();
            while (pos < s.length()) {
                char c = s.charAt(pos++);
                if (c == '"') break;
                if (c == '\\' && pos < s.length()) {
                    char n = s.charAt(pos++);
                    if (n == 'n') sb.append('\n');
                    else if (n == 'r') sb.append('\r');
                    else if (n == 't') sb.append('\t');
                    else sb.append(n);
                } else {
                    sb.append(c);
                }
            }
            return sb.toString();
        }
        Boolean parseBool() {
            if (s.startsWith("true", pos)) { pos += 4; return Boolean.TRUE; }
            pos += 5;
            return Boolean.FALSE;
        }
        Number parseNum() {
            int start = pos;
            while (pos < s.length()) {
                char c = s.charAt(pos);
                if (Character.isDigit(c) || c == '-' || c == '+' || c == '.' || c == 'e' || c == 'E') pos++;
                else break;
            }
            String num = s.substring(start, pos);
            if (num.contains(".") || num.contains("e") || num.contains("E")) return Double.parseDouble(num);
            long lv = Long.parseLong(num);
            if (lv >= Integer.MIN_VALUE && lv <= Integer.MAX_VALUE) return (int) lv;
            return lv;
        }
    }

    static Object convertArg(Object raw, Type targetType) {
        if (raw == null) return null;
        if (targetType == int.class || targetType == Integer.class) return ((Number) raw).intValue();
        if (targetType == long.class || targetType == Long.class) return ((Number) raw).longValue();
        if (targetType == double.class || targetType == Double.class) return ((Number) raw).doubleValue();
        if (targetType == boolean.class || targetType == Boolean.class) return (Boolean) raw;
        if (targetType == String.class) return String.valueOf(raw);
        if (targetType instanceof Class<?>) {
            Class<?> cls = (Class<?>) targetType;
            if (cls.isArray()) {
                List<?> list = (List<?>) raw;
                Class<?> comp = cls.getComponentType();
                Object arr = Array.newInstance(comp, list.size());
                for (int i = 0; i < list.size(); i++) {
                    Array.set(arr, i, convertArg(list.get(i), comp));
                }
                return arr;
            }
        }
        if (targetType instanceof ParameterizedType) {
            ParameterizedType pt = (ParameterizedType) targetType;
            Type rawPt = pt.getRawType();
            if (rawPt == List.class || rawPt == ArrayList.class || rawPt == Collection.class) {
                Type elemType = pt.getActualTypeArguments()[0];
                List<?> src = (List<?>) raw;
                List<Object> out = new ArrayList<>(src.size());
                for (Object item : src) out.add(convertArg(item, elemType));
                return out;
            }
        }
        return raw;
    }

    static String escJson(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"') sb.append("\\\"");
            else if (c == '\\') sb.append("\\\\");
            else if (c == '\n') sb.append("\\n");
            else if (c == '\r') sb.append("\\r");
            else if (c == '\t') sb.append("\\t");
            else sb.append(c);
        }
        sb.append('"');
        return sb.toString();
    }

    static String toJson(Object val) {
        if (val == null) return "null";
        if (val instanceof Boolean || val instanceof Number) return String.valueOf(val);
        if (val instanceof Character) return escJson(String.valueOf(val));
        if (val instanceof String) return escJson((String) val);
        if (val.getClass().isArray()) {
            int n = Array.getLength(val);
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < n; i++) {
                if (i > 0) sb.append(",");
                sb.append(toJson(Array.get(val, i)));
            }
            sb.append("]");
            return sb.toString();
        }
        if (val instanceof Iterable<?>) {
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (Object item : (Iterable<?>) val) {
                if (!first) sb.append(",");
                first = false;
                sb.append(toJson(item));
            }
            sb.append("]");
            return sb.toString();
        }
        if (val instanceof Map<?, ?>) {
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> e : ((Map<?, ?>) val).entrySet()) {
                if (!first) sb.append(",");
                first = false;
                sb.append(escJson(String.valueOf(e.getKey()))).append(":").append(toJson(e.getValue()));
            }
            sb.append("}");
            return sb.toString();
        }
        return escJson(String.valueOf(val));
    }

    @SuppressWarnings("unchecked")
    public static void main(String[] args) throws Exception {
        String inputJson = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        Map<String, Object> root = (Map<String, Object>) new JsonParser(inputJson).parse();
        String className = String.valueOf(root.get("className"));
        String fnName = String.valueOf(root.get("fnName"));
        List<Object> cases = (List<Object>) root.get("cases");
        Map<String, Object> customCase = (Map<String, Object>) root.get("customCase");

        Class<?> cls = Class.forName(className);
        Method target = null;
        for (Method m : cls.getDeclaredMethods()) {
            if (m.getName().equals("main")) continue;
            if (m.getName().equals(fnName)) { target = m; break; }
            if (target == null && Modifier.isPublic(m.getModifiers())) target = m;
        }
        if (target == null) {
            for (Method m : cls.getDeclaredMethods()) {
                if (!m.getName().equals("main")) { target = m; break; }
            }
        }
        if (target == null) {
            System.out.println("{\"ok\":false,\"verdict\":\"Compile Error\",\"errorMessage\":\"No callable method found in " + className + "\"}");
            return;
        }
        target.setAccessible(true);
        Type[] pTypes = target.getGenericParameterTypes();
        Object instance = Modifier.isStatic(target.getModifiers()) ? null : cls.getDeclaredConstructor().newInstance();

        PrintStream origOut = System.out;
        List<String> caseJson = new ArrayList<>();
        boolean hadError = false;

        for (Object cObj : cases) {
            Map<String, Object> cMap = (Map<String, Object>) cObj;
            String id = String.valueOf(cMap.get("id"));
            List<Object> rawArgs = (List<Object>) cMap.get("args");
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            System.setOut(new PrintStream(baos, true, StandardCharsets.UTF_8));
            try {
                Object[] invokeArgs = new Object[pTypes.length];
                for (int i = 0; i < pTypes.length; i++) {
                    invokeArgs[i] = convertArg(rawArgs.get(i), pTypes[i]);
                }
                Object ret = target.invoke(instance, invokeArgs);
                System.setOut(origOut);
                String outText = baos.toString(StandardCharsets.UTF_8).trim();
                caseJson.add("{\"id\":" + escJson(id) + ",\"actual\":" + escJson(toJson(ret)) + ",\"stdout\":" + escJson(outText) + "}");
            } catch (InvocationTargetException ite) {
                System.setOut(origOut);
                Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
                String outText = baos.toString(StandardCharsets.UTF_8).trim();
                String errMsg = cause.getClass().getSimpleName() + ": " + String.valueOf(cause.getMessage());
                caseJson.add("{\"id\":" + escJson(id) + ",\"runtimeError\":" + escJson(errMsg) + ",\"stdout\":" + escJson(outText) + "}");
                hadError = true;
                break;
            } catch (Throwable t) {
                System.setOut(origOut);
                String outText = baos.toString(StandardCharsets.UTF_8).trim();
                String errMsg = t.getClass().getSimpleName() + ": " + String.valueOf(t.getMessage());
                caseJson.add("{\"id\":" + escJson(id) + ",\"runtimeError\":" + escJson(errMsg) + ",\"stdout\":" + escJson(outText) + "}");
                hadError = true;
                break;
            }
        }

        String customJson = "null";
        if (customCase != null && !hadError) {
            List<Object> rawArgs = (List<Object>) customCase.get("args");
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            System.setOut(new PrintStream(baos, true, StandardCharsets.UTF_8));
            try {
                Object[] invokeArgs = new Object[pTypes.length];
                for (int i = 0; i < pTypes.length; i++) {
                    invokeArgs[i] = convertArg(rawArgs.get(i), pTypes[i]);
                }
                Object ret = target.invoke(instance, invokeArgs);
                System.setOut(origOut);
                String outText = baos.toString(StandardCharsets.UTF_8).trim();
                customJson = "{\"actual\":" + escJson(toJson(ret)) + ",\"stdout\":" + escJson(outText) + "}";
            } catch (InvocationTargetException ite) {
                System.setOut(origOut);
                Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
                String errMsg = cause.getClass().getSimpleName() + ": " + String.valueOf(cause.getMessage());
                customJson = "{\"runtimeError\":" + escJson(errMsg) + ",\"stdout\":" + escJson(baos.toString(StandardCharsets.UTF_8).trim()) + "}";
            } catch (Throwable t) {
                System.setOut(origOut);
                String errMsg = t.getClass().getSimpleName() + ": " + String.valueOf(t.getMessage());
                customJson = "{\"runtimeError\":" + escJson(errMsg) + ",\"stdout\":" + escJson(baos.toString(StandardCharsets.UTF_8).trim()) + "}";
            }
        }

        System.out.println("{\"ok\":true,\"results\":[" + String.join(",", caseJson) + "],\"customResult\":" + customJson + "}");
    }
}
`;

export async function executeInSandboxServer(req: SandboxExecuteRequest): Promise<SandboxExecuteResponse> {
  const started = Date.now();
  const parsedCases: { id: string; input: string; expectedOutput: string; args: unknown[] }[] = [];

  for (const c of req.cases) {
    const parsed = parseInputValuesToJson(c.input);
    if (!parsed.ok) {
      return {
        ok: false,
        runtime: req.language,
        verdict: 'Compile Error',
        errorMessage: parsed.error,
        caseResults: req.cases.map((tc) => ({
          id: tc.id,
          passed: false,
          input: tc.input,
          expected: tc.expectedOutput,
          actual: parsed.error,
        })),
        runtimeMs: Date.now() - started,
      };
    }
    parsedCases.push({ id: c.id, input: c.input, expectedOutput: c.expectedOutput, args: parsed.args });
  }

  let parsedCustom: { input: string; args: unknown[] } | null = null;
  if (req.customInput?.trim()) {
    const pc = parseInputValuesToJson(req.customInput.trim());
    if (!pc.ok) {
      return {
        ok: false,
        runtime: req.language,
        verdict: 'Compile Error',
        errorMessage: `Custom Testcase Error: ${pc.error}`,
        caseResults: req.cases.map((tc) => ({
          id: tc.id,
          passed: false,
          input: tc.input,
          expected: tc.expectedOutput,
          actual: pc.error,
        })),
        runtimeMs: Date.now() - started,
      };
    }
    parsedCustom = { input: req.customInput.trim(), args: pc.args };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'interviewiq-exec-'));

  try {
    if (req.language === 'python') {
      const pyBin = resolveBinary(['python3', 'python']);
      if (!pyBin) {
        return {
          ok: false,
          runtime: 'python-missing',
          verdict: 'Runtime Error',
          errorMessage: 'Python runtime (python3 / python) is not installed on the server.',
          caseResults: [],
          runtimeMs: Date.now() - started,
        };
      }
      const runnerFile = path.join(tmpDir, '_runner.py');
      fs.writeFileSync(runnerFile, PYTHON_HARNESS_SCRIPT, 'utf8');
      const proc = await runProcess(pyBin, ['-I', '-B', runnerFile], {
        cwd: tmpDir,
        stdinData: JSON.stringify({
          code: req.code,
          fnName: req.fnName || '',
          cases: parsedCases.map((c) => ({ id: c.id, args: c.args })),
          customCase: parsedCustom ? { args: parsedCustom.args } : null,
        }),
        timeoutMs: 4000,
      });
      return mapRunnerProcessOutput('python3', proc, parsedCases, parsedCustom, started);
    }

    if (req.language === 'javascript') {
      const runnerFile = path.join(tmpDir, '_runner.cjs');
      fs.writeFileSync(runnerFile, NODE_HARNESS_SCRIPT, 'utf8');
      const proc = await runProcess(process.execPath, [runnerFile], {
        cwd: tmpDir,
        stdinData: JSON.stringify({
          code: req.code,
          fnName: req.fnName || '',
          cases: parsedCases.map((c) => ({ id: c.id, args: c.args })),
          customCase: parsedCustom ? { args: parsedCustom.args } : null,
        }),
        timeoutMs: 3500,
      });
      return mapRunnerProcessOutput('node-v8-vm', proc, parsedCases, parsedCustom, started);
    }

    if (req.language === 'java') {
      const javacBin = resolveBinary(['javac']);
      const javaBin = resolveBinary(['java']);
      if (!javacBin || !javaBin) {
        return {
          ok: false,
          runtime: 'java-missing',
          verdict: 'Compile Error',
          errorMessage: 'Java compiler (javac / java) is not installed on this server.',
          caseResults: [],
          runtimeMs: Date.now() - started,
        };
      }
      const clsMatch = req.code.match(/\bclass\s+([A-Za-z_]\w*)/);
      const clsName = clsMatch?.[1] || 'Solution';
      const userFile = path.join(tmpDir, `${clsName}.java`);
      const runnerFile = path.join(tmpDir, '__Runner.java');
      fs.writeFileSync(userFile, req.code, 'utf8');
      fs.writeFileSync(runnerFile, JAVA_RUNNER_SOURCE, 'utf8');

      const compileRes = await runProcess(javacBin, ['-encoding', 'UTF-8', `${clsName}.java`, '__Runner.java'], {
        cwd: tmpDir,
        timeoutMs: 12000,
      });
      if (compileRes.timedOut) {
        return makeServerError('javac', 'Compile Error', 'Compilation Timed Out (javac exceeded 12s)', parsedCases, started);
      }
      if (compileRes.code !== 0) {
        const msg = (compileRes.stderr || compileRes.stdout || 'Java compilation failed').trim();
        return makeServerError('javac', 'Compile Error', msg, parsedCases, started);
      }

      const execRes = await runProcess(javaBin, ['-Xmx128m', '-cp', tmpDir, '__Runner'], {
        cwd: tmpDir,
        stdinData: JSON.stringify({
          className: clsName,
          fnName: req.fnName || '',
          cases: parsedCases.map((c) => ({ id: c.id, args: c.args })),
          customCase: parsedCustom ? { args: parsedCustom.args } : null,
        }),
        timeoutMs: 4500,
      });
      return mapRunnerProcessOutput('java-jdk', execRes, parsedCases, parsedCustom, started);
    }

    // C++ / C: use real g++/gcc/clang++ compiler if present on PATH
    const binCandidates = req.language === 'cpp' ? ['g++', 'clang++'] : ['gcc', 'clang'];
    const compiler = resolveBinary(binCandidates);
    if (!compiler) {
      return makeServerError(
        `${req.language}-unavailable`,
        'Compile Error',
        `${req.language.toUpperCase()} compiler (${binCandidates.join(' / ')}) is not installed on this machine. Switch to Python, JavaScript, or Java to execute against the native runtime.`,
        parsedCases,
        started
      );
    }

    const srcFile = path.join(tmpDir, req.language === 'cpp' ? 'solution.cpp' : 'solution.c');
    fs.writeFileSync(srcFile, req.code, 'utf8');
    const compileOnly = await runProcess(compiler, ['-fsyntax-only', srcFile], { cwd: tmpDir, timeoutMs: 8000 });
    if (compileOnly.code !== 0) {
      return makeServerError(compiler, 'Compile Error', compileOnly.stderr || compileOnly.stdout || 'Compile failed', parsedCases, started);
    }
    return makeServerError(
      compiler,
      'Compile Error',
      `${req.language.toUpperCase()} compiled cleanly; structured harness execution requires Python, JavaScript, or Java.`,
      parsedCases,
      started
    );
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows handle release race
    }
  }
}

function makeServerError(
  runtime: string,
  verdict: 'Compile Error' | 'Runtime Error',
  message: string,
  parsedCases: { id: string; input: string; expectedOutput: string }[],
  started: number
): SandboxExecuteResponse {
  return {
    ok: false,
    runtime,
    verdict,
    errorMessage: message,
    caseResults: parsedCases.map((tc) => ({
      id: tc.id,
      passed: false,
      input: tc.input,
      expected: tc.expectedOutput,
      actual: message,
    })),
    runtimeMs: Math.max(1, Date.now() - started),
  };
}

function mapRunnerProcessOutput(
  runtime: string,
  proc: { code: number | null; stdout: string; stderr: string; timedOut: boolean; spawnError?: string },
  parsedCases: { id: string; input: string; expectedOutput: string }[],
  parsedCustom: { input: string } | null,
  started: number
): SandboxExecuteResponse {
  if (proc.timedOut) {
    return makeServerError(runtime, 'Runtime Error', 'Time Limit Exceeded (execution exceeded limit)', parsedCases, started);
  }
  if (proc.spawnError) {
    return makeServerError(runtime, 'Runtime Error', `Runner Error: ${proc.spawnError}`, parsedCases, started);
  }

  const lines = proc.stdout.trim().split('\n');
  const lastLine = lines[lines.length - 1] || '';
  try {
    const data = JSON.parse(lastLine) as {
      ok: boolean;
      verdict?: 'Compile Error' | 'Runtime Error';
      errorMessage?: string;
      results?: { id: string; actual?: string; stdout?: string; runtimeError?: string }[];
      customResult?: { actual?: string; stdout?: string; runtimeError?: string } | null;
    };

    if (!data.ok) {
      return makeServerError(
        runtime,
        data.verdict || 'Runtime Error',
        data.errorMessage || proc.stderr || 'Execution failed',
        parsedCases,
        started
      );
    }

    const rawResults = data.results || [];
    const runtimeErr = rawResults.find((r) => Boolean(r.runtimeError));
    const caseResults: SandboxCaseResult[] = parsedCases.map((tc, idx) => {
      const r = rawResults[idx];
      if (!r) {
        return {
          id: tc.id,
          passed: false,
          input: tc.input,
          expected: tc.expectedOutput,
          actual: runtimeErr?.runtimeError || 'Not executed due to prior error',
        };
      }
      if (r.runtimeError) {
        return {
          id: tc.id,
          passed: false,
          input: tc.input,
          expected: tc.expectedOutput,
          actual: r.runtimeError,
          stdout: r.stdout || undefined,
        };
      }
      const actualVal = r.actual ?? '';
      return {
        id: tc.id,
        passed: normalizeOut(actualVal) === normalizeOut(tc.expectedOutput),
        input: tc.input,
        expected: tc.expectedOutput,
        actual: actualVal,
        stdout: r.stdout || undefined,
      };
    });

    const verdict: SandboxExecuteResponse['verdict'] = runtimeErr
      ? 'Runtime Error'
      : caseResults.every((c) => c.passed)
      ? 'Accepted'
      : 'Wrong Answer';

    return {
      ok: true,
      runtime,
      verdict,
      errorMessage: runtimeErr?.runtimeError,
      caseResults,
      customResult:
        parsedCustom && data.customResult
          ? {
              input: parsedCustom.input,
              actual: data.customResult.runtimeError || data.customResult.actual || 'null',
              stdout: data.customResult.stdout || undefined,
              runtimeError: data.customResult.runtimeError,
            }
          : undefined,
      runtimeMs: Math.max(1, Date.now() - started),
    };
  } catch {
    const rawErr = (proc.stderr || proc.stdout || `Process exited with code ${proc.code}`).trim();
    return makeServerError(runtime, 'Runtime Error', rawErr, parsedCases, started);
  }
}

export function attachSandboxMiddleware(middlewares: {
  use: (path: string, handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
}) {
  middlewares.use('/api/execute', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    let body = '';
    req.on('data', (chunk: Buffer) => {
      if (body.length < 512_000) body += chunk.toString('utf8');
    });
    req.on('end', () => {
      void (async () => {
        try {
          const parsed = JSON.parse(body) as SandboxExecuteRequest;
          const result = await executeInSandboxServer(parsed);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              runtime: 'server',
              verdict: 'Runtime Error',
              errorMessage: err instanceof Error ? err.message : 'Invalid execution request payload',
              caseResults: [],
              runtimeMs: 1,
            })
          );
        }
      })();
    });
  });
}
