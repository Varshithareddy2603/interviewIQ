import type { ExperienceLevel, InterviewType } from '../types';

export type CompanyTier = 'product_big_tech' | 'service_it' | 'fintech' | 'general';

export interface VerifiedBankQuestion {
  id: string;
  topic: string;
  companyTiers: Array<CompanyTier | 'all'>;
  levels: ExperienceLevel[];
  roles: InterviewType[];
  text: string;
  followUps: [string, string];
}

export function resolveCompanyTier(companyName: string): CompanyTier {
  const lower = (companyName || '').toLowerCase();
  if (/\b(google|amazon|microsoft|meta|facebook|netflix|uber|apple|openai|anthropic|atlassian|flipkart|adobe|salesforce)\b/.test(lower)) {
    return 'product_big_tech';
  }
  if (/\b(stripe|razorpay|paypal|visa|mastercard|goldman|jpmorgan|morgan stanley|coinbase|robinhood|plaid)\b/.test(lower)) {
    return 'fintech';
  }
  if (/\b(tcs|tata consultancy|infosys|wipro|cognizant|accenture|capgemini|hcl|tech mahindra|ltimindtree|mphasis|zoho)\b/.test(lower)) {
    return 'service_it';
  }
  return 'general';
}

export const VERIFIED_QUESTION_BANK: VerifiedBankQuestion[] = [
  // ==================== DSA & COMPLEXITY (Fresher & Junior Big-Tech + Core) ====================
  {
    id: 'vq-dsa-1',
    topic: 'DSA & Complexity',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java', 'Custom'],
    text: 'Why does looking up an item in a hash map average O(1) time while a sorted array search takes O(log n)—and when would you still prefer the sorted array?',
    followUps: [
      'What happens to hash map lookup time if many distinct keys hash into the exact same bucket?',
      'Which approach uses less memory overhead when storing 10 million fixed IDs that rarely change?',
    ],
  },
  {
    id: 'vq-dsa-2',
    topic: 'DSA & Complexity',
    companyTiers: ['product_big_tech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java', 'Custom'],
    text: 'Suppose you traverse a very deep linked list or tree recursively with 50,000 nodes and the program crashes immediately. Why did iteration succeed where recursion failed?',
    followUps: [
      'How much extra space does each recursive call occupy, and how would you rewrite DFS iteratively?',
      'In which balanced tree shapes is recursive depth guaranteed to stay tiny even on a million nodes?',
    ],
  },
  {
    id: 'vq-dsa-3',
    topic: 'DSA & Complexity',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'When finding the shortest path on an unweighted social graph, why does Breadth-First Search guarantee the optimal route while Depth-First Search might not?',
    followUps: [
      'What happens to BFS memory usage compared to DFS if every node connects to 500 neighbors?',
      'Once edges carry varying travel costs instead of uniform weights, why does plain BFS break?',
    ],
  },
  {
    id: 'vq-dsa-4',
    topic: 'DSA & Complexity',
    companyTiers: ['product_big_tech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'If you need the top 10 highest-scoring records from a continuous stream of 5 million items, why is sorting the entire list wasteful compared to a min-heap of size 10?',
    followUps: [
      'How does the time complexity change from sorting O(n log n) to maintaining a size-K heap?',
      'Why use a min-heap rather than a max-heap when tracking the top K largest elements?',
    ],
  },
  {
    id: 'vq-dsa-5',
    topic: 'DSA & Complexity',
    companyTiers: ['product_big_tech', 'service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'What does it mean for a sorting algorithm to be stable, and can you think of a real UI sorting scenario where instability breaks user expectations?',
    followUps: [
      'Between Merge Sort and Quick Sort, which preserves relative order cleanly and at what extra memory cost?',
      'If two items tie on price while already sorted alphabetically by title, what would an unstable sort do?',
    ],
  },

  // ==================== OOPS & CORE JAVA (Service IT & Backend) ====================
  {
    id: 'vq-oop-1',
    topic: 'OOPs & Core Java',
    companyTiers: ['service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Java', 'Technical', 'Full Stack Developer', 'Custom'],
    text: 'In Object-Oriented Programming, when is composition a safer choice than inheritance even when two classes share similar behavior?',
    followUps: [
      'How can deep inheritance hierarchies make a tiny parent-class change break unrelated child subclasses?',
      'How do interfaces let you swap implementations at runtime without coupling classes together?',
    ],
  },
  {
    id: 'vq-oop-2',
    topic: 'OOPs & Core Java',
    companyTiers: ['service_it', 'product_big_tech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Java', 'Technical'],
    text: 'In Java, why can overriding equals() without overriding hashCode() cause two logically identical objects to go missing inside a HashSet or HashMap?',
    followUps: [
      'What happens in memory when you compare two String objects with == versus .equals()?',
      'How do immutable keys protect a HashMap from silently losing entries after insertion?',
    ],
  },
  {
    id: 'vq-oop-3',
    topic: 'OOPs & Core Java',
    companyTiers: ['service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Java', 'Technical', 'Custom'],
    text: 'What is the practical difference between compile-time method overloading and runtime method overriding—and why can static methods never participate in runtime polymorphism?',
    followUps: [
      'Why would you choose an abstract class over an interface when designing a shared base contract?',
      'How does the final keyword affect class inheritance and method overriding?',
    ],
  },
  {
    id: 'vq-oop-4',
    topic: 'OOPs & Core Java',
    companyTiers: ['service_it', 'product_big_tech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Java', 'Technical'],
    text: 'Why does ConcurrentHashMap scale far better under multi-threaded writes than wrapping a regular HashMap with synchronized methods?',
    followUps: [
      'Why might holding a synchronized lock across a blocking network call stall Java virtual threads?',
      'How would you diagnose whether sudden p99 pauses in a JVM microservice come from lock contention or garbage collection?',
    ],
  },

  // ==================== DBMS & SQL ====================
  {
    id: 'vq-sql-1',
    topic: 'DBMS & SQL',
    companyTiers: ['service_it', 'product_big_tech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['SQL', 'Full Stack Developer', 'Technical', 'Python', 'Java', 'Custom'],
    text: 'When joining an Orders table and a Customers table in SQL, what happens to rows with no match under INNER JOIN versus LEFT JOIN—and why can filtering the right table inside WHERE accidentally convert a LEFT JOIN into an INNER JOIN?',
    followUps: [
      'Where should a filter on the nullable right-hand table go so unmatched left rows stay preserved?',
      'How does GROUP BY interact with HAVING versus WHERE during query execution?',
    ],
  },
  {
    id: 'vq-sql-2',
    topic: 'DBMS & SQL',
    companyTiers: ['service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['SQL', 'Technical', 'Full Stack Developer', 'Java', 'Custom'],
    text: 'What problem does database normalization solve—and when might a reporting table intentionally denormalize data for read speed?',
    followUps: [
      'What update or insertion anomaly occurs if customer address and order line items live duplicated inside one unnormalized table?',
      'Which ACID property protects two concurrent bank withdrawals from reading the exact same starting balance?',
    ],
  },
  {
    id: 'vq-sql-3',
    topic: 'DBMS & SQL',
    companyTiers: ['service_it', 'product_big_tech', 'fintech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['SQL', 'Technical', 'Full Stack Developer'],
    text: 'Why does offset pagination (OFFSET 100000 LIMIT 20) get slower on every subsequent page—and how does keyset or cursor pagination keep page 5,000 just as fast as page 1?',
    followUps: [
      'Which columns need a composite index for keyset pagination sorted by created_at and id?',
      'What subtle bug happens if two rows share the exact same created_at timestamp when paginating?',
    ],
  },
  {
    id: 'vq-sql-4',
    topic: 'DBMS & SQL',
    companyTiers: ['product_big_tech', 'service_it', 'fintech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['SQL', 'Technical', 'Full Stack Developer', 'Python'],
    text: 'Suppose a SQL query filters on tenant_id and sorts by created_at DESC. Why does a composite index on (created_at, tenant_id) fail to prevent a full scan while (tenant_id, created_at) solves both?',
    followUps: [
      'Why does adding five extra B-tree indexes hurt INSERT and UPDATE latency on write-heavy tables?',
      'When inspecting EXPLAIN ANALYZE, what clue proves PostgreSQL fell back to a sequential scan?',
    ],
  },
  {
    id: 'vq-sql-5',
    topic: 'DBMS & SQL',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['SQL', 'Technical', 'Full Stack Developer', 'Python'],
    text: 'Two concurrent transactions run read-check-update on the same account balance under Postgres default READ COMMITTED isolation and overdraft the wallet. How does that race slip past, and which locking or constraint stops it?',
    followUps: [
      'Compare pessimistic row locking (SELECT ... FOR UPDATE) against optimistic concurrency with a version column.',
      'Why do you still keep a CHECK (balance >= 0) database constraint even after adding application locking?',
    ],
  },
  {
    id: 'vq-sql-6',
    topic: 'DBMS & SQL',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['SQL', 'Technical', 'Full Stack Developer'],
    text: 'How do you rename an actively queried column and backfill 150 million PostgreSQL rows across running application versions with zero downtime or table locks?',
    followUps: [
      'Why would creating a regular index without CONCURRENTLY freeze production writes for minutes?',
      'How should old and new application pods dual-write during the intermediate expand-and-contract step?',
    ],
  },

  // ==================== PYTHON ====================
  {
    id: 'vq-py-1',
    topic: 'Python',
    companyTiers: ['product_big_tech', 'service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Python', 'Full Stack Developer', 'AI/ML', 'Technical'],
    text: 'If you write def add_item(x, items=[]): in Python, why do items added in the first function call mysteriously show up in the second call—and how do you fix it cleanly?',
    followUps: [
      'How do Python assignment and parameter passing behave differently for mutable lists versus immutable integers or tuples?',
      'When comparing two objects in Python, when does == return True while `is` returns False?',
    ],
  },
  {
    id: 'vq-py-2',
    topic: 'Python',
    companyTiers: ['product_big_tech', 'service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Python', 'AI/ML', 'Technical'],
    text: 'Why would reading a 4 GB log file with a Python generator function using yield use almost zero RAM compared to returning a list comprehension?',
    followUps: [
      'Once a Python generator is exhausted in a for-loop, what happens if you try iterating over it a second time?',
      'How do `with` context managers guarantee files or database connections close even when exceptions are raised?',
    ],
  },
  {
    id: 'vq-py-3',
    topic: 'Python',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Python', 'Full Stack Developer', 'Technical'],
    text: 'In FastAPI, suppose one async def endpoint calls a synchronous blocking HTTP client or heavy CPU loop. Why do unrelated users hitting totally different endpoints start timing out too?',
    followUps: [
      'How does the CPython GIL treat CPU-bound threads differently from asyncio network I/O tasks?',
      'When would you offload work to a threadpool versus a separate multiprocessing worker or queue?',
    ],
  },

  // ==================== TYPESCRIPT ====================
  {
    id: 'vq-ts-1',
    topic: 'TypeScript',
    companyTiers: ['product_big_tech', 'service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Full Stack Developer', 'Technical', 'Custom'],
    text: 'TypeScript interfaces vanish completely after compilation to JavaScript. How can an external API response matching an interface at compile time still crash your React UI at runtime?',
    followUps: [
      'How do discriminated unions catch unhandled status cases at compile time better than multiple optional boolean flags?',
      'Why is typing unknown response data as `unknown` plus a type guard safer than casting with `as`?',
    ],
  },
  {
    id: 'vq-ts-2',
    topic: 'TypeScript',
    companyTiers: ['product_big_tech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'When designing shared frontend-backend API types in TypeScript, how do discriminated union responses make error handling exhaustive without scattered null checks?',
    followUps: [
      'How does the `never` type help guarantee every new union variant gets handled in switch statements?',
      'What breaks when developers disable strictNullChecks or scatter non-null assertions (`!`) across components?',
    ],
  },

  // ==================== REACT ====================
  {
    id: 'vq-react-1',
    topic: 'React',
    companyTiers: ['product_big_tech', 'service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'In React, if you call items.push(newItem) directly on a state array and pass the same array back to setItems(items), why does the component refuse to re-render?',
    followUps: [
      'Why does using array index as a React list key cause input values or animations to jump to the wrong item when inserting at the top?',
      'When would moving fast-changing state down into a child component fix lag across the entire page?',
    ],
  },
  {
    id: 'vq-react-2',
    topic: 'React',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'Suppose a search input fires an async fetch on every keystroke, and a slower earlier request resolves AFTER a newer faster request. How do you prevent old search results from overwriting newer ones?',
    followUps: [
      'Compare using AbortController inside a useEffect cleanup against ignoring stale closures with a request sequence ID.',
      'Why does debouncing alone fail to solve out-of-order network responses on flaky mobile connections?',
    ],
  },
  {
    id: 'vq-react-3',
    topic: 'React',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'If an optimistic React UI counter increments immediately and the server rejects the request 400ms later after another click happened, how do you roll back accurately without losing newer user edits?',
    followUps: [
      'What breaks on Largest Contentful Paint (LCP) when a dashboard triggers a chain of nested useEffect API waterfalls?',
      'How do list virtualization and WebSocket sequence IDs keep high-frequency feeds smooth?',
    ],
  },

  // ==================== APIS & WEB SECURITY ====================
  {
    id: 'vq-api-1',
    topic: 'APIs & Web Security',
    companyTiers: ['product_big_tech', 'service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['Full Stack Developer', 'Technical', 'Python', 'Java'],
    text: 'An endpoint works properly in Postman returning 200 OK, yet inside your browser app it fails before even hitting your route handler. What causes CORS preflight OPTIONS errors and how do server headers control them?',
    followUps: [
      'Why must HTTP GET requests stay safe and idempotent compared to POST mutations?',
      'When designing error handling, what client behavior separates HTTP 400, 401, 403, and 409?',
    ],
  },
  {
    id: 'vq-api-2',
    topic: 'APIs & Web Security',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Full Stack Developer', 'Technical', 'Python', 'Java'],
    text: 'Compare storing JWT auth tokens in localStorage versus HTTP-only Secure cookies—which browser attack hits localStorage harder, and what second vulnerability do cookies introduce?',
    followUps: [
      'How does SameSite cookie policy combined with a CSRF token neutralize cross-site form attacks?',
      'Why can short-lived access tokens plus refresh rotation mitigate stolen token risk?',
    ],
  },
  {
    id: 'vq-api-3',
    topic: 'APIs & Web Security',
    companyTiers: ['fintech', 'product_big_tech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['Full Stack Developer', 'Technical', 'Java', 'Python'],
    text: 'A mobile client retries a payment POST request twice because its Wi-Fi dropped before receiving HTTP 200. How do idempotency keys and database uniqueness prevent charging the customer twice?',
    followUps: [
      'What should the server return if a retry arrives while the exact same first payment request is still halfway through processing?',
      'What happens if the client accidentally reuses an old idempotency key with a completely different payment amount?',
    ],
  },

  // ==================== CACHING & CONCURRENCY ====================
  {
    id: 'vq-cache-1',
    topic: 'Caching & Concurrency',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'When adding Redis caching in front of PostgreSQL, two concurrent requests—one updating a user profile and one reading stale data to warm cache—race against each other. How does stale data stay stuck in Redis?',
    followUps: [
      'Compare cache-aside deletion after commit versus setting a short TTL when strict freshness matters.',
      'Why can letting Redis evict rate-limit or session keys via LRU under full memory cause subtle auth outages?',
    ],
  },
  {
    id: 'vq-cache-2',
    topic: 'Caching & Concurrency',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'A viral cache key expires at peak traffic and 3,000 requests hit the database in the same millisecond. How do request coalescing (singleflight) or background early refresh prevent a cache stampede?',
    followUps: [
      'Suppose all cache keys remain spread except ONE celebrity account driving 40% of reads—how do you keep that single Redis shard from melting down?',
      'How do jittered exponential backoffs stop synchronized client retry storms when a cache or API briefly stalls?',
    ],
  },
  {
    id: 'vq-cache-3',
    topic: 'Caching & Concurrency',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Technical', 'Java', 'Python', 'Full Stack Developer'],
    text: 'A message consumer processes an event, writes to SQL, and crashes right before committing the Kafka offset. On restart it reads the same message again—how do you keep side effects idempotent without distributed two-phase locks?',
    followUps: [
      'When your database write succeeds inside a transaction, how does the transactional outbox pattern stop the outgoing event from getting lost on process crash?',
      'What should happen to a poison-pill message that fails parsing on every retry so it stops blocking healthy queue items?',
    ],
  },

  // ==================== SYSTEM DESIGN & SCALE (Senior & Staff) ====================
  {
    id: 'vq-sys-1',
    topic: 'System Design & Scale',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'Your backend service p99 tail latency jumps from 35ms to 4 seconds while CPU stays below 18% and zero 500 errors fire. What non-CPU bottlenecks—like pools, locks, or upstream timeouts—produce that signature?',
    followUps: [
      'Which single metric or distributed trace span lets you prove whether the time went to queue wait, DB lock wait, or external I/O?',
      'How do strict connection-pool bounds and circuit breakers stop one slow downstream API from starving unrelated routes?',
    ],
  },
  {
    id: 'vq-sys-2',
    topic: 'System Design & Scale',
    companyTiers: ['product_big_tech', 'fintech', 'general'],
    levels: ['Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['Technical', 'SQL', 'Full Stack Developer', 'Java'],
    text: 'Read replicas lag 6 seconds behind primary during a batch job, so a user saves profile changes and sees their old data right after redirect. How do you guarantee read-your-own-writes without routing all global reads back to primary?',
    followUps: [
      'Compare pinning recent writers to primary for 10 seconds against tracking replication LSN/token freshness per session.',
      'In a multi-tenant pipeline, how do you isolate noisy tenants so one customer burst cannot exhaust shared queue or DB IOPS?',
    ],
  },

  // ==================== AI / RAG SYSTEMS ====================
  {
    id: 'vq-ai-1',
    topic: 'AI / RAG Systems',
    companyTiers: ['product_big_tech', 'service_it', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)'],
    roles: ['AI/ML', 'Python', 'Technical'],
    text: 'A binary fraud classifier hits 99.1% accuracy on test data where 99% of transactions are legitimate. Why is 99% accuracy misleading here, and which metrics expose real model usefulness?',
    followUps: [
      'If you normalize features using mean and variance from the whole dataset BEFORE splitting train and test sets, why is your validation score artificially inflated?',
      'When training loss keeps dropping toward zero while validation error rises, what regularizations or dataset fixes reverse the overfitting?',
    ],
  },
  {
    id: 'vq-ai-2',
    topic: 'AI / RAG Systems',
    companyTiers: ['product_big_tech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['AI/ML', 'Python', 'Full Stack Developer', 'Technical'],
    text: 'In a Retrieval-Augmented Generation pipeline, pure vector embeddings often miss exact error codes, SKUs, or function names. Why does hybrid BM25 + vector search with reranking fix this—and at what latency cost?',
    followUps: [
      'Suppose Recall@5 looks strong yet answers still contradict cited docs—how do you separate retrieval gaps from LLM hallucination?',
      'Before deploying an updated prompt or embedding model, how do you build a golden regression eval suite that measures groundedness automatically?',
    ],
  },
  {
    id: 'vq-ai-3',
    topic: 'AI / RAG Systems',
    companyTiers: ['product_big_tech', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['AI/ML', 'Python'],
    text: 'How do you enforce document-level user access permissions inside vector retrieval so confidential chunks never enter an LLM prompt for unauthorized users?',
    followUps: [
      'If an autonomous tool-calling assistant enters a retry loop with malformed tool arguments, what schema checks and step budgets abort it safely?',
      'Two weeks after launch, live prediction precision drops without any code deploy—how do you isolate concept drift from upstream schema changes?',
    ],
  },

  // ==================== BEHAVIORAL & OWNERSHIP ====================
  {
    id: 'vq-beh-1',
    topic: 'Behavioral & Ownership',
    companyTiers: ['product_big_tech', 'service_it', 'fintech', 'general'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Behavioral', 'HR', 'Technical', 'Full Stack Developer', 'Custom'],
    text: 'Tell me about a tough bug where your very first hypothesis turned out completely wrong—what evidence proved you wrong and led you to the real root cause?',
    followUps: [
      'Once you fixed that bug, what test or safeguard did you add so nobody on the team hits it again?',
      'How did you communicate status and risk to teammates or stakeholders while investigating?',
    ],
  },
  {
    id: 'vq-beh-2',
    topic: 'Behavioral & Ownership',
    companyTiers: ['product_big_tech', 'service_it', 'fintech', 'general'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['Behavioral', 'HR', 'Technical', 'Full Stack Developer', 'Custom'],
    text: 'Describe a time two engineers on your team disagreed on a technical approach—how did you evaluate tradeoffs objectively and reach a clean decision?',
    followUps: [
      'If you turned out to be wrong later in production, what did you take away from revisiting that tradeoff?',
      'When tight product deadlines conflict with writing clean tests or migrations, where do you draw the non-negotiable line?',
    ],
  },
  {
    id: 'vq-beh-3',
    topic: 'Behavioral & Ownership',
    companyTiers: ['product_big_tech', 'fintech', 'service_it', 'general'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)', 'Staff / Lead (8+ yrs)'],
    roles: ['Behavioral', 'HR', 'Technical', 'Custom'],
    text: 'When have you chosen to delete or simplify an overly clever architecture instead of keeping it, and how did reliability or team velocity respond?',
    followUps: [
      'How do you decide when an abstraction earns its complexity versus creating unnecessary indirection?',
      'During a high-pressure production incident, how do you prioritize mitigating user impact first before deep root-cause debugging?',
    ],
  },
  // ==================== ADDITIONAL VERIFIED DEPTH (ALL TIERS & MID/ENTRY CALIBRATION) ====================
  {
    id: 'vq-dsa-7',
    topic: 'DSA & Complexity',
    companyTiers: ['all'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'When merging k sorted arrays of total size n, why does incrementally merging two lists at a time degrade toward O(nk) instead of O(n log k), and how does a min-heap fix it?',
    followUps: [
      'How do the space complexity and comparator design change if each sorted list is a streaming disk file too large for RAM?',
      'Could divide-and-conquer pairwise merging achieve the same O(n log k) time without keeping a heap—and what extra passes happen?',
    ],
  },
  {
    id: 'vq-dsa-8',
    topic: 'DSA & Complexity',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'How would you design an in-memory LRU Cache supporting O(1) get and O(1) put? Why can neither a doubly linked list alone nor a hash map alone hit O(1)?',
    followUps: [
      'What subtle dangling-pointer or duplicate-key edge case breaks naive eviction when cache capacity equals 1?',
      'If two goroutines or worker threads share this LRU cache under heavy read traffic, how would you limit lock contention?',
    ],
  },
  {
    id: 'vq-dsa-9',
    topic: 'DSA & Complexity',
    companyTiers: ['all'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Technical', 'Full Stack Developer', 'Python', 'Java'],
    text: 'Why does backtracking require undoing state after each recursive call, and how do you prune redundant branches early in constraint puzzles or combination searches?',
    followUps: [
      'How do you avoid generating duplicate permutations when the input array itself contains repeated elements?',
      'When can exponential backtracking be converted into polynomial dynamic programming via memoization?',
    ],
  },
  {
    id: 'vq-react-4',
    topic: 'React',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'Why can deriving state inside useEffect (mirroring props into useState) introduce extra render passes and hard-to-trace sync bugs, and when is computing during render strictly better?',
    followUps: [
      'What legitimate cases—like resetting an internal draft input when a parent record ID changes—work cleaner with a React key prop instead?',
      'How do React DevTools Profiler flamegraphs reveal whether wasted renders come from unstable inline object props or parent context updates?',
    ],
  },
  {
    id: 'vq-react-5',
    topic: 'React',
    companyTiers: ['all'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'If a React Context holds both a fast-changing search query and slow-changing auth/theme state, why does every consumer re-render on every keystroke—and how do you split or optimize it?',
    followUps: [
      'Compare splitting separate read/dispatch contexts against moving high-frequency state into local component trees or an external store.',
      'Why does wrapping children inside a memoized wrapper fail when a parent passes freshly allocated JSX children on each keystroke?',
    ],
  },
  {
    id: 'vq-react-6',
    topic: 'React',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'When optimizing a long searchable dashboard table in React, compare pagination, cursor virtualization/windowing, and debouncing—which symptom does each solve?',
    followUps: [
      'How does debouncing a search input interact with AbortController when clearing the box immediately after typing?',
      'Why must row heights stay deterministic or measured cleanly in virtualized lists to avoid scrollbar jumping?',
    ],
  },
  {
    id: 'vq-ts-3',
    topic: 'TypeScript',
    companyTiers: ['all'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'How do discriminated unions with a switch statement and an exhaustive never check catch unhandled action variants at compile time as a feature grows?',
    followUps: [
      'When two TypeScript interfaces share identical property shapes (structural typing), how can branded types prevent mixing up userId and orderId?',
      'Why does overuse of "as MyType" disable compile-time guarantees silently right at the exact edge where runtime bugs enter?',
    ],
  },
  {
    id: 'vq-ts-4',
    topic: 'TypeScript',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Full Stack Developer', 'Technical'],
    text: 'Compare TypeScript generics against function overloads when writing a reusable API fetcher or form validator—where do generics give cleaner type inference?',
    followUps: [
      'How do utility types like Pick, Omit, and Partial keep frontend DTOs aligned with backend API shapes without duplicate type definitions?',
      'What happens when you type an error in catch(err) cleanly using unknown rather than assuming err.message exists?',
    ],
  },
  {
    id: 'vq-py-4',
    topic: 'Python',
    companyTiers: ['all'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Python', 'Full Stack Developer', 'Technical', 'AI/ML'],
    text: 'In Python, when iterating over a 5 GB CSV or log stream, how do generator pipelines and itertools keep peak RAM near O(1) compared to eager list comprehensions?',
    followUps: [
      'Why can a generator be consumed only once, and what silent zero-item bug happens if two validation steps iterate the same generator?',
      'How does "with open(...)" using context managers guarantee file handles close even when an exception interrupts parsing midway?',
    ],
  },
  {
    id: 'vq-py-5',
    topic: 'Python',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Python', 'Full Stack Developer', 'Technical'],
    text: 'Suppose a Python service stores cached user helpers inside a circular object reference or module-level dict without eviction. How do reference counting and cyclic GC handle—or fail to free—that memory?',
    followUps: [
      'How does tracemalloc in Python pinpoint which exact line allocated the fastest-growing objects over time?',
      'When writing custom decorators in Python, why does omitting @functools.wraps break introspection, logging, and pytest fixtures?',
    ],
  },
  {
    id: 'vq-sql-5',
    topic: 'DBMS & SQL',
    companyTiers: ['all'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['SQL', 'Full Stack Developer', 'Technical', 'Java', 'Python'],
    text: 'Why can cursor-based (keyset) pagination handle deep pages on a 50-million-row SQL feed consistently in milliseconds while LIMIT/OFFSET pagination grows linearly slower?',
    followUps: [
      'What tie-breaker column must accompany created_at in a keyset cursor so two rows created in the exact same millisecond are never skipped?',
      'What UX limitation of keyset pagination makes jumping directly to page 47 harder than Next/Previous scrolling?',
    ],
  },
  {
    id: 'vq-sql-6',
    topic: 'DBMS & SQL',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['SQL', 'Full Stack Developer', 'Technical', 'Java', 'Python'],
    text: 'Suppose a dashboard fetches 100 orders and then runs 100 separate SQL queries to fetch each order’s customer name (the N+1 query problem). Why does total latency jump even when each query takes 1ms?',
    followUps: [
      'Compare solving N+1 with a SQL JOIN versus batching IDs in an IN (...) query, especially when rows have one-to-many children.',
      'Why might blindly JOINing three separate one-to-many tables duplicate parent rows and inflate SUM() totals silently?',
    ],
  },
  {
    id: 'vq-sql-7',
    topic: 'DBMS & SQL',
    companyTiers: ['all'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['SQL', 'Full Stack Developer', 'Technical'],
    text: 'If two concurrent database transactions both update rows A and B in opposite orders (Tx1 locks A then asks for B; Tx2 locks B then asks for A), what happens—and how do you eliminate the deadlock permanently?',
    followUps: [
      'How does SELECT ... FOR UPDATE SKIP LOCKED enable multiple worker processes to claim distinct queue rows concurrently without blocking?',
      'Why should external HTTP calls never run while holding an open database write transaction?',
    ],
  },
  {
    id: 'vq-api-4',
    topic: 'APIs & Web Security',
    companyTiers: ['all'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Full Stack Developer', 'Technical', 'Python', 'Java'],
    text: 'How does storing an auth JWT in an HttpOnly SameSite cookie compare to localStorage across XSS token theft and CSRF attacks?',
    followUps: [
      'Why are stateless JWTs difficult to revoke immediately after a user clicks "Log out everywhere", and how do short TTLs + refresh rotation help?',
      'What security risk occurs if a server blindly trusts the JWT "alg" header or uses localStorage tokens on subdomains?',
    ],
  },
  {
    id: 'vq-api-5',
    topic: 'APIs & Web Security',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Full Stack Developer', 'Technical', 'Python', 'Java'],
    text: 'When designing REST pagination and validation for a public API endpoint, how do structured validation errors, correlation request IDs, and strict payload bounds prevent silent 500 crashes?',
    followUps: [
      'Why should internal stack traces and database constraint names never be returned directly in production 4xx/5xx API error responses?',
      'How do idempotent PUT vs non-idempotent POST semantics guide safe client retry policies on flaky mobile networks?',
    ],
  },
  {
    id: 'vq-cache-3',
    topic: 'Caching & Concurrency',
    companyTiers: ['all'],
    levels: ['Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Full Stack Developer', 'Technical', 'Python', 'Java'],
    text: 'When an upstream third-party service slows from 40ms to 12 seconds, why do naive client retries without backoff and circuit breakers often turn a brief hiccup into a full outage?',
    followUps: [
      'Why add random jitter on top of exponential backoff instead of fixed powers of two?',
      'How do open, half-open, and closed circuit-breaker states let a struggling dependency recover cleanly?',
    ],
  },
  {
    id: 'vq-oop-5',
    topic: 'OOPs & Core Java',
    companyTiers: ['all'],
    levels: ['Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Java', 'Technical', 'Full Stack Developer'],
    text: 'Why can preferring composition over deep multi-level inheritance prevent fragile base-class bugs when requirements change in production business rules?',
    followUps: [
      'How does dependency injection against small interfaces make unit testing payment or notification services dramatically cleaner?',
      'When can defensive copying or immutable value objects stop subtle shared-state bugs across methods?',
    ],
  },
  {
    id: 'vq-beh-4',
    topic: 'Behavioral & Ownership',
    companyTiers: ['all'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)', 'Senior (5+ yrs)'],
    roles: ['Behavioral', 'HR', 'Technical', 'Full Stack Developer', 'Custom'],
    text: 'Tell me about a time an estimate slipped or scope unexpectedly doubled mid-sprint—how early did you raise the risk and what trade-offs got the core milestone shipped cleanly?',
    followUps: [
      'What signal told you early enough that the original plan was no longer realistic?',
      'How did that experience change how you break down tickets or prototype risky unknowns upfront?',
    ],
  },
  {
    id: 'vq-beh-5',
    topic: 'Behavioral & Ownership',
    companyTiers: ['all'],
    levels: ['Fresher (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Level (2-5 yrs)'],
    roles: ['Behavioral', 'HR', 'Technical', 'Full Stack Developer', 'Custom'],
    text: 'Share a project milestone where constructive code-review feedback changed your implementation significantly—what did the reviewer spot and how did you improve the design?',
    followUps: [
      'When giving code review feedback to someone else, how do you distinguish blocking correctness issues from personal style preferences?',
      'What habit from that review do you now apply automatically before opening a pull request?',
    ],
  },
];
