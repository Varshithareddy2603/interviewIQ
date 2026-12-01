/* Real CPython Web Worker (Pyodide) fallback when no backend /api/execute server is active */
let pyodideReadyPromise = null;

async function ensurePyodide() {
  if (!pyodideReadyPromise) {
    pyodideReadyPromise = (async () => {
      importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.js');
      const py = await loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/',
      });
      return py;
    })();
  }
  return pyodideReadyPromise;
}

const PYODIDE_HARNESS = `
import bisect
import collections
import copy
import functools
import heapq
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
    for line in tb_lines:
        if '_pyodide' in line or '<exec>' in line:
            continue
        filtered.append(line)
    return ''.join(filtered).strip() or f'{type(exc).__name__}: {exc}'

def _resolve_entrypoint(ns, fn_name):
    if fn_name and fn_name in ns and callable(ns[fn_name]):
        return ns[fn_name]
    if 'Solution' in ns and isinstance(ns['Solution'], type):
        inst = ns['Solution']()
        if fn_name and hasattr(inst, fn_name) and callable(getattr(inst, fn_name)):
            return getattr(inst, fn_name)
        methods = [getattr(inst, n) for n in dir(inst) if not n.startswith('_') and callable(getattr(inst, n))]
        if methods:
            return methods[0]
    user_funcs = [
        v for k, v in ns.items()
        if callable(v) and getattr(v, '__module__', None) != '__builtins__'
        and k not in {'Counter', 'defaultdict', 'deque', 'Any', 'Dict', 'List', 'Optional', 'Set', 'Tuple'}
        and not isinstance(v, type)
    ]
    return user_funcs[-1] if user_funcs else None

def _run_payload(payload_json):
    payload = json.loads(payload_json)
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
        return json.dumps({
            'ok': False,
            'verdict': 'Compile Error',
            'errorMessage': f'SyntaxError ({type(e).__name__}): {line_info}',
        })
    except Exception as e:
        return json.dumps({
            'ok': False,
            'verdict': 'Runtime Error',
            'errorMessage': _clean_tb(e),
        })

    fn = _resolve_entrypoint(ns, fn_name)
    if fn is None:
        return json.dumps({
            'ok': False,
            'verdict': 'Compile Error',
            'errorMessage': f'Compile Error: missing required function \`def {fn_name}(...):\`' if fn_name else 'Compile Error: no function found.',
        })

    results = []
    for c in cases:
        buf = io.StringIO()
        old_stdout = sys.stdout
        sys.stdout = buf
        try:
            ret = fn(*copy.deepcopy(c['args']))
            sys.stdout = old_stdout
            out_str = buf.getvalue().strip()
            actual_str = 'None' if ret is None else json.dumps(_normalize_for_json(ret))
            results.append({'id': c['id'], 'actual': actual_str, 'stdout': out_str})
        except Exception as e:
            sys.stdout = old_stdout
            results.append({'id': c['id'], 'runtimeError': _clean_tb(e), 'stdout': buf.getvalue().strip()})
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

    return json.dumps({'ok': True, 'results': results, 'customResult': custom_res})
`;

self.onmessage = async (event) => {
  const { id, payload } = event.data || {};
  try {
    const py = await ensurePyodide();
    await py.runPythonAsync(PYODIDE_HARNESS);
    py.globals.set('__payload_json', JSON.stringify(payload));
    const resultJson = await py.runPythonAsync('_run_payload(__payload_json)');
    self.postMessage({ id, ok: true, result: JSON.parse(resultJson) });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Pyodide execution failed',
    });
  }
};
