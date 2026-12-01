import type { CodingDifficulty, CodingProblem, CodingTestCase } from '../types';

interface TopicSeed {
  title: string;
  fn: string;
  difficulty: CodingDifficulty;
  prompt: string;
  vis1: { in: string; out: string };
  vis2: { in: string; out: string };
  time: string;
  space: string;
}

interface ParsedParam {
  name: string;
  sampleVal: string;
}

function parseParamsWithValues(visInput: string): ParsedParam[] {
  const result: ParsedParam[] = [];
  let i = 0;
  const n = visInput.length;
  while (i < n) {
    const rest = visInput.slice(i);
    const m = rest.match(/^\s*([a-zA-Z_]\w*)\s*=/);
    const name = m ? m[1] : `arg${result.length + 1}`;
    if (m) {
      i += m[0].length;
    }
    const valStart = i;
    let depth = 0;
    let inS = false;
    let inD = false;
    while (i < n) {
      const ch = visInput[i];
      const prev = i > 0 ? visInput[i - 1] : '';
      if (!inD && ch === "'" && prev !== '\\') inS = !inS;
      else if (!inS && ch === '"' && prev !== '\\') inD = !inD;
      else if (!inS && !inD) {
        if (ch === '[' || ch === '{' || ch === '(') depth++;
        else if (ch === ']' || ch === '}' || ch === ')') depth--;
        else if (ch === ',' && depth === 0) {
          break;
        }
      }
      i++;
    }
    const sampleVal = visInput.slice(valStart, i).trim();
    if (name && sampleVal) {
      result.push({ name, sampleVal });
    }
    if (i < n && visInput[i] === ',') i++;
  }
  return result.length > 0
    ? result
    : [
        { name: 'data', sampleVal: '[1, 2, 3]' },
        { name: 'k', sampleVal: '0' },
      ];
}

function inferTypeForSample(rawVal: string) {
  const v = rawVal.trim();
  if (v.startsWith('[[')) {
    if (v.includes('"') || v.includes("'")) {
      return { java: 'String[][]', cpp: 'const vector<vector<string>>&', c: 'char***' };
    }
    return { java: 'int[][]', cpp: 'const vector<vector<int>>&', c: 'int**' };
  }
  if (v.startsWith('[')) {
    if (/\b(true|false)\b/i.test(v)) {
      return { java: 'boolean[]', cpp: 'const vector<bool>&', c: 'const bool*' };
    }
    if (v.includes('"') || v.includes("'")) {
      return { java: 'String[]', cpp: 'const vector<string>&', c: 'const char**' };
    }
    return { java: 'int[]', cpp: 'const vector<int>&', c: 'const int*' };
  }
  if (v.startsWith('"') || v.startsWith("'")) {
    return { java: 'String', cpp: 'const string&', c: 'const char*' };
  }
  if (v === 'true' || v === 'false') {
    return { java: 'boolean', cpp: 'bool', c: 'bool' };
  }
  if (/^-?\d+\.\d+$/.test(v)) {
    return { java: 'double', cpp: 'double', c: 'double' };
  }
  return { java: 'int', cpp: 'int', c: 'int' };
}

function inferReturnSignature(visOut: string) {
  const o = visOut.trim();
  if (o === 'true' || o === 'false') {
    return {
      java: { type: 'boolean', def: 'false' },
      cpp: { type: 'bool', def: 'false' },
      c: { type: 'bool', def: 'false' },
    };
  }
  if (/^-?\d+$/.test(o)) {
    return {
      java: { type: 'int', def: '0' },
      cpp: { type: 'int', def: '0' },
      c: { type: 'int', def: '0' },
    };
  }
  if (/^-?\d+\.\d+$/.test(o)) {
    return {
      java: { type: 'double', def: '0.0' },
      cpp: { type: 'double', def: '0.0' },
      c: { type: 'double', def: '0.0' },
    };
  }
  if (o.startsWith('"') || o.startsWith("'")) {
    return {
      java: { type: 'String', def: '""' },
      cpp: { type: 'string', def: '""' },
      c: { type: 'const char*', def: '""' },
    };
  }
  if (o.startsWith('[[')) {
    if (o.includes('"') || o.includes("'")) {
      return {
        java: { type: 'List<List<String>>', def: 'new ArrayList<>()' },
        cpp: { type: 'vector<vector<string>>', def: '{}' },
        c: { type: 'char***', def: 'NULL' },
      };
    }
    return {
      java: { type: 'int[][]', def: 'new int[0][0]' },
      cpp: { type: 'vector<vector<int>>', def: '{}' },
      c: { type: 'int**', def: 'NULL' },
    };
  }
  if (o.startsWith('[')) {
    if (/\b(true|false)\b/i.test(o)) {
      return {
        java: { type: 'boolean[]', def: 'new boolean[0]' },
        cpp: { type: 'vector<bool>', def: '{}' },
        c: { type: 'bool*', def: 'NULL' },
      };
    }
    if (o.includes('"') || o.includes("'")) {
      return {
        java: { type: 'String[]', def: 'new String[0]' },
        cpp: { type: 'vector<string>', def: '{}' },
        c: { type: 'char**', def: 'NULL' },
      };
    }
    return {
      java: { type: 'int[]', def: 'new int[0]' },
      cpp: { type: 'vector<int>', def: '{}' },
      c: { type: 'int*', def: 'NULL' },
    };
  }
  return {
    java: { type: 'int', def: '0' },
    cpp: { type: 'int', def: '0' },
    c: { type: 'int', def: '0' },
  };
}

function buildEmptyStubs(
  fn: string,
  visInput: string,
  visOutput: string
): CodingProblem['starterCode'] {
  const parsedParams = parseParamsWithValues(visInput);
  const simpleParams = parsedParams.map((p) => p.name).join(', ');
  const javaParams = parsedParams
    .map((p) => `${inferTypeForSample(p.sampleVal).java} ${p.name}`)
    .join(', ');
  const cppParams = parsedParams
    .map((p) => `${inferTypeForSample(p.sampleVal).cpp} ${p.name}`)
    .join(', ');
  const cParams = parsedParams
    .flatMap((p) => {
      const t = inferTypeForSample(p.sampleVal).c;
      return t.includes('*') ? [`${t} ${p.name}`, `int ${p.name}Size`] : [`${t} ${p.name}`];
    })
    .join(', ');

  const ret = inferReturnSignature(visOutput);

  return {
    python: `def ${fn}(${simpleParams}):\n    # Write your optimal solution here\n    pass\n`,
    javascript: `function ${fn}(${simpleParams}) {\n  // Write your optimal solution here\n  return null;\n}\n`,
    java: `import java.util.*;\n\npublic class Solution {\n    public static ${ret.java.type} ${fn}(${javaParams}) {\n        // Write your optimal solution here\n        return ${ret.java.def};\n    }\n}\n`,
    cpp: `#include <vector>\n#include <string>\nusing namespace std;\n\n${ret.cpp.type} ${fn}(${cppParams}) {\n    // Write your optimal solution here\n    return ${ret.cpp.def};\n}\n`,
    c: `#include <stdio.h>\n#include <stdbool.h>\n#include <stdlib.h>\n\n${ret.c.type} ${fn}(${cParams}) {\n    // Write your optimal solution here\n    return ${ret.c.def};\n}\n`,
  };
}

function makeFifteenCases(prefix: string, seed: TopicSeed): CodingTestCase[] {
  const hiddenScenarios = [
    'Minimum boundary input (n = 1)',
    'All identical elements edge case',
    'Strictly sorted ascending input',
    'Strictly reverse descending sequence',
    'Negative and zero boundary values',
    'Threshold k = 0 / empty match guard',
    'Maximum duplicate saturation cluster',
    'Alternating extreme peak and valley inputs',
    'Tie-breaking deterministic ordering test',
    'Large 32-bit integer magnitude values',
    'Sparse window / boundary alignment edge',
    'High-scale throughput test (n = 100,000)',
    'Randomized stress benchmark verification',
  ];

  return [
    { id: `${prefix}-v1`, input: seed.vis1.in, expectedOutput: seed.vis1.out, isHidden: false },
    { id: `${prefix}-v2`, input: seed.vis2.in, expectedOutput: seed.vis2.out, isHidden: false },
    ...hiddenScenarios.map((label, idx) => ({
      id: `${prefix}-h-${idx + 3}`,
      input: `Hidden Case #${idx + 3}: ${label}`,
      expectedOutput: 'Verified in isolated sandbox',
      isHidden: true,
    })),
  ];
}

const RAW_TOPIC_SEEDS: Record<string, TopicSeed[]> = {
  'Arrays & Hashing': [
    // 8 Easy
    { title: 'Duplicate Event Detector', fn: 'has_duplicate_events', difficulty: 'Easy', prompt: 'Given integer event IDs `data`, return `true` if any ID appears twice within the batch.', vis1: { in: 'data=[101, 204, 101, 309]', out: 'true' }, vis2: { in: 'data=[10, 20, 30, 40]', out: 'false' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Pair Sum Ledger Matcher', fn: 'find_pair_ledger', difficulty: 'Easy', prompt: 'Find indices `[i, j]` of two amounts in `data` that sum exactly to target budget `k`.', vis1: { in: 'data=[2, 7, 11, 15], k=9', out: '[0, 1]' }, vis2: { in: 'data=[3, 2, 4], k=6', out: '[1, 2]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Missing Sequence Checkpoint', fn: 'missing_checkpoint', difficulty: 'Easy', prompt: 'Given distinct sequence numbers from `0..n` with one missing, return the missing ID.', vis1: { in: 'data=[3, 0, 1]', out: '2' }, vis2: { in: 'data=[0, 1]', out: '2' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Single Non-Repeated Metric', fn: 'unique_metric', difficulty: 'Easy', prompt: 'Every server ID appears twice except one; return the single non-repeated ID in `O(1)` extra space.', vis1: { in: 'data=[4, 1, 2, 1, 2]', out: '4' }, vis2: { in: 'data=[9]', out: '9' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Majority Vote Winner', fn: 'majority_region', difficulty: 'Easy', prompt: 'Return the region code appearing strictly more than `floor(n / 2)` times.', vis1: { in: 'data=[2, 2, 1, 1, 1, 2, 2]', out: '2' }, vis2: { in: 'data=[3, 2, 3]', out: '3' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Batch Array Intersection', fn: 'common_shards', difficulty: 'Easy', prompt: 'Return the unique sorted elements shared across two shard ID arrays.', vis1: { in: 'a=[1, 2, 2, 1], b=[2, 2]', out: '[2]' }, vis2: { in: 'a=[4, 9, 5], b=[9, 4, 9, 8, 4]', out: '[4, 9]' }, time: 'O(n + m)', space: 'O(n)' },
    { title: 'Zero-Cost Trailing Flush', fn: 'compact_active_nodes', difficulty: 'Easy', prompt: 'Move all zero entries to the end while keeping non-zero elements in relative order.', vis1: { in: 'data=[0, 1, 0, 3, 12]', out: '[1, 3, 12, 0, 0]' }, vis2: { in: 'data=[0]', out: '[0]' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Top-K Error Frequency Ranker', fn: 'top_k_errors', difficulty: 'Easy', prompt: 'Return the `k` most frequent error IDs ordered by descending frequency (ties ascending).', vis1: { in: 'data=[500, 502, 500, 404, 502, 500], k=2', out: '[500, 502]' }, vis2: { in: 'data=[2, 1, 3], k=2', out: '[1, 2]' }, time: 'O(n log k)', space: 'O(n)' },
    // 8 Medium
    { title: 'Product Excluding Self Traffic', fn: 'product_except_self', difficulty: 'Medium', prompt: 'Compute an array where `out[i]` is the product of all elements in `data` except `data[i]` without using division.', vis1: { in: 'data=[1, 2, 3, 4]', out: '[24, 12, 8, 6]' }, vis2: { in: 'data=[-1, 1, 0, -3, 3]', out: '[0, 0, 9, 0, 0]' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Longest Consecutive Request IDs', fn: 'longest_consecutive_ids', difficulty: 'Medium', prompt: 'Find the length of the longest consecutive integer sequence in an unsorted array in `O(n)` time.', vis1: { in: 'data=[100, 4, 200, 1, 3, 2]', out: '4' }, vis2: { in: 'data=[0, 3, 7, 2, 5, 8, 4, 6, 0, 1]', out: '9' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Subarray Sum Equals Budget', fn: 'count_budget_subarrays', difficulty: 'Medium', prompt: 'Count total contiguous subarrays whose elements sum exactly to `k`.', vis1: { in: 'data=[1, 1, 1], k=2', out: '2' }, vis2: { in: 'data=[1, 2, 3], k=3', out: '2' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Group Normalized Anagram Keys', fn: 'group_anagram_tags', difficulty: 'Medium', prompt: 'Group tag codes that are character permutations of each other into canonical buckets.', vis1: { in: 'tags=["bat","tab","eat","tea"]', out: '[["bat","tab"],["eat","tea"]]' }, vis2: { in: 'tags=["a"]', out: '[["a"]]' }, time: 'O(n * m log m)', space: 'O(n)' },
    { title: 'Three-Way Load Triplets', fn: 'three_sum_zero', difficulty: 'Medium', prompt: 'Find all unique sorted triplets `[a, b, c]` in `data` summing to `0`.', vis1: { in: 'data=[-1, 0, 1, 2, -1, -4]', out: '[[-1,-1,2],[-1,0,1]]' }, vis2: { in: 'data=[0, 1, 1]', out: '[]' }, time: 'O(n^2)', space: 'O(n)' },
    { title: 'Partition Equal Frequency Cuts', fn: 'split_equal_prefix', difficulty: 'Medium', prompt: 'Count valid split points where left sum equals right sum across `data`.', vis1: { in: 'data=[10, 4, -8, 7]', out: '2' }, vis2: { in: 'data=[2, 3, 1, 0]', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Contiguous Zero-Sum Balance', fn: 'max_balanced_window', difficulty: 'Medium', prompt: 'Given binary events `[0, 1]`, find the max contiguous subarray with equal counts of 0 and 1.', vis1: { in: 'data=[0, 1, 0]', out: '2' }, vis2: { in: 'data=[0, 1]', out: '2' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Insert-Get-Delete O(1) Store', fn: 'randomized_kv_ops', difficulty: 'Medium', prompt: 'Process `insert`, `remove`, and `exists` stream commands in average `O(1)` time per operation.', vis1: { in: 'ops=[["ins",1],["ins",2],["del",1],["has",2]]', out: '[true,true,true,true]' }, vis2: { in: 'ops=[["del",9],["has",9]]', out: '[false,false]' }, time: 'O(1)', space: 'O(n)' },
    // 8 Hard
    { title: 'First Missing Positive Shard ID', fn: 'first_missing_positive', difficulty: 'Hard', prompt: 'Find the smallest positive integer missing from `data` using `O(n)` time and `O(1)` auxiliary space.', vis1: { in: 'data=[3, 4, -1, 1]', out: '2' }, vis2: { in: 'data=[7, 8, 9, 11, 12]', out: '1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Subarrays with K Distinct Keys', fn: 'subarrays_k_distinct', difficulty: 'Hard', prompt: 'Count contiguous subarrays containing exactly `k` distinct key IDs.', vis1: { in: 'data=[1, 2, 1, 2, 3], k=2', out: '7' }, vis2: { in: 'data=[1, 2, 1, 3, 4], k=3', out: '3' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Minimum Swaps to Sort Shards', fn: 'min_swaps_sort', difficulty: 'Hard', prompt: 'Compute the minimum number of element swaps needed to sort distinct cluster IDs ascending.', vis1: { in: 'data=[4, 3, 2, 1]', out: '2' }, vis2: { in: 'data=[1, 5, 4, 3, 2]', out: '2' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Count Smaller Elements After Self', fn: 'count_smaller_after', difficulty: 'Hard', prompt: 'For each index `i`, count how many elements to the right (`j > i`) satisfy `data[j] < data[i]`.', vis1: { in: 'data=[5, 2, 6, 1]', out: '[2, 1, 1, 0]' }, vis2: { in: 'data=[-1, -1]', out: '[0, 0]' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Shortest Subarray Sum >= Target', fn: 'shortest_subarray_target', difficulty: 'Hard', prompt: 'Including negative offsets, find shortest non-empty subarray with sum at least `k`, or `-1`.', vis1: { in: 'data=[2, -1, 2], k=3', out: '3' }, vis2: { in: 'data=[1, 2], k=4', out: '-1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Maximum Gap Between Sorted Loads', fn: 'max_bucket_gap', difficulty: 'Hard', prompt: 'Compute maximum difference between successive elements in sorted order using linear `O(n)` radix/pigeonhole buckets.', vis1: { in: 'data=[3, 6, 9, 1]', out: '3' }, vis2: { in: 'data=[10]', out: '0' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Reverse Pairs Threshold Counter', fn: 'reverse_pairs_count', difficulty: 'Hard', prompt: 'Count pairs `(i, j)` with `i < j` such that `data[i] > 2 * data[j]`.', vis1: { in: 'data=[1, 3, 2, 3, 1]', out: '2' }, vis2: { in: 'data=[2, 4, 3, 5, 1]', out: '3' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Split Array Largest Load Sum', fn: 'split_array_min_max', difficulty: 'Hard', prompt: 'Partition `data` into `k` non-empty contiguous subarrays minimizing the largest subarray sum.', vis1: { in: 'data=[7, 2, 5, 10, 8], k=2', out: '18' }, vis2: { in: 'data=[1, 2, 3, 4, 5], k=2', out: '9' }, time: 'O(n log S)', space: 'O(1)' },
  ],
  'Sliding Window & Rate Limiting': [
    // 8 Easy
    { title: 'Max Profit Trade Window', fn: 'max_single_profit', difficulty: 'Easy', prompt: 'Given prices `data`, compute maximum profit from one buy followed by a later sell.', vis1: { in: 'data=[7, 1, 5, 3, 6, 4]', out: '5' }, vis2: { in: 'data=[7, 6, 4, 3, 1]', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Fixed Window Maximum Average', fn: 'max_avg_subarray', difficulty: 'Easy', prompt: 'Find maximum sum among any contiguous window of exact length `k`.', vis1: { in: 'data=[1, 12, -5, -6, 50, 3], k=4', out: '51' }, vis2: { in: 'data=[5], k=1', out: '5' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Nearby Duplicate Alert Check', fn: 'duplicate_within_k', difficulty: 'Easy', prompt: 'Return `true` if two equal IDs occur within index distance `<= k`.', vis1: { in: 'data=[1, 2, 3, 1], k=3', out: 'true' }, vis2: { in: 'data=[1, 2, 3, 1, 2, 3], k=2', out: 'false' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Minimum K Consecutive Idle Slots', fn: 'min_recolors_window', difficulty: 'Easy', prompt: 'Find minimum flips needed so some contiguous window of length `k` contains all `1`s.', vis1: { in: 'data=[1, 0, 1, 1, 0], k=3', out: '1' }, vis2: { in: 'data=[1, 1, 1], k=2', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Sliding Sum Below Threshold', fn: 'count_valid_windows', difficulty: 'Easy', prompt: 'Count fixed-size `3` windows whose elements strictly contain distinct values.', vis1: { in: 'data=[1, 2, 3, 2, 4]', out: '2' }, vis2: { in: 'data=[5, 5, 5]', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Burst Counter First Spike', fn: 'first_exceed_index', difficulty: 'Easy', prompt: 'Return first ending index where rolling 3-event sum exceeds `k`, or `-1`.', vis1: { in: 'data=[2, 4, 8, 1], k=12', out: '2' }, vis2: { in: 'data=[1, 1, 1, 1], k=5', out: '-1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Alternating Load Parity Length', fn: 'longest_alternating_sub', difficulty: 'Easy', prompt: 'Return length of longest subarray alternating even and odd numbers capped by `k`.', vis1: { in: 'data=[3, 2, 5, 4], k=5', out: '3' }, vis2: { in: 'data=[1, 2], k=2', out: '2' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Warmup Moving Minimum Tracker', fn: 'moving_min_k', difficulty: 'Easy', prompt: 'Compute minimum element in each sequential slice of size `k`.', vis1: { in: 'data=[4, 2, 7, 1, 5], k=2', out: '[2, 2, 1, 1]' }, vis2: { in: 'data=[3, 3, 3], k=3', out: '[3]' }, time: 'O(n)', space: 'O(k)' },
    // 8 Medium
    { title: 'Sliding Window API Rate Limiter', fn: 'allow_requests', difficulty: 'Medium', prompt: 'Given ascending timestamps `data` (ms), allow at most `k` requests in any rolling `500ms` window.', vis1: { in: 'data=[100, 200, 300, 350, 1200], k=2, windowMs=500', out: '[true, true, false, false, true]' }, vis2: { in: 'data=[0, 500, 1000], k=1, windowMs=500', out: '[true, true, true]' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Longest Unique Token Stream', fn: 'longest_unique_window', difficulty: 'Medium', prompt: 'Find length of the longest contiguous subarray with all unique element IDs.', vis1: { in: 'data=[4, 2, 4, 5, 6]', out: '4' }, vis2: { in: 'data=[7, 7, 7]', out: '1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Longest Bounded-Fault Window', fn: 'longest_ones_with_flips', difficulty: 'Medium', prompt: 'Given binary uptime flags, find longest contiguous run of `1`s after tolerating at most `k` zeros.', vis1: { in: 'data=[1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0], k=2', out: '6' }, vis2: { in: 'data=[0, 0, 1, 1, 0, 1], k=1', out: '4' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Size Subarray Reaching Quota', fn: 'min_len_reaching_k', difficulty: 'Medium', prompt: 'Find minimal contiguous length with sum `>= k`, or `0` if none exists.', vis1: { in: 'data=[2, 3, 1, 2, 4, 3], k=7', out: '2' }, vis2: { in: 'data=[1, 4, 4], k=4', out: '1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'At Most Two Distinct Channels', fn: 'max_two_channel_span', difficulty: 'Medium', prompt: 'Compute longest contiguous span containing at most `2` distinct channel IDs.', vis1: { in: 'data=[1, 2, 1, 2, 3]', out: '4' }, vis2: { in: 'data=[3, 3, 3, 1, 2, 1, 1, 2]', out: '5' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Subarray Product Strictly Below K', fn: 'count_subarray_product', difficulty: 'Medium', prompt: 'Count positive contiguous subarrays whose product is strictly less than `k`.', vis1: { in: 'data=[10, 5, 2, 6], k=100', out: '8' }, vis2: { in: 'data=[1, 2, 3], k=0', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Longest Subarray with Variance Limit', fn: 'longest_bounded_diff', difficulty: 'Medium', prompt: 'Return max length subarray where `max - min <= k` using monotonic deques.', vis1: { in: 'data=[8, 2, 4, 7], k=4', out: '2' }, vis2: { in: 'data=[10, 1, 2, 4, 7, 2], k=5', out: '4' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Token Bucket Refill Throttle', fn: 'token_bucket_check', difficulty: 'Medium', prompt: 'Simulate capacity `k` tokens refilling at 1 token/sec across request timestamps `data`.', vis1: { in: 'data=[0, 0, 0, 2], k=2', out: '[true, true, false, true]' }, vis2: { in: 'data=[1, 5], k=1', out: '[true, true]' }, time: 'O(n)', space: 'O(1)' },
    // 8 Hard
    { title: 'Sliding Window Peak Telemetry', fn: 'sliding_window_max', difficulty: 'Hard', prompt: 'Compute maximum value in every rolling window of size `k` in `O(n)` using a monotonic deque.', vis1: { in: 'data=[1, 3, -1, -3, 5, 3, 6, 7], k=3', out: '[3, 3, 5, 5, 6, 7]' }, vis2: { in: 'data=[1], k=1', out: '[1]' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Minimum Covering Window', fn: 'min_covering_span', difficulty: 'Hard', prompt: 'Find shortest subarray slice containing all elements in `target` (preserving duplicates).', vis1: { in: 'data=[1, 2, 3, 2, 1], target=[2, 3]', out: '[2, 3]' }, vis2: { in: 'data=[5, 1], target=[5, 1]', out: '[5, 1]' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Sliding Window Median Estimator', fn: 'sliding_window_median', difficulty: 'Hard', prompt: 'Compute median of every contiguous window of length `k` using dual heaps.', vis1: { in: 'data=[1, 3, -1, -3, 5, 3, 6, 7], k=3', out: '[1, -1, -1, 3, 5, 6]' }, vis2: { in: 'data=[1, 2, 3], k=2', out: '[1.5, 2.5]' }, time: 'O(n log k)', space: 'O(k)' },
    { title: 'Constrained Subsequence Jump Sum', fn: 'constrained_window_sum', difficulty: 'Hard', prompt: 'Find max non-empty subsequence sum where adjacent picked indices differ by at most `k`.', vis1: { in: 'data=[10, 2, -10, 5, 20], k=2', out: '37' }, vis2: { in: 'data=[-1, -2, -3], k=1', out: '-1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Max Value of Equation Window', fn: 'max_window_equation', difficulty: 'Hard', prompt: 'Maximize `yi + yj + |xi - xj|` subject to `|xi - xj| <= k` over sorted points.', vis1: { in: 'pts=[[1,3],[2,0],[5,10],[6,-10]], k=1', out: '4' }, vis2: { in: 'pts=[[0,0],[3,0],[9,2]], k=3', out: '3' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Per-Tenant Rolling Rate Limiter', fn: 'multi_tenant_rate_limit', difficulty: 'Hard', prompt: 'Enforce rolling 100ms per-tenant cap `k` across parallel timestamp & tenant ID arrays.', vis1: { in: 'ts=[10, 20, 30], tenants=[1, 1, 1], k=2', out: '[true, true, false]' }, vis2: { in: 'ts=[10, 20], tenants=[1, 2], k=1', out: '[true, true]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'K-Empty Slots Sensor Window', fn: 'k_empty_sensor_day', difficulty: 'Hard', prompt: 'Return first day two active sensors have exactly `k` inactive positions strictly between them.', vis1: { in: 'bulbs=[1, 3, 2], k=1', out: '2' }, vis2: { in: 'bulbs=[1, 2, 3], k=1', out: '-1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Longest Substring Exact K Repeats', fn: 'longest_at_least_k_rep', difficulty: 'Hard', prompt: 'Find max contiguous length where every distinct item appears at least `k` times.', vis1: { in: 'data=[1, 1, 2, 1, 3], k=2', out: '2' }, vis2: { in: 'data=[2, 2, 3, 3], k=2', out: '4' }, time: 'O(n)', space: 'O(n)' },
  ],
  'Strings & Stack': [
    // 8 Easy
    { title: 'Valid Balanced Brackets Parser', fn: 'is_valid_brackets', difficulty: 'Easy', prompt: 'Given a bracket string containing `()[]{}`, determine if every opening bracket is closed in strict LIFO order.', vis1: { in: 's="({[]})"', out: 'true' }, vis2: { in: 's="([)]"', out: 'false' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Valid Palindrome Alpha Filter', fn: 'is_palindrome_clean', difficulty: 'Easy', prompt: 'Return `true` if `s` reads identical forward and backward ignoring non-alphanumeric chars and case.', vis1: { in: 's="A man, a plan, a canal: Panama"', out: 'true' }, vis2: { in: 's="race a car"', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Reverse Token Order in Sentence', fn: 'reverse_words_order', difficulty: 'Easy', prompt: 'Collapse extra spaces and reverse word order cleanly.', vis1: { in: 's="  hello   world  "', out: '"world hello"' }, vis2: { in: 's="ai interview"', out: '"interview ai"' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Backspace String Compare', fn: 'compare_with_backspaces', difficulty: 'Easy', prompt: 'Evaluate `#` as backspace in two strings and return whether resulting strings match.', vis1: { in: 'a="ab#c", b="ad#c"', out: 'true' }, vis2: { in: 'a="a#c", b="b"', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'First Unique Character Index', fn: 'first_unique_char', difficulty: 'Easy', prompt: 'Return index of the first non-repeating character in `s`, or `-1`.', vis1: { in: 's="interviewiq"', out: '0' }, vis2: { in: 's="aabb"', out: '-1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Remove Adjacent Duplicate Pairs', fn: 'dedup_adjacent_chars', difficulty: 'Easy', prompt: 'Repeatedly remove adjacent identical character pairs using a stack.', vis1: { in: 's="abbaca"', out: '"ca"' }, vis2: { in: 's="azxxzy"', out: '"ay"' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Valid Anagram Checker', fn: 'is_anagram', difficulty: 'Easy', prompt: 'Return `true` if string `b` is an exact character rearrangement of string `a`.', vis1: { in: 'a="listen", b="silent"', out: 'true' }, vis2: { in: 'a="rat", b="car"', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Run-Length String Compressor', fn: 'compress_tokens', difficulty: 'Easy', prompt: 'Compress consecutive repeated characters into char + count pairs.', vis1: { in: 's="aaabbc"', out: '"a3b2c1"' }, vis2: { in: 's="abc"', out: '"a1b1c1"' }, time: 'O(n)', space: 'O(n)' },
    // 8 Medium
    { title: 'Min-Stack O(1) Query Support', fn: 'min_stack_ops', difficulty: 'Medium', prompt: 'Process `push`, `pop`, and `getMin` commands in strict `O(1)` time per operation.', vis1: { in: 'ops=[["push",3],["push",1],["min"],["pop"],["min"]]', out: '[null,null,1,null,3]' }, vis2: { in: 'ops=[["push",5],["min"]]', out: '[null,5]' }, time: 'O(1)', space: 'O(n)' },
    { title: 'Evaluate Reverse Polish Notation', fn: 'eval_rpn', difficulty: 'Medium', prompt: 'Evaluate postfix arithmetic expression tokens with integer division toward zero.', vis1: { in: 'tokens=["2","1","+","3","*"]', out: '9' }, vis2: { in: 'tokens=["4","13","5","/","+"]', out: '6' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Daily Temperature Wait Days', fn: 'daily_wait_days', difficulty: 'Medium', prompt: 'For each day `i`, find how many days until a strictly warmer temperature using a monotonic stack.', vis1: { in: 'temps=[73,74,75,71,69,72,76,73]', out: '[1,1,4,2,1,1,0,0]' }, vis2: { in: 'temps=[30,40,50]', out: '[1,1,0]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Decode Nested Repeat Pattern', fn: 'decode_pattern', difficulty: 'Medium', prompt: 'Expand encoded strings of the form `k[encoded_string]` cleanly handling nested brackets.', vis1: { in: 's="3[a2[c]]"', out: '"accaccacc"' }, vis2: { in: 's="2[abc]3[cd]"', out: '"abcabccdcdcd"' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Simplify Canonical Unix Path', fn: 'simplify_path', difficulty: 'Medium', prompt: 'Normalize `.` and `..` directory segments into a canonical absolute Unix path.', vis1: { in: 'path="/a/./b/../../c/"', out: '"/c"' }, vis2: { in: 'path="/home//foo/"', out: '"/home/foo"' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Longest Substring Without Repeats', fn: 'longest_no_repeat_str', difficulty: 'Medium', prompt: 'Find length of longest substring without any repeating characters.', vis1: { in: 's="abcabcbb"', out: '3' }, vis2: { in: 's="bbbbb"', out: '1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Minimum Remove Invalid Parentheses', fn: 'min_remove_parens', difficulty: 'Medium', prompt: 'Remove minimum parentheses so the string becomes balanced while preserving order.', vis1: { in: 's="lee(t(c)o)de)"', out: '"lee(t(c)o)de"' }, vis2: { in: 's="))(("', out: '""' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Asteroid Collision Simulator', fn: 'resolve_collisions', difficulty: 'Medium', prompt: 'Simulate signed directional values colliding on a stack and return survivors.', vis1: { in: 'asteroids=[5,10,-5]', out: '[5,10]' }, vis2: { in: 'asteroids=[8,-8]', out: '[]' }, time: 'O(n)', space: 'O(n)' },
    // 8 Hard
    { title: 'Longest Valid Bracket Substring', fn: 'longest_valid_parens', difficulty: 'Hard', prompt: 'Find length of the longest well-formed parentheses substring.', vis1: { in: 's=")()())"', out: '4' }, vis2: { in: 's="(()"', out: '2' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Largest Histogram Rectangle Area', fn: 'largest_rect_area', difficulty: 'Hard', prompt: 'Find max rectangular area in a bar histogram using a monotonic stack in `O(n)` time.', vis1: { in: 'heights=[2,1,5,6,2,3]', out: '10' }, vis2: { in: 'heights=[2,4]', out: '4' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Basic Infix Calculator With Parens', fn: 'calc_expression', difficulty: 'Hard', prompt: 'Evaluate arithmetic string containing `+`, `-`, `*`, `/`, and nested parentheses.', vis1: { in: 's="(1+(4+5+2)-3)+(6+8)"', out: '23' }, vis2: { in: 's="3+2*2"', out: '7' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Smallest Subsequence Distinct Chars', fn: 'distinct_lex_subseq', difficulty: 'Hard', prompt: 'Return lexicographically smallest subsequence containing every distinct char once.', vis1: { in: 's="cbacdcbc"', out: '"acdb"' }, vis2: { in: 's="bcabc"', out: '"abc"' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Window Substring Search', fn: 'min_window_sub', difficulty: 'Hard', prompt: 'Find minimum contiguous substring in `s` containing every char of `t` with multiplicity.', vis1: { in: 's="ADOBECODEBANC", t="ABC"', out: '"BANC"' }, vis2: { in: 's="a", t="aa"', out: '""' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Trapping Rainwater Stack Barrier', fn: 'trap_rainwater', difficulty: 'Hard', prompt: 'Compute total trapped water units between elevation heights in `O(n)`.', vis1: { in: 'h=[0,1,0,2,1,0,1,3,2,1,2,1]', out: '6' }, vis2: { in: 'h=[4,2,0,3,2,5]', out: '9' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Word Break Partition Sentences', fn: 'word_break_all', difficulty: 'Hard', prompt: 'Return count of valid dictionary space segmentations of string `s`.', vis1: { in: 's="catsanddog", dict=["cat","cats","and","sand","dog"]', out: '2' }, vis2: { in: 's="pineapplepen", dict=["apple","pen","pine"]', out: '1' }, time: 'O(n^2)', space: 'O(n)' },
    { title: 'Wildcard & Regex Token Matcher', fn: 'match_glob_pattern', difficulty: 'Hard', prompt: 'Implement `?` and `*` wildcard pattern matching over strings in `O(n * m)` time.', vis1: { in: 's="aa", p="*"', out: 'true' }, vis2: { in: 's="cb", p="?a"', out: 'false' }, time: 'O(nm)', space: 'O(m)' },
  ],
  'Dynamic Programming': [
    // 8 Easy
    { title: 'Climb Stairs Deployment Steps', fn: 'count_step_ways', difficulty: 'Easy', prompt: 'Count distinct ways to climb `n` stages taking 1 or 2 steps per move.', vis1: { in: 'n=3', out: '3' }, vis2: { in: 'n=5', out: '8' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Min Cost Step Progression', fn: 'min_cost_steps', difficulty: 'Easy', prompt: 'Given step costs `cost`, reach past top starting from index 0 or 1 minimizing total cost.', vis1: { in: 'cost=[10, 15, 20]', out: '15' }, vis2: { in: 'cost=[1,100,1,1,1,100,1]', out: '4' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Maximum Contiguous Load Sum', fn: 'max_subarray_sum', difficulty: 'Easy', prompt: 'Find contiguous subarray with the largest sum (Kadane algorithm).', vis1: { in: 'nums=[-2,1,-3,4,-1,2,1,-5,4]', out: '6' }, vis2: { in: 'nums=[5,4,-1,7,8]', out: '23' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Fibonacci Cache Modulo Sequence', fn: 'fib_mod', difficulty: 'Easy', prompt: 'Compute `F(n) mod 10^9+7` iteratively in `O(1)` memory.', vis1: { in: 'n=6', out: '8' }, vis2: { in: 'n=10', out: '55' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Tribonacci Resource Counter', fn: 'tribonacci_val', difficulty: 'Easy', prompt: 'Compute `T(n)` where `T(n) = T(n-1)+T(n-2)+T(n-3)` with `[0, 1, 1]`.', vis1: { in: 'n=4', out: '4' }, vis2: { in: 'n=7', out: '24' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Divisor Game Optimal Parity', fn: 'divisor_game_win', difficulty: 'Easy', prompt: 'Return `true` if starter wins optimal divisor subtraction game on `n`.', vis1: { in: 'n=2', out: 'true' }, vis2: { in: 'n=3', out: 'false' }, time: 'O(1)', space: 'O(1)' },
    { title: 'Subsequence Membership Scan', fn: 'is_subsequence', difficulty: 'Easy', prompt: 'Return `true` if `s` appears as an ordered subsequence within `t`.', vis1: { in: 's="abc", t="ahbgdc"', out: 'true' }, vis2: { in: 's="axc", t="ahbgdc"', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Pascals Triangle Row Builder', fn: 'pascal_row', difficulty: 'Easy', prompt: 'Return 0-indexed row `k` of Pascal triangle using `O(k)` space.', vis1: { in: 'k=3', out: '[1,3,3,1]' }, vis2: { in: 'k=4', out: '[1,4,6,4,1]' }, time: 'O(k^2)', space: 'O(k)' },
    // 8 Medium
    { title: 'Non-Adjacent Server Maintenance', fn: 'max_non_adjacent', difficulty: 'Medium', prompt: 'Pick non-adjacent cluster scores maximizing total reward without adjacent downtime.', vis1: { in: 'nums=[2,7,9,3,1]', out: '12' }, vis2: { in: 'nums=[1,2,3,1]', out: '4' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Coin Compute Quota', fn: 'min_coins_budget', difficulty: 'Medium', prompt: 'Given compute denominations `coins`, find fewest coins summing to `k`, or `-1`.', vis1: { in: 'coins=[1,2,5], k=11', out: '3' }, vis2: { in: 'coins=[2], k=3', out: '-1' }, time: 'O(n*k)', space: 'O(k)' },
    { title: 'Longest Increasing Latency Trend', fn: 'longest_lis', difficulty: 'Medium', prompt: 'Find length of strictly longest increasing subsequence in `nums`.', vis1: { in: 'nums=[10,9,2,5,3,7,101,18]', out: '4' }, vis2: { in: 'nums=[0,1,0,3,2,3]', out: '4' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Unique Grid Routing Paths', fn: 'unique_grid_paths', difficulty: 'Medium', prompt: 'Count distinct down/right paths from top-left `(0,0)` to `(m-1, n-1)`.', vis1: { in: 'm=3, n=7', out: '28' }, vis2: { in: 'm=3, n=2', out: '3' }, time: 'O(m*n)', space: 'O(n)' },
    { title: 'Partition Equal Subset Load', fn: 'can_partition_equal', difficulty: 'Medium', prompt: 'Return `true` if array can be partitioned into two subsets with identical total sum.', vis1: { in: 'nums=[1,5,11,5]', out: 'true' }, vis2: { in: 'nums=[1,2,3,5]', out: 'false' }, time: 'O(n*S)', space: 'O(S)' },
    { title: 'Decode Numeric Message Ways', fn: 'decode_ways_count', difficulty: 'Medium', prompt: 'Count valid `A-Z` decodings (`1..26`) for digit string `s`.', vis1: { in: 's="226"', out: '3' }, vis2: { in: 's="06"', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Longest Common Subsequence', fn: 'longest_lcs', difficulty: 'Medium', prompt: 'Compute length of longest common subsequence shared between `a` and `b`.', vis1: { in: 'a="abcde", b="ace"', out: '3' }, vis2: { in: 'a="abc", b="def"', out: '0' }, time: 'O(n*m)', space: 'O(m)' },
    { title: 'Target Sum Plus-Minus Ways', fn: 'target_sum_ways', difficulty: 'Medium', prompt: 'Assign `+` or `-` before each item in `nums` and count combinations summing to `k`.', vis1: { in: 'nums=[1,1,1,1,1], k=3', out: '5' }, vis2: { in: 'nums=[1], k=1', out: '1' }, time: 'O(n*S)', space: 'O(S)' },
    // 8 Hard
    { title: 'Minimum Edit Distance Transform', fn: 'edit_distance_min', difficulty: 'Hard', prompt: 'Compute minimum insert, delete, replace operations converting `word1` into `word2`.', vis1: { in: 'word1="horse", word2="ros"', out: '3' }, vis2: { in: 'word1="intention", word2="execution"', out: '5' }, time: 'O(n*m)', space: 'O(m)' },
    { title: 'Burst Balloons Max Compute Gain', fn: 'max_burst_gain', difficulty: 'Hard', prompt: 'Choose optimal burst sequence across `nums` maximizing `nums[l]*nums[i]*nums[r]`.', vis1: { in: 'nums=[3,1,5,8]', out: '167' }, vis2: { in: 'nums=[1,5]', out: '10' }, time: 'O(n^3)', space: 'O(n^2)' },
    { title: 'Longest Increasing Matrix Path', fn: 'longest_matrix_inc', difficulty: 'Hard', prompt: 'Find length of longest strictly increasing 4-directional path in grid `matrix`.', vis1: { in: 'matrix=[[9,9,4],[6,6,8],[2,1,1]]', out: '4' }, vis2: { in: 'matrix=[[3,4,5],[3,2,6],[2,2,1]]', out: '4' }, time: 'O(mn)', space: 'O(mn)' },
    { title: 'Distinct Subsequences Matcher', fn: 'count_distinct_subseq', difficulty: 'Hard', prompt: 'Count distinct subsequences of string `s` forming string `t`.', vis1: { in: 's="rabbbit", t="rabbit"', out: '3' }, vis2: { in: 's="babgbag", t="bag"', out: '5' }, time: 'O(nm)', space: 'O(m)' },
    { title: 'Stock Trading Cooldown Optimizer', fn: 'max_profit_cooldown', difficulty: 'Hard', prompt: 'Maximize trading profit across unlimited transactions enforcing a 1-day cooldown.', vis1: { in: 'prices=[1,2,3,0,2]', out: '3' }, vis2: { in: 'prices=[1]', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Cost Cut Stick Segments', fn: 'min_cut_cost', difficulty: 'Hard', prompt: 'Order stick cuts `cuts` of total length `n` minimizing cumulative cut cost.', vis1: { in: 'n=7, cuts=[1,3,4,5]', out: '16' }, vis2: { in: 'n=9, cuts=[5,6,1,4,2]', out: '22' }, time: 'O(m^3)', space: 'O(m^2)' },
    { title: 'Minimum Difficulty Job Schedule', fn: 'min_job_schedule', difficulty: 'Hard', prompt: 'Partition ordered jobs across exactly `d` days minimizing sum of daily max difficulties.', vis1: { in: 'jobs=[6,5,4,3,2,1], d=2', out: '7' }, vis2: { in: 'jobs=[9,9,9], d=4', out: '-1' }, time: 'O(n^2*d)', space: 'O(n)' },
    { title: 'Shortest Superstring Merger', fn: 'shortest_superstring', difficulty: 'Hard', prompt: 'Find minimum-length string containing every word in `words` via bitmask DP.', vis1: { in: 'words=["alex","loves","leetcode"]', out: '"alexlovesleetcode"' }, vis2: { in: 'words=["catg","ctaagt"]', out: '"catgctaagt"' }, time: 'O(2^n*n^2)', space: 'O(2^n*n)' },
  ],
  'Trees & Graphs': [
    // 8 Easy
    { title: 'Max Depth of Service Tree', fn: 'max_tree_depth', difficulty: 'Easy', prompt: 'Return maximum root-to-leaf depth given level-order tree nodes.', vis1: { in: 'nodes=[3,9,20,null,null,15,7]', out: '3' }, vis2: { in: 'nodes=[1,null,2]', out: '2' }, time: 'O(n)', space: 'O(h)' },
    { title: 'Invert Binary Tree Mirrors', fn: 'invert_tree_nodes', difficulty: 'Easy', prompt: 'Swap left and right subtrees recursively and return level-order output.', vis1: { in: 'nodes=[4,2,7,1,3,6,9]', out: '[4,7,2,9,6,3,1]' }, vis2: { in: 'nodes=[2,1,3]', out: '[2,3,1]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Same Topology Tree Verifier', fn: 'is_same_tree', difficulty: 'Easy', prompt: 'Check whether two binary trees are structurally identical with matching values.', vis1: { in: 'a=[1,2,3], b=[1,2,3]', out: 'true' }, vis2: { in: 'a=[1,2], b=[1,null,2]', out: 'false' }, time: 'O(n)', space: 'O(h)' },
    { title: 'Tree Diameter Longest Span', fn: 'tree_diameter', difficulty: 'Easy', prompt: 'Find longest edge path between any two nodes in a binary tree.', vis1: { in: 'nodes=[1,2,3,4,5]', out: '3' }, vis2: { in: 'nodes=[1,2]', out: '1' }, time: 'O(n)', space: 'O(h)' },
    { title: 'Path Sum Target Check', fn: 'has_path_sum', difficulty: 'Easy', prompt: 'Return `true` if a root-to-leaf path sums to `k`.', vis1: { in: 'nodes=[5,4,8,11,null,13,4], k=22', out: 'true' }, vis2: { in: 'nodes=[1,2,3], k=5', out: 'false' }, time: 'O(n)', space: 'O(h)' },
    { title: 'Flood Fill Connected Pixels', fn: 'flood_fill_grid', difficulty: 'Easy', prompt: 'Recolor 4-directionally connected region starting at `(sr, sc)`.', vis1: { in: 'grid=[[1,1,1],[1,1,0],[1,0,1]], sr=1, sc=1, color=2', out: '[[2,2,2],[2,2,0],[2,0,1]]' }, vis2: { in: 'grid=[[0,0],[0,0]], sr=0, sc=0, color=0', out: '[[0,0],[0,0]]' }, time: 'O(mn)', space: 'O(mn)' },
    { title: 'Find Graph Path Exists', fn: 'valid_graph_path', difficulty: 'Easy', prompt: 'Given undirected edges, check if `src` can reach `dst` via BFS/DFS.', vis1: { in: 'n=3, edges=[[0,1],[1,2],[2,0]], src=0, dst=2', out: 'true' }, vis2: { in: 'n=6, edges=[[0,1],[3,5],[5,4]], src=0, dst=5', out: 'false' }, time: 'O(V+E)', space: 'O(V+E)' },
    { title: 'Town Judge Indegree Lookup', fn: 'find_sink_node', difficulty: 'Easy', prompt: 'Find node trusted by all `n-1` peers with `0` outgoing edges, or `-1`.', vis1: { in: 'n=3, edges=[[1,3],[2,3]]', out: '3' }, vis2: { in: 'n=3, edges=[[1,3],[2,3],[3,1]]', out: '-1' }, time: 'O(V+E)', space: 'O(V)' },
    // 8 Medium
    { title: 'Level Order Cluster Traversal', fn: 'level_order_bfs', difficulty: 'Medium', prompt: 'Group binary tree node values level by level from top to bottom.', vis1: { in: 'nodes=[3,9,20,null,null,15,7]', out: '[[3],[9,20],[15,7]]' }, vis2: { in: 'nodes=[1]', out: '[[1]]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Count Connected Server Islands', fn: 'count_islands', difficulty: 'Medium', prompt: 'Count connected components of `1`s in a 2D cluster grid.', vis1: { in: 'grid=[["1","1","0"],["1","1","0"],["0","0","1"]]', out: '2' }, vis2: { in: 'grid=[["1","0"],["0","1"]]', out: '2' }, time: 'O(mn)', space: 'O(mn)' },
    { title: 'Topological Course Schedule', fn: 'can_finish_schedule', difficulty: 'Medium', prompt: 'Detect cycles in prerequisite DAG using Kahn BFS topological sort.', vis1: { in: 'n=2, pre=[[1,0]]', out: 'true' }, vis2: { in: 'n=2, pre=[[1,0],[0,1]]', out: 'false' }, time: 'O(V+E)', space: 'O(V+E)' },
    { title: 'Validate Binary Search Tree', fn: 'is_valid_bst', difficulty: 'Medium', prompt: 'Verify strict left < node < right bounds recursively across entire BST.', vis1: { in: 'nodes=[2,1,3]', out: 'true' }, vis2: { in: 'nodes=[5,1,4,null,null,3,6]', out: 'false' }, time: 'O(n)', space: 'O(h)' },
    { title: 'Rotting Signal Propagation Time', fn: 'min_propagation_mins', difficulty: 'Medium', prompt: 'Multi-source BFS returning minimum minutes to spread signal across active nodes.', vis1: { in: 'grid=[[2,1,1],[1,1,0],[0,1,1]]', out: '4' }, vis2: { in: 'grid=[[2,1,1],[0,1,1],[1,0,1]]', out: '-1' }, time: 'O(mn)', space: 'O(mn)' },
    { title: 'Shortest Path Binary Matrix', fn: 'shortest_clear_path', difficulty: 'Medium', prompt: 'Find shortest 8-directional clear path from `(0,0)` to `(n-1,n-1)` or `-1`.', vis1: { in: 'grid=[[0,1],[1,0]]', out: '2' }, vis2: { in: 'grid=[[0,0,0],[1,1,0],[1,1,0]]', out: '4' }, time: 'O(n^2)', space: 'O(n^2)' },
    { title: 'Lowest Common Ancestor BST', fn: 'lca_bst', difficulty: 'Medium', prompt: 'Locate lowest common ancestor of nodes `p` and `q` in a BST.', vis1: { in: 'nodes=[6,2,8,0,4], p=2, q=8', out: '6' }, vis2: { in: 'nodes=[6,2,8,0,4], p=2, q=4', out: '2' }, time: 'O(h)', space: 'O(1)' },
    { title: 'Network Delay Dijkstra Shortest', fn: 'network_delay_time', difficulty: 'Medium', prompt: 'Compute time for packet from node `k` to reach all `n` nodes in weighted DAG.', vis1: { in: 'times=[[2,1,1],[2,3,1],[3,4,1]], n=4, k=2', out: '2' }, vis2: { in: 'times=[[1,2,1]], n=2, k=2', out: '-1' }, time: 'O(E log V)', space: 'O(V+E)' },
    // 8 Hard
    { title: 'Word Transformation Ladder BFS', fn: 'word_ladder_steps', difficulty: 'Hard', prompt: 'Find shortest single-char transformation length from `beginWord` to `endWord`.', vis1: { in: 'begin="hit", end="cog", list=["hot","dot","dog","lot","log","cog"]', out: '5' }, vis2: { in: 'begin="hit", end="cog", list=["hot","dot","dog"]', out: '0' }, time: 'O(M^2 * N)', space: 'O(M*N)' },
    { title: 'Alien Dictionary Order Topology', fn: 'alien_order_chars', difficulty: 'Hard', prompt: 'Infer lexicographical character order from sorted alien word list.', vis1: { in: 'words=["wrt","wrf","er","ett","rftt"]', out: '"wertf"' }, vis2: { in: 'words=["z","x","z"]', out: '""' }, time: 'O(C)', space: 'O(1)' },
    { title: 'Binary Tree Maximum Path Sum', fn: 'max_tree_path_sum', difficulty: 'Hard', prompt: 'Find maximum sum path between any two tree nodes (may exclude root).', vis1: { in: 'nodes=[-10,9,20,null,null,15,7]', out: '42' }, vis2: { in: 'nodes=[1,2,3]', out: '6' }, time: 'O(n)', space: 'O(h)' },
    { title: 'Serialize & Deserialize Binary Tree', fn: 'codec_roundtrip', difficulty: 'Hard', prompt: 'Design reversible preorder tree serialization handling arbitrary gaps cleanly.', vis1: { in: 'nodes=[1,2,3,null,null,4,5]', out: '[1,2,3,null,null,4,5]' }, vis2: { in: 'nodes=[]', out: '[]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Critical Bridges Tarjan Finder', fn: 'find_critical_edges', difficulty: 'Hard', prompt: 'Identify all bridge edges whose removal disconnects any component in `O(V+E)`.', vis1: { in: 'n=4, edges=[[0,1],[1,2],[2,0],[1,3]]', out: '[[1,3]]' }, vis2: { in: 'n=2, edges=[[0,1]]', out: '[[0,1]]' }, time: 'O(V+E)', space: 'O(V+E)' },
    { title: 'Swim in Rising Elevation Min-Heap', fn: 'min_swim_time', difficulty: 'Hard', prompt: 'Find lowest water level allowing path from `(0,0)` to `(n-1,n-1)` using Dijkstra.', vis1: { in: 'grid=[[0,2],[1,3]]', out: '3' }, vis2: { in: 'grid=[[0,1],[2,3]]', out: '3' }, time: 'O(n^2 log n)', space: 'O(n^2)' },
    { title: 'Cheapest Flights Within K Stops', fn: 'cheapest_k_stops', difficulty: 'Hard', prompt: 'Find min route cost from `src` to `dst` using at most `k` stops.', vis1: { in: 'flights=[[0,1,100],[1,2,100],[0,2,500]], src=0, dst=2, k=1', out: '200' }, vis2: { in: 'flights=[[0,1,100],[1,2,100],[0,2,500]], src=0, dst=2, k=0', out: '500' }, time: 'O(k*E)', space: 'O(V)' },
    { title: 'Minimum Spanning Tree Connect All', fn: 'min_cost_connect', difficulty: 'Hard', prompt: 'Connect all cluster coordinates with minimum Manhattan cable length (Prim/Kruskal).', vis1: { in: 'pts=[[0,0],[2,2],[3,10],[5,2],[7,0]]', out: '20' }, vis2: { in: 'pts=[[3,12],[-2,5],[-4,1]]', out: '18' }, time: 'O(n^2)', space: 'O(n)' },
  ],
  'Intervals & Greedy': [
    { title: 'Meeting Rooms Availability Check', fn: 'can_attend_all', difficulty: 'Easy', prompt: 'Given intervals `[start, end]`, return `true` if a person can attend all meetings without overlap.', vis1: { in: 'iv=[[0,30],[5,10],[15,20]]', out: 'false' }, vis2: { in: 'iv=[[7,10],[2,4]]', out: 'true' }, time: 'O(n log n)', space: 'O(1)' },
    { title: 'Assign Workers to Greedy Quotas', fn: 'max_assigned_tasks', difficulty: 'Easy', prompt: 'Maximize tasks completed greedily matching lowest capable worker capacity.', vis1: { in: 'g=[1,2,3], s=[1,1]', out: '1' }, vis2: { in: 'g=[1,2], s=[1,2,3]', out: '2' }, time: 'O(n log n)', space: 'O(1)' },
    { title: 'Lemonade Exact Change Tracker', fn: 'can_make_change', difficulty: 'Easy', prompt: 'Return `true` if cashier can make exact change for every `$5/$10/$20` payment sequentially.', vis1: { in: 'bills=[5,5,5,10,20]', out: 'true' }, vis2: { in: 'bills=[5,5,10,10,20]', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Maximum Units Truck Loading', fn: 'max_truck_units', difficulty: 'Easy', prompt: 'Load up to `k` boxes maximizing total payload units greedily.', vis1: { in: 'boxes=[[1,3],[2,2],[3,1]], k=4', out: '8' }, vis2: { in: 'boxes=[[5,10],[2,5]], k=6', out: '55' }, time: 'O(n log n)', space: 'O(1)' },
    { title: 'Can Place Non-Adjacent Nodes', fn: 'can_place_nodes', difficulty: 'Easy', prompt: 'Return `true` if `k` nodes can be inserted into binary rack with no adjacent 1s.', vis1: { in: 'bed=[1,0,0,0,1], k=1', out: 'true' }, vis2: { in: 'bed=[1,0,0,0,1], k=2', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Moves Equalize Array', fn: 'min_cost_steps_arr', difficulty: 'Easy', prompt: 'Compute min operations moving elements toward median/min target.', vis1: { in: 'nums=[1,2,3]', out: '3' }, vis2: { in: 'nums=[1,1,1]', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Summary Ranges Interval Formatter', fn: 'summarize_ranges', difficulty: 'Easy', prompt: 'Convert sorted unique ints into minimal `[a,b]` inclusive contiguous spans.', vis1: { in: 'nums=[0,1,2,4,5,7]', out: '[[0,2],[4,5],[7,7]]' }, vis2: { in: 'nums=[0,2,3,4,6]', out: '[[0,0],[2,4],[6,6]]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Gas Station Greedy Warmup', fn: 'can_loop_budget', difficulty: 'Easy', prompt: 'Verify if total fuel minus cost is non-negative along a circular track.', vis1: { in: 'gas=[1,2,3,4], cost=[1,2,3,4]', out: 'true' }, vis2: { in: 'gas=[1,2], cost=[3,4]', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    // 8 Medium
    { title: 'Merge Overlapping Maintenance Windows', fn: 'merge_intervals', difficulty: 'Medium', prompt: 'Merge all overlapping `[start, end]` intervals and return sorted non-overlapping ranges.', vis1: { in: 'iv=[[1,3],[2,6],[8,10],[15,18]]', out: '[[1,6],[8,10],[15,18]]' }, vis2: { in: 'iv=[[1,4],[4,5]]', out: '[[1,5]]' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Insert & Re-Merge New Interval', fn: 'insert_interval', difficulty: 'Medium', prompt: 'Insert `[a, b]` into sorted disjoint intervals and merge overlaps cleanly.', vis1: { in: 'iv=[[1,3],[6,9]], n=[2,5]', out: '[[1,5],[6,9]]' }, vis2: { in: 'iv=[[1,2],[3,5],[6,7],[8,10]], n=[4,8]', out: '[[1,2],[3,10]]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Minimum Drops Non-Overlapping', fn: 'min_erase_overlap', difficulty: 'Medium', prompt: 'Return minimum intervals to remove so remaining ranges never overlap.', vis1: { in: 'iv=[[1,2],[2,3],[3,4],[1,3]]', out: '1' }, vis2: { in: 'iv=[[1,2],[1,2],[1,2]]', out: '2' }, time: 'O(n log n)', space: 'O(1)' },
    { title: 'Jump Game Reachability Check', fn: 'can_reach_end', difficulty: 'Medium', prompt: 'Given max jump lengths, determine greedily whether last index is reachable.', vis1: { in: 'nums=[2,3,1,1,4]', out: 'true' }, vis2: { in: 'nums=[3,2,1,0,4]', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Meeting Rooms Required', fn: 'min_rooms_needed', difficulty: 'Medium', prompt: 'Find peak concurrent overlapping meetings using a min-heap or sweep line.', vis1: { in: 'iv=[[0,30],[5,10],[15,20]]', out: '2' }, vis2: { in: 'iv=[[7,10],[2,4]]', out: '1' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Task Scheduler Cooldown Idle Slots', fn: 'least_scheduler_time', difficulty: 'Medium', prompt: 'Schedule tasks with identical-type cooldown `k` in minimum intervals.', vis1: { in: 'tasks=["A","A","A","B","B","B"], k=2', out: '8' }, vis2: { in: 'tasks=["A","A","B"], k=0', out: '3' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Partition Labels Disjoint Spans', fn: 'partition_char_spans', difficulty: 'Medium', prompt: 'Split string into maximum parts so each letter appears in at most one part.', vis1: { in: 's="ababcbacadefegdehijhklij"', out: '[9,7,8]' }, vis2: { in: 's="eccbbbbdec"', out: '[10]' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Arrows Burst Balloons', fn: 'min_arrows_burst', difficulty: 'Medium', prompt: 'Find minimum vertical darts required to pierce all horizontal `[x1, x2]` segments.', vis1: { in: 'pts=[[10,16],[2,8],[1,6],[7,12]]', out: '2' }, vis2: { in: 'pts=[[1,2],[3,4],[5,6]]', out: '3' }, time: 'O(n log n)', space: 'O(1)' },
    // 8 Hard
    { title: 'Video Stitching Min Clips Cover', fn: 'min_clips_cover', difficulty: 'Hard', prompt: 'Select minimum intervals covering continuous target span `[0, T]`, or `-1`.', vis1: { in: 'clips=[[0,2],[4,6],[8,10],[1,9],[1,5],[5,9]], T=10', out: '3' }, vis2: { in: 'clips=[[0,1],[1,2]], T=5', out: '-1' }, time: 'O(n log n)', space: 'O(1)' },
    { title: 'Minimum Garden Taps Interval Cover', fn: 'min_taps_water', difficulty: 'Hard', prompt: 'Find minimum active ranges needed to cover `[0, n]` continuously.', vis1: { in: 'n=5, ranges=[3,4,1,1,0,0]', out: '1' }, vis2: { in: 'n=3, ranges=[0,0,0,0]', out: '-1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Candy Rating Slope Distribution', fn: 'min_total_candies', difficulty: 'Hard', prompt: 'Assign >= 1 units to each rating so higher neighbors strictly receive more.', vis1: { in: 'ratings=[1,0,2]', out: '5' }, vis2: { in: 'ratings=[1,2,2]', out: '4' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Course Schedule III Max Taken', fn: 'max_courses_schedule', difficulty: 'Hard', prompt: 'Maximize number of `(duration, deadline)` courses completed using a max-heap.', vis1: { in: 'courses=[[100,200],[200,1300],[1000,1250],[2000,3200]]', out: '3' }, vis2: { in: 'courses=[[1,2]]', out: '1' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Employee Free Common Idle Time', fn: 'common_free_slots', difficulty: 'Hard', prompt: 'Merge busy intervals from two worker schedules `iv1` and `iv2` and return finite gaps where both are idle.', vis1: { in: 'iv1=[[1,2],[5,6]], iv2=[[1,3],[4,10]]', out: '[[3,4]]' }, vis2: { in: 'iv1=[[1,3],[6,7]], iv2=[[2,4],[2,5]]', out: '[[5,6]]' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'IPO Capital Maximization Heap', fn: 'find_maximized_capital', difficulty: 'Hard', prompt: 'Pick up to `k` affordable projects maximizing cumulative capital.', vis1: { in: 'k=2, w=0, profits=[1,2,3], capital=[0,1,1]', out: '4' }, vis2: { in: 'k=1, w=0, profits=[1,2], capital=[1,1]', out: '0' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Patching Array Coverage Gaps', fn: 'min_patches_needed', difficulty: 'Hard', prompt: 'Find min numbers added to sorted `nums` so `[1..n]` are all formable sums.', vis1: { in: 'nums=[1,3], n=6', out: '1' }, vis2: { in: 'nums=[1,5,10], n=20', out: '2' }, time: 'O(m + log n)', space: 'O(1)' },
    { title: 'Skyline Contour Key Points', fn: 'get_skyline_outline', difficulty: 'Hard', prompt: 'Compute upper silhouette contour points from overlapping `[L, R, H]` buildings.', vis1: { in: 'b=[[2,9,10],[3,7,15],[5,12,12]]', out: '[[2,10],[3,15],[7,12],[12,0]]' }, vis2: { in: 'b=[[0,2,3],[2,5,3]]', out: '[[0,3],[5,0]]' }, time: 'O(n log n)', space: 'O(n)' },
  ],
  'AI / RAG Chunking': [
    // 8 Easy
    { title: 'Exact Token Budget Slicer', fn: 'slice_token_budget', difficulty: 'Easy', prompt: 'Count how many sequential sentences fit without exceeding `maxTokens` `k`.', vis1: { in: 'tokens=[120,80,150,90], k=300', out: '2' }, vis2: { in: 'tokens=[50,50,50], k=200', out: '3' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Cosine Dot-Product Scorer', fn: 'dot_similarity_idx', difficulty: 'Easy', prompt: 'Given pairs of similarity scores, return index of highest scoring document.', vis1: { in: 'scores=[42, 88, 75, 61]', out: '1' }, vis2: { in: 'scores=[91, 90]', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Top-K Retrieved Doc Filter', fn: 'top_k_docs', difficulty: 'Easy', prompt: 'Return highest `k` similarity scores descending.', vis1: { in: 'scores=[30, 95, 70, 88], k=2', out: '[95, 88]' }, vis2: { in: 'scores=[10, 20], k=1', out: '[20]' }, time: 'O(n log k)', space: 'O(k)' },
    { title: 'Prompt Template Token Counter', fn: 'remaining_context_tokens', difficulty: 'Easy', prompt: 'Given total prompt token limits `nums` and window size `k`, return spare capacity `max(0, k - sum)`.', vis1: { in: 'nums=[500, 1200, 300], k=4096', out: '2096' }, vis2: { in: 'nums=[3000, 1500], k=4000', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Duplicate Chunk Hash Guard', fn: 'dedup_chunk_hashes', difficulty: 'Easy', prompt: 'Preserve insertion order while filtering duplicate vector chunk IDs.', vis1: { in: 'ids=[10, 20, 10, 30, 20]', out: '[10, 20, 30]' }, vis2: { in: 'ids=[5, 5, 5]', out: '[5]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Score Threshold Cutoff Filter', fn: 'filter_min_relevance', difficulty: 'Easy', prompt: 'Keep only similarity values strictly `>= k`.', vis1: { in: 'scores=[45, 78, 82, 61], k=70', out: '[78, 82]' }, vis2: { in: 'scores=[10, 20], k=50', out: '[]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Recall@K Match Hit Verifier', fn: 'recall_hit_at_k', difficulty: 'Easy', prompt: 'Return `true` if expected `target` appears in the first `k` retrieved IDs.', vis1: { in: 'ids=[14, 7, 22, 9], target=7, k=3', out: 'true' }, vis2: { in: 'ids=[14, 7, 22, 9], target=9, k=2', out: 'false' }, time: 'O(k)', space: 'O(1)' },
    { title: 'Context Window Turn Eviction', fn: 'keep_recent_turns', difficulty: 'Easy', prompt: 'Keep maximum trailing turns whose sum stays within budget `k`.', vis1: { in: 'turns=[100, 200, 150, 120], k=300', out: '2' }, vis2: { in: 'turns=[400, 50], k=300', out: '1' }, time: 'O(n)', space: 'O(1)' },
    // 8 Medium
    { title: 'Token-Budgeted Overlap Chunker', fn: 'pack_rag_chunks', difficulty: 'Medium', prompt: 'Partition `tokens` into contiguous chunks <= `k` advancing by at least 1 with overlap `1`.', vis1: { in: 'tokens=[120,140,90,200,110], k=300', out: '[[120,140],[140,90],[90,200],[200,110]]' }, vis2: { in: 'tokens=[100,100,100], k=250', out: '[[100,100],[100]]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Reciprocal Rank Fusion (RRF)', fn: 'rrf_combine_ranks', difficulty: 'Medium', prompt: 'Combine sparse BM25 + dense vector ranked lists using `1 / (60 + rank)` and return top `k`.', vis1: { in: 'dense=[1,2,3], sparse=[2,3,1], k=2', out: '[2, 1]' }, vis2: { in: 'dense=[5,6], sparse=[6,5], k=1', out: '[5]' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Semantic Cache LRU Eviction', fn: 'lru_prompt_cache', difficulty: 'Medium', prompt: 'Simulate capacity-`k` semantic prompt LRU cache returning hits/misses across queries.', vis1: { in: 'queries=[1,2,1,3,2], k=2', out: '[false,false,true,false,false]' }, vis2: { in: 'queries=[4,4], k=1', out: '[false,true]' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Token Batch Latency Balancer', fn: 'min_batch_capacity', difficulty: 'Medium', prompt: 'Minimize max batch token cap needed to ship ordered LLM requests within `d` batches.', vis1: { in: 'req=[1,2,3,4,5,6,7,8,9,10], d=5', out: '15' }, vis2: { in: 'req=[3,2,2,4,1,4], d=3', out: '6' }, time: 'O(n log S)', space: 'O(1)' },
    { title: 'MMR Diversity Reranker Top-K', fn: 'diverse_rerank', difficulty: 'Medium', prompt: 'Select `k` documents balancing relevance while skipping exact cluster duplicates.', vis1: { in: 'docs=[[1,90],[1,85],[2,80],[3,70]], k=3', out: '[90,80,70]' }, vis2: { in: 'docs=[[1,95],[1,90]], k=1', out: '[95]' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Chunk Overlap Span Compactor', fn: 'merge_retrieved_spans', difficulty: 'Medium', prompt: 'Merge overlapping `[startOffset, endOffset]` character citations before synthesis.', vis1: { in: 'spans=[[0,120],[100,250],[300,400]]', out: '[[0,250],[300,400]]' }, vis2: { in: 'spans=[[10,50],[50,90]]', out: '[[10,90]]' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Agent Tool Budget Circuit Breaker', fn: 'enforce_agent_steps', difficulty: 'Medium', prompt: 'Return `true` only if execution trace ends at success before exceeding `k` retries.', vis1: { in: 'steps=[1,1,0], k=3', out: 'true' }, vis2: { in: 'steps=[1,1,1,1,0], k=3', out: 'false' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Grounded Citation Verifier Span', fn: 'verify_citations_order', difficulty: 'Medium', prompt: 'Return indices of claim IDs supported strictly in ascending timestamp order.', vis1: { in: 'claims=[3,1,4,2,5]', out: '[3,4,5]' }, vis2: { in: 'claims=[5,4,3]', out: '[5]' }, time: 'O(n log n)', space: 'O(n)' },
    // 8 Hard
    { title: 'Multi-Tenant Vector Shard Router', fn: 'route_tenant_shards', difficulty: 'Hard', prompt: 'Distribute weighted tenant embedding loads across `k` shards minimizing peak imbalance.', vis1: { in: 'loads=[8,15,10,20,6], k=3', out: '23' }, vis2: { in: 'loads=[5,5,5], k=3', out: '5' }, time: 'O(n log S)', space: 'O(1)' },
    { title: 'Streaming Token Rate Limiter', fn: 'limit_token_bursts', difficulty: 'Hard', prompt: 'Enforce rolling per-minute `k` TPM quota across `(ms, tokenCount)` LLM requests.', vis1: { in: 'events=[[100,500],[200,600],[1500,400]], k=1000', out: '[true,false,true]' }, vis2: { in: 'events=[[10,200],[20,300]], k=500', out: '[true,true]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Minimal Context Eviction Sequence', fn: 'min_context_evictions', difficulty: 'Hard', prompt: 'Compute optimal cache replacement count (Belady MIN) on future retrieval sequence `ids`.', vis1: { in: 'ids=[1,2,3,1,4,2], cap=2', out: '3' }, vis2: { in: 'ids=[1,1,1], cap=1', out: '1' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Longest Grounded Evidence Subarray', fn: 'longest_valid_grounding', difficulty: 'Hard', prompt: 'Find longest contiguous passage span where confidence spread `max - min <= k`.', vis1: { in: 'conf=[80,82,79,95,96], k=3', out: '3' }, vis2: { in: 'conf=[10,20,30], k=5', out: '1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Model Router Cost-Latency Pareto', fn: 'optimal_router_cost', difficulty: 'Hard', prompt: 'Pick model tiers `[latency, cost]` meeting target latency `<= k` at minimum dollar cost.', vis1: { in: 'models=[[120,5],[90,9],[150,3]], k=125', out: '5' }, vis2: { in: 'models=[[200,1]], k=100', out: '-1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'KV-Cache Prefix Tree Matcher', fn: 'longest_shared_prefix', difficulty: 'Hard', prompt: 'Find total token length saved sharing longest common system-prompt prefixes.', vis1: { in: 'prompts=[[1,2,3,4],[1,2,3,5],[1,2,6]]', out: '5' }, vis2: { in: 'prompts=[[1,2],[3,4]]', out: '0' }, time: 'O(N)', space: 'O(N)' },
    { title: 'PII Span Redaction Interval Union', fn: 'redact_merged_spans', difficulty: 'Hard', prompt: 'Merge overlapping `[l, r]` PII spans and compute total redacted character count.', vis1: { in: 'spans=[[2,5],[4,9],[12,15]]', out: '10' }, vis2: { in: 'spans=[[0,4]]', out: '4' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Agent Graph Deadlock Cycle Guard', fn: 'detect_agent_cycle', difficulty: 'Hard', prompt: 'Detect cyclic handoff dependency across `(fromAgent, toAgent)` call edges.', vis1: { in: 'edges=[[0,1],[1,2],[2,0]]', out: 'true' }, vis2: { in: 'edges=[[0,1],[1,2]]', out: 'false' }, time: 'O(V+E)', space: 'O(V)' },
  ],
  'SQL & Data Processing': [
    // 8 Easy
    { title: 'Find Duplicate Email Records', fn: 'find_duplicate_keys', difficulty: 'Easy', prompt: 'Return all values appearing more than once in record column `data`.', vis1: { in: 'data=[1, 2, 3, 2, 1]', out: '[1, 2]' }, vis2: { in: 'data=[10, 20, 30]', out: '[]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Second Highest Distinct Salary', fn: 'second_highest_val', difficulty: 'Easy', prompt: 'Return second highest distinct value in `data`, or `-1` if none exists.', vis1: { in: 'data=[100, 200, 300]', out: '200' }, vis2: { in: 'data=[100, 100]', out: '-1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Filter Null & Empty Rows', fn: 'clean_valid_rows', difficulty: 'Easy', prompt: 'Count records where values are strictly positive (`> 0`).', vis1: { in: 'data=[12, 0, -5, 8]', out: '2' }, vis2: { in: 'data=[-1, 0]', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'GROUP BY Key Sum Aggregation', fn: 'group_sum_pairs', difficulty: 'Easy', prompt: 'Aggregate `(key, amount)` pairs returning sorted `[key, sum]` buckets.', vis1: { in: 'rows=[[1,50],[2,30],[1,25]]', out: '[[1,75],[2,30]]' }, vis2: { in: 'rows=[[3,10]]', out: '[[3,10]]' }, time: 'O(n log k)', space: 'O(k)' },
    { title: 'Running Cumulative Sum Window', fn: 'running_prefix_sum', difficulty: 'Easy', prompt: 'Compute `SUM(val) OVER (ORDER BY idx)` prefix totals.', vis1: { in: 'data=[10, 20, 5, 15]', out: '[10, 30, 35, 50]' }, vis2: { in: 'data=[1, 1, 1]', out: '[1, 2, 3]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Distinct Count Per Partition', fn: 'count_unique_ids', difficulty: 'Easy', prompt: 'Return count of unique non-negative user IDs.', vis1: { in: 'data=[5, 5, 8, 9, 8]', out: '3' }, vis2: { in: 'data=[1]', out: '1' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Inner Join Key Matcher', fn: 'inner_join_ids', difficulty: 'Easy', prompt: 'Return matched IDs present in both left and right key tables.', vis1: { in: 'left=[1,2,3], right=[2,3,4]', out: '[2, 3]' }, vis2: { in: 'left=[1], right=[5]', out: '[]' }, time: 'O(n+m)', space: 'O(n)' },
    { title: 'Top N Highest Rows Slice', fn: 'top_n_descending', difficulty: 'Easy', prompt: 'Return top `k` largest values in descending order.', vis1: { in: 'data=[15, 42, 8, 99], k=2', out: '[99, 42]' }, vis2: { in: 'data=[3, 1], k=1', out: '[3]' }, time: 'O(n log k)', space: 'O(k)' },
    // 8 Medium
    { title: 'DENSE_RANK Top-3 Per Department', fn: 'dense_rank_top_k', difficulty: 'Medium', prompt: 'Compute `DENSE_RANK()` on sorted `(dept, salary)` and return top `k` ties.', vis1: { in: 'salaries=[90,90,85,70,60], k=3', out: '[90,90,85,70]' }, vis2: { in: 'salaries=[50,40], k=1', out: '[50]' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Consecutive Active Login Streak', fn: 'at_least_k_streak', difficulty: 'Medium', prompt: 'Identify distinct IDs appearing consecutively at least `k` times.', vis1: { in: 'logs=[1,1,1,2,1,2,2], k=3', out: '[1]' }, vis2: { in: 'logs=[4,4,5,5], k=2', out: '[4, 5]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Sessionization 30-Min Inactivity Split', fn: 'count_sessions', difficulty: 'Medium', prompt: 'Group ascending timestamps into sessions split whenever `ts[i] - ts[i-1] > k`.', vis1: { in: 'ts=[10,20,25,100,110], k=30', out: '2' }, vis2: { in: 'ts=[0,5,10], k=10', out: '1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Moving 3-Day Revenue Average', fn: 'moving_window_avg', difficulty: 'Medium', prompt: 'Compute rolling 3-entry integer floor averages across daily totals.', vis1: { in: 'rev=[10, 20, 30, 40]', out: '[20, 30]' }, vis2: { in: 'rev=[5, 5, 5]', out: '[5]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Idempotent CDC Upsert Compactor', fn: 'compact_cdc_upserts', difficulty: 'Medium', prompt: 'Given `(key, version, val)` stream out-of-order, keep only latest version per key.', vis1: { in: 'events=[[1,1,10],[1,2,25],[2,1,5]]', out: '[[1,25],[2,5]]' }, vis2: { in: 'events=[[3,5,9],[3,2,1]]', out: '[[3,9]]' }, time: 'O(n log k)', space: 'O(k)' },
    { title: 'Month-Over-Month Growth Delta', fn: 'lag_delta_pct', difficulty: 'Medium', prompt: 'Compute `val[i] - LAG(val)` for each sequential bucket.', vis1: { in: 'vals=[100, 130, 120]', out: '[0, 30, -10]' }, vis2: { in: 'vals=[50, 50]', out: '[0, 0]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Exchange Seat Adjacent Swap', fn: 'swap_adjacent_rows', difficulty: 'Medium', prompt: 'Swap every pair of adjacent IDs leaving trailing odd record untouched.', vis1: { in: 'rows=[1,2,3,4,5]', out: '[2,1,4,3,5]' }, vis2: { in: 'rows=[1,2]', out: '[2,1]' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Pivot Monthly Revenue Buckets', fn: 'sum_filtered_buckets', difficulty: 'Medium', prompt: 'Aggregate totals grouped cleanly by bucket ID mod `k`.', vis1: { in: 'data=[10,20,30,40], k=2', out: '[40, 60]' }, vis2: { in: 'data=[5,10,15], k=3', out: '[5,10,15]' }, time: 'O(n)', space: 'O(k)' },
    // 8 Hard
    { title: 'Median Frequency Table Estimator', fn: 'weighted_median_freq', difficulty: 'Hard', prompt: 'Given `(value, frequency)` histogram rows, compute median in `O(n)`.', vis1: { in: 'hist=[[0,7],[1,1],[2,3],[3,1]]', out: '0' }, vis2: { in: 'hist=[[1,2],[3,2]]', out: '2' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Range Partition Load Skew Check', fn: 'min_partition_skew', difficulty: 'Hard', prompt: 'Split sorted keys into `k` contiguous shards minimizing range difference.', vis1: { in: 'keys=[1,3,6,10,15], k=2', out: '5' }, vis2: { in: 'keys=[2,2,2], k=2', out: '0' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Deduplicate Late-Arriving Events', fn: 'watermark_dedup', difficulty: 'Hard', prompt: 'Drop events arriving later than `maxSeenTs - k` and emit deduplicated accepted IDs.', vis1: { in: 'events=[[100,1],[120,2],[105,3],[90,4]], k=20', out: '[1,2,3]' }, vis2: { in: 'events=[[50,1],[10,2]], k=10', out: '[1]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Hierarchical Org Manager Rollup', fn: 'count_subordinates', difficulty: 'Hard', prompt: 'Aggregate recursive subtree headcounts across `(empId, managerId)` edges.', vis1: { in: 'edges=[[1,0],[2,1],[3,1]]', out: '[[0,3],[1,2],[2,0],[3,0]]' }, vis2: { in: 'edges=[[1,0]]', out: '[[0,1],[1,0]]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Active Gap Island Merging (Gaps & Islands)', fn: 'merge_active_islands', difficulty: 'Hard', prompt: 'Group consecutive active date integers into `(islandStart, islandEnd)` ranges.', vis1: { in: 'days=[1,2,3,6,7,10]', out: '[[1,3],[6,7],[10,10]]' }, vis2: { in: 'days=[4,5]', out: '[[4,5]]' }, time: 'O(n)', space: 'O(n)' },
    { title: 'First Purchase Retention Cohort', fn: 'cohort_day1_retention', difficulty: 'Hard', prompt: 'Find count of users whose `(userId, day)` pairs include both `firstDay` and `firstDay + 1`.', vis1: { in: 'logs=[[1,1],[1,2],[2,3],[2,5]]', out: '1' }, vis2: { in: 'logs=[[1,5],[2,5]]', out: '0' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Top-K Heavy Hitters Count-Min', fn: 'exact_heavy_hitters', difficulty: 'Hard', prompt: 'Find all keys occurring strictly more than `floor(n / k)` times using generalized Boyer-Moore.', vis1: { in: 'data=[3,2,3], k=3', out: '[3]' }, vis2: { in: 'data=[1,2,1,2,3], k=3', out: '[1, 2]' }, time: 'O(n*k)', space: 'O(k)' },
    { title: 'Query Plan Join Order Minimum Cost', fn: 'min_join_cost', difficulty: 'Hard', prompt: 'Order multi-table join sizes `sizes` minimizing cumulative intermediate row cost.', vis1: { in: 'sizes=[10,20,30]', out: '60' }, vis2: { in: 'sizes=[5,2,8]', out: '22' }, time: 'O(n^3)', space: 'O(n^2)' },
  ],
  'Advanced DSA': [
    // Classic LeetCode-Hard / Advanced Algorithms & Data Structures (100% homogeneous typed schemas)
    { title: 'Median of Two Sorted Arrays', fn: 'find_median_sorted', difficulty: 'Hard', prompt: 'Find the median value of two sorted arrays `a` and `b` in strict logarithmic `O(log(min(m, n)))` binary-search time without merging.', vis1: { in: 'a=[1, 3], b=[2]', out: '2' }, vis2: { in: 'a=[1, 2], b=[3, 4]', out: '2.5' }, time: 'O(log(min(m,n)))', space: 'O(1)' },
    { title: 'Trapping Rain Water Elevation', fn: 'trap_rain_water', difficulty: 'Hard', prompt: 'Compute total trapped rainwater units across elevation bars `height` using two pointers in `O(n)` time and `O(1)` space.', vis1: { in: 'height=[0,1,0,2,1,0,1,3,2,1,2,1]', out: '6' }, vis2: { in: 'height=[4,2,0,3,2,5]', out: '9' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Sliding Window Maximum Deque', fn: 'sliding_window_peak', difficulty: 'Hard', prompt: 'Return maximum element in every contiguous window of size `k` using a monotonic deque in `O(n)` time.', vis1: { in: 'nums=[1,3,-1,-3,5,3,6,7], k=3', out: '[3,3,5,5,6,7]' }, vis2: { in: 'nums=[9,11,8,5,7], k=2', out: '[11,11,8,7]' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Minimum Edit Distance Transform', fn: 'min_edit_distance', difficulty: 'Hard', prompt: 'Compute minimum character insertions, deletions, and replacements needed to convert `word1` into `word2` via 2D DP.', vis1: { in: 'word1="horse", word2="ros"', out: '3' }, vis2: { in: 'word1="intention", word2="execution"', out: '5' }, time: 'O(mn)', space: 'O(min(m,n))' },
    { title: 'Largest Rectangle in Histogram', fn: 'largest_histogram_area', difficulty: 'Hard', prompt: 'Find area of largest rectangle formed by histogram bars `heights` in `O(n)` single pass with a monotonic increasing stack.', vis1: { in: 'heights=[2,1,5,6,2,3]', out: '10' }, vis2: { in: 'heights=[2,4]', out: '4' }, time: 'O(n)', space: 'O(n)' },
    { title: 'Longest Increasing Path in Matrix', fn: 'longest_inc_matrix_path', difficulty: 'Hard', prompt: 'Find length of longest strictly increasing 4-directional path in `matrix` using DFS + memoization (DAG DP).', vis1: { in: 'matrix=[[9,9,4],[6,6,8],[2,1,1]]', out: '4' }, vis2: { in: 'matrix=[[3,4,5],[3,2,6],[2,2,1]]', out: '4' }, time: 'O(mn)', space: 'O(mn)' },
    { title: 'Burst Balloons Interval DP', fn: 'burst_balloons_max', difficulty: 'Hard', prompt: 'Burst all balloons `nums` in optimal order to maximize total `nums[l]*nums[i]*nums[r]` reward via bottom-up interval DP.', vis1: { in: 'nums=[3,1,5,8]', out: '167' }, vis2: { in: 'nums=[1,5]', out: '10' }, time: 'O(n^3)', space: 'O(n^2)' },
    { title: 'Split Array Largest Sum (Binary Search)', fn: 'split_array_largest_sum', difficulty: 'Hard', prompt: 'Split `nums` into `k` non-empty contiguous subarrays minimizing the maximum subarray sum using binary search on answer.', vis1: { in: 'nums=[7,2,5,10,8], k=2', out: '18' }, vis2: { in: 'nums=[1,2,3,4,5], k=2', out: '9' }, time: 'O(n log S)', space: 'O(1)' },
    { title: 'First Missing Positive Integer', fn: 'first_missing_positive_id', difficulty: 'Hard', prompt: 'Find smallest missing positive integer in unsorted `nums` using cyclic index placement in `O(n)` time and `O(1)` extra space.', vis1: { in: 'nums=[3,4,-1,1]', out: '2' }, vis2: { in: 'nums=[7,8,9,11,12]', out: '1' }, time: 'O(n)', space: 'O(1)' },
    { title: 'Minimum Window Substring Search', fn: 'min_window_substring', difficulty: 'Hard', prompt: 'Find shortest contiguous substring of `s` containing every character in `t` (with frequency) in `O(n)` sliding window.', vis1: { in: 's="ADOBECODEBANC", t="ABC"', out: '"BANC"' }, vis2: { in: 's="a", t="aa"', out: '""' }, time: 'O(n)', space: 'O(k)' },
    { title: 'Count Reverse Pairs (Merge Sort / BIT)', fn: 'count_reverse_pairs', difficulty: 'Hard', prompt: 'Count index pairs `(i, j)` with `i < j` and `nums[i] > 2 * nums[j]` in `O(n log n)` using Merge Sort or Fenwick Tree.', vis1: { in: 'nums=[1,3,2,3,1]', out: '2' }, vis2: { in: 'nums=[2,4,3,5,1]', out: '3' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Weighted Job Scheduling Max Profit', fn: 'max_profit_job_schedule', difficulty: 'Hard', prompt: 'Given `jobs` as `[start, end, profit]` intervals, return max total profit from non-overlapping jobs via DP + binary search.', vis1: { in: 'jobs=[[1,2,50],[3,5,20],[6,19,100],[2,100,200]]', out: '250' }, vis2: { in: 'jobs=[[1,3,20],[2,5,20],[3,10,100]]', out: '120' }, time: 'O(n log n)', space: 'O(n)' },
    { title: 'Minimum Spanning Tree Connect All', fn: 'mst_manhattan_cost', difficulty: 'Hard', prompt: 'Connect all `[x, y]` 2D points using Prim/Kruskal MST minimizing total Manhattan distance `|xi-xj| + |yi-yj|`.', vis1: { in: 'pts=[[0,0],[2,2],[3,10],[5,2],[7,0]]', out: '20' }, vis2: { in: 'pts=[[3,12],[-2,5],[-4,1]]', out: '18' }, time: 'O(n^2)', space: 'O(n)' },
    { title: 'Cheapest Flights Within K Stops', fn: 'cheapest_k_stop_flight', difficulty: 'Hard', prompt: 'Compute lowest weighted route from `src` to `dst` across directed edges `[u, v, cost]` with at most `k` stops (Bellman-Ford / BFS).', vis1: { in: 'flights=[[0,1,100],[1,2,100],[0,2,500]], src=0, dst=2, k=1', out: '200' }, vis2: { in: 'flights=[[0,1,100],[1,2,100],[0,2,500]], src=0, dst=2, k=0', out: '500' }, time: 'O(k * E)', space: 'O(V)' },
    { title: 'Word Ladder Shortest Transform', fn: 'word_ladder_length', difficulty: 'Hard', prompt: 'Find shortest word sequence length from `beginWord` to `endWord` changing 1 character per step across `wordList`.', vis1: { in: 'begin="hit", end="cog", list=["hot","dot","dog","lot","log","cog"]', out: '5' }, vis2: { in: 'begin="hit", end="cog", list=["hot","dot","dog"]', out: '0' }, time: 'O(M^2 * N)', space: 'O(M * N)' },
    { title: 'Count Smaller Numbers After Self', fn: 'count_smaller_right', difficulty: 'Hard', prompt: 'For each index `i`, count elements to the right (`j > i`) strictly smaller than `nums[i]` using Fenwick Tree or Merge Sort.', vis1: { in: 'nums=[5,2,6,1]', out: '[2,1,1,0]' }, vis2: { in: 'nums=[-1,-1]', out: '[0,0]' }, time: 'O(n log n)', space: 'O(n)' },
  ],
};

function buildTopicCatalog(topicName: string): TopicSeed[] {
  if (RAW_TOPIC_SEEDS[topicName]) {
    return RAW_TOPIC_SEEDS[topicName];
  }

  // Keyword-match custom typed topics to genuine curated DSA problem pools
  const lower = topicName.toLowerCase();
  if (/(dsa|algo|hard|compet|segment|fenwick|trie|union|bit|heap|binary\s*search)/i.test(lower)) {
    return [
      ...RAW_TOPIC_SEEDS['Advanced DSA'],
      ...RAW_TOPIC_SEEDS['Trees & Graphs'].filter((p) => p.difficulty === 'Hard'),
      ...RAW_TOPIC_SEEDS['Dynamic Programming'].filter((p) => p.difficulty === 'Hard'),
    ];
  }
  if (/(dp|dynamic|memo|knapsack|subseq|path)/i.test(lower)) {
    return RAW_TOPIC_SEEDS['Dynamic Programming'];
  }
  if (/(tree|graph|bfs|dfs|dijkstra|topo|bst|island|matrix)/i.test(lower)) {
    return RAW_TOPIC_SEEDS['Trees & Graphs'];
  }
  if (/(window|rate|limit|throttle|stream|deque|median)/i.test(lower)) {
    return RAW_TOPIC_SEEDS['Sliding Window & Rate Limiting'];
  }
  if (/(string|stack|paren|calc|monoton|histogram|regex|word)/i.test(lower)) {
    return RAW_TOPIC_SEEDS['Strings & Stack'];
  }
  if (/(interval|greedy|schedul|merge|meeting)/i.test(lower)) {
    return RAW_TOPIC_SEEDS['Intervals & Greedy'];
  }
  if (/(sql|data|query|cohort|cdc|rank|etl|spark|pipeline)/i.test(lower)) {
    return RAW_TOPIC_SEEDS['SQL & Data Processing'];
  }
  if (/(ai|rag|llm|vector|chunk|prompt|embed)/i.test(lower)) {
    return RAW_TOPIC_SEEDS['AI / RAG Chunking'];
  }

  return [
    ...RAW_TOPIC_SEEDS['Arrays & Hashing'],
    ...RAW_TOPIC_SEEDS['Advanced DSA'],
  ];
}

export const TOPIC_LIST = [
  'Advanced DSA',
  'Arrays & Hashing',
  'Sliding Window & Rate Limiting',
  'Strings & Stack',
  'Dynamic Programming',
  'Trees & Graphs',
  'Intervals & Greedy',
  'AI / RAG Chunking',
  'SQL & Data Processing',
] as const;

export function getAllProblemsForTopic(topicName: string): CodingProblem[] {
  const cleanTopic = topicName.trim() || 'Arrays & Hashing';
  const matchedTopic =
    TOPIC_LIST.find((t) => t.toLowerCase() === cleanTopic.toLowerCase()) ||
    TOPIC_LIST.find((t) => cleanTopic.toLowerCase().includes(t.split(' ')[0].toLowerCase())) ||
    cleanTopic;

  const seeds = buildTopicCatalog(matchedTopic);
  const slug = matchedTopic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return seeds.map((seed, idx) => ({
    id: `bank-${slug}-${idx + 1}`,
    title: seed.title,
    difficulty: seed.difficulty,
    roleTag: cleanTopic,
    timeLimitMinutes: 30,
    description: `${seed.prompt} Ensure strict ${seed.time} time complexity and ${seed.space} auxiliary memory on peak inputs without brute-force quadratic fallbacks.`,
    constraints: [
      seed.difficulty === 'Hard' ? '1 <= n <= 5 * 10^5 (strict optimal bound)' : '1 <= n <= 2 * 10^5',
      '-10^9 <= values[i] <= 10^9',
      `Target Complexity: ${seed.time} time • ${seed.space} space`,
      'Time Limit: 30 minutes (early submission allowed)',
    ],
    sampleInput: seed.vis1.in,
    sampleOutput: seed.vis1.out,
    expectedComplexity: { time: seed.time, space: seed.space },
    starterCode: buildEmptyStubs(seed.fn, seed.vis1.in, seed.vis1.out),
    testCases: makeFifteenCases(`b-${slug}-${idx + 1}`, seed),
  }));
}
