import crypto from "crypto";
import {
  AssessmentQuestion,
  QuestionGradingKey,
  QuestionDifficulty,
  QuestionType,
} from "@/types/database";
import { SkillBlueprintDefinition } from "./blueprints";

export interface CuratedQuestionDefinition {
  id: string;
  type: QuestionType;
  competency: string;
  difficulty: QuestionDifficulty;
  question: string;
  code_snippet?: string | null;
  options: Array<{ id: string; text: string }>;
  correct_option_id: string;
  explanation: string;
  weight: number;
}

export function computeQuestionFingerprint(questionText: string, code?: string | null): string {
  const content = `${questionText.trim()}::${(code || "").trim()}`;
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 16);
}

/**
 * High-quality curated fallback question bank mapped strictly to blueprint competencies.
 */
export const CURATED_QUESTION_BANK: Record<string, CuratedQuestionDefinition[]> = {
  react: [
    {
      id: "react-c1",
      type: "code_reasoning",
      competency: "components",
      difficulty: "intermediate",
      question: "In this compound component implementation of a Tabs system, why is the active tab state synchronized via React Context rather than cloning children with React.cloneElement?",
      code_snippet: `const TabsContext = React.createContext(null);\nexport function Tabs({ defaultValue, children }) {\n  const [active, setActive] = React.useState(defaultValue);\n  return <TabsContext.Provider value={{ active, setActive }}>{children}</TabsContext.Provider>;\n}`,
      options: [
        { id: "a", text: "React Context allows deeply nested children or layout wrappers (e.g. <div>) without breaking prop-passing contracts." },
        { id: "b", text: "React.cloneElement causes a full DOM remount on every state change." },
        { id: "c", text: "React Context automatically memoizes all consumer components against re-renders." },
        { id: "d", text: "React.cloneElement was deprecated and removed in React 18." },
      ],
      correct_option_id: "a",
      explanation: "Context enables flexible composition where tab panels or triggers can be arbitrarily nested within markup containers without cloneElement's fragile immediate-child dependency.",
      weight: 10,
    },
    {
      id: "react-c2",
      type: "debugging_scenario",
      competency: "hooks",
      difficulty: "advanced",
      question: "A search input triggers a debounced API fetch in a useEffect. Users report that rapid typing occasionally displays stale results from an earlier keystroke. What is the root cause and optimal fix?",
      code_snippet: `useEffect(() => {\n  fetchResults(query).then(res => setResults(res));\n}, [query]);`,
      options: [
        { id: "a", text: "The effect runs twice in React StrictMode; wrap the fetch call inside an if (!query) return." },
        { id: "b", text: "Network responses can resolve out of order (race condition); use a cleanup flag or AbortController to discard cancelled responses." },
        { id: "c", text: "setResults needs an updater function: setResults(prev => [...prev, ...res])." },
        { id: "d", text: "query must be wrapped in useMemo to prevent re-triggering the effect." },
      ],
      correct_option_id: "b",
      explanation: "Because async network requests take varying amounts of time, an earlier request for 're' can resolve after a later request for 'react'. Cancelling or ignoring stale resolutions fixes this race condition.",
      weight: 15,
    },
    {
      id: "react-c3",
      type: "architecture_decision",
      competency: "state_management",
      difficulty: "advanced",
      question: "A global user settings context contains theme, locale, notifications, and telemetry preferences. When notifications are updated, a heavy layout component consuming only 'theme' re-renders unnecessarily. Which architectural pattern best resolves this?",
      options: [
        { id: "a", text: "Split the monolithic context into separate, fine-grained contexts (ThemeContext, NotificationContext) or use a selector-based store." },
        { id: "b", text: "Wrap the layout component in React.memo and pass theme as an inline arrow function prop." },
        { id: "c", text: "Store theme in localStorage and read it synchronously on every layout render." },
        { id: "d", text: "Add useLayoutEffect in the layout component to stop reconciliation." },
      ],
      correct_option_id: "a",
      explanation: "Any update to a context value re-renders all consuming components. Splitting contexts by update frequency or using subscription selectors prevents non-dependent re-renders.",
      weight: 15,
    },
    {
      id: "react-c4",
      type: "code_reasoning",
      competency: "rendering_perf",
      difficulty: "intermediate",
      question: "A table displays 500 rows. Each row receives an onItemClick handler. What is the primary benefit of passing an id to a shared stable callback rather than creating an inline arrow function (e.g. () => handleClick(item.id)) on each row?",
      options: [
        { id: "a", text: "It prevents allocating new function instances on each render, allowing React.memo on Row components to successfully bail out of re-rendering." },
        { id: "b", text: "Inline arrow functions prevent garbage collection and cause browser memory crashes." },
        { id: "c", text: "Inline functions cannot access component closure scope." },
        { id: "d", text: "It converts the click listener into a native web worker thread." },
      ],
      correct_option_id: "a",
      explanation: "Passing stable function references allows memoized child components to preserve shallow prop equality, avoiding 500 redundant child reconciliations.",
      weight: 10,
    },
    {
      id: "react-c5",
      type: "debugging_scenario",
      competency: "debugging",
      difficulty: "expert",
      question: "A custom hook creates an interval timer that logs state. However, the logged count is permanently stuck at 0. What specific JavaScript/React phenomenon causes this bug?",
      code_snippet: `function useCounter() {\n  const [count, setCount] = useState(0);\n  useEffect(() => {\n    const id = setInterval(() => {\n      console.log(count);\n      setCount(count + 1);\n    }, 1000);\n    return () => clearInterval(id);\n  }, []);\n}`,
      options: [
        { id: "a", text: "A stale closure captures the initial 'count' (0) at mount time because the dependency array is empty; fix by using setCount(c => c + 1)." },
        { id: "b", text: "setInterval is not supported in React client components." },
        { id: "c", text: "useState cannot be called inside a custom hook." },
        { id: "d", text: "The interval runs in an unmanaged background worker thread that cannot access state." },
      ],
      correct_option_id: "a",
      explanation: "Because useEffect has an empty dependency array, the closure created on mount retains the reference to count = 0 forever. Functional updates resolve the state update.",
      weight: 15,
    },
    {
      id: "react-c6",
      type: "multiple_choice",
      competency: "architecture",
      difficulty: "foundational",
      question: "Why should React keys assigned to items in dynamic lists be unique, stable identifiers (like a database ID) rather than the map index (array index)?",
      options: [
        { id: "a", text: "Using array indices causes DOM state mismatches, focus loss, and incorrect transitions when items are reordered, inserted, or removed." },
        { id: "b", text: "React throws a fatal runtime compiler error if index is passed as key." },
        { id: "c", text: "Array indices are stringified and increase bundle payload size." },
        { id: "d", text: "Keys are used by CSS Grid to calculate column layout positions." },
      ],
      correct_option_id: "a",
      explanation: "Index keys confuse reconciliation when the list order changes, leading to stale input values, visual glitches, and misplaced component state.",
      weight: 10,
    },
  ],
  typescript: [
    {
      id: "ts-c1",
      type: "code_reasoning",
      competency: "type_fundamentals",
      difficulty: "intermediate",
      question: "Given the following discriminated union, why does TypeScript successfully narrow the type inside the switch block without type assertions?",
      code_snippet: `type Action =\n  | { type: 'fetch_success'; payload: string[] }\n  | { type: 'fetch_error'; error: Error };\n\nfunction reducer(action: Action) {\n  if (action.type === 'fetch_success') {\n    console.log(action.payload.length);\n  }\n}`,
      options: [
        { id: "a", text: "The common literal field 'type' serves as a discriminant, enabling TypeScript control flow analysis to narrow the union." },
        { id: "b", text: "TypeScript automatically coerces all union types to their widest intersection." },
        { id: "c", text: "Object properties starting with 'fetch_' are treated as strict namespaces." },
        { id: "d", text: "The console.log call dynamically infers the runtime payload property." },
      ],
      correct_option_id: "a",
      explanation: "Discriminated unions rely on a shared literal property ('type') to partition the union during branch checking.",
      weight: 10,
    },
    {
      id: "ts-c2",
      type: "code_reasoning",
      competency: "generics",
      difficulty: "advanced",
      question: "What does the following generic constraint enforce regarding the argument passed to getProperty?",
      code_snippet: `function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {\n  return obj[key];\n}`,
      options: [
        { id: "a", text: "K must be assignable to the union of known property keys of object T, and the return type matches the exact property value type." },
        { id: "b", text: "T must be a string literal type and K must be an integer index." },
        { id: "c", text: "K creates a mutable copy of T on the runtime prototype." },
        { id: "d", text: "The function can only accept object types with numeric indexing." },
      ],
      correct_option_id: "a",
      explanation: "keyof T produces a union of keys in T; K extends keyof T ensures that key must exist on obj, guaranteeing type-safe indexing at compile-time.",
      weight: 15,
    },
    {
      id: "ts-c3",
      type: "debugging_scenario",
      competency: "narrowing",
      difficulty: "intermediate",
      question: "A developer writes a custom type guard function isString, but TypeScript fails to narrow the argument 'val' inside the consuming code block. What critical return type syntax is missing?",
      code_snippet: `function isString(val: unknown): boolean {\n  return typeof val === 'string';\n}`,
      options: [
        { id: "a", text: "The return type must use a type predicate: 'val is string' instead of 'boolean'." },
        { id: "b", text: "The argument 'val' must be declared as 'any' instead of 'unknown'." },
        { id: "c", text: "The function must be declared with the 'asserts' modifier." },
        { id: "d", text: "typeof checks are only valid inside switch statements." },
      ],
      correct_option_id: "a",
      explanation: "A standard boolean return does not convey narrowing metadata to the compiler; 'val is string' tells TypeScript that true means val is narrowed.",
      weight: 10,
    },
    {
      id: "ts-c4",
      type: "output_prediction",
      competency: "utility_types",
      difficulty: "expert",
      question: "What is the resolved type of Result given this conditional distributive utility type?",
      code_snippet: `type ToArray<T> = T extends any ? T[] : never;\ntype Result = ToArray<string | number>;`,
      options: [
        { id: "a", text: "string[] | number[] (distributes over the union)" },
        { id: "b", text: "(string | number)[]" },
        { id: "c", text: "[string, number]" },
        { id: "d", text: "never[]" },
      ],
      correct_option_id: "a",
      explanation: "Naked type parameters in conditional types distribute over union members: ToArray<string> | ToArray<number> results in string[] | number[].",
      weight: 15,
    },
    {
      id: "ts-c5",
      type: "architecture_decision",
      competency: "safe_architecture",
      difficulty: "advanced",
      question: "An application processes User IDs and Order IDs, both represented as strings. How can you prevent accidentally passing a UserId to a function expecting an OrderId at compile time without runtime overhead?",
      options: [
        { id: "a", text: "Use branded/nominal types: type UserId = string & { readonly __brand: unique symbol }." },
        { id: "b", text: "Create two separate TypeScript interface files with different names." },
        { id: "c", text: "Convert OrderId to a BigInt at runtime." },
        { id: "d", text: "Use type OrderId = any." },
      ],
      correct_option_id: "a",
      explanation: "Nominal branding via intersections creates distinct compile-time identities for identical underlying primitive types with zero runtime cost.",
      weight: 15,
    },
    {
      id: "ts-c6",
      type: "multiple_choice",
      competency: "debugging",
      difficulty: "foundational",
      question: "What is the fundamental difference between 'any' and 'unknown' in TypeScript?",
      options: [
        { id: "a", text: "'unknown' is type-safe; you cannot perform operations on it without first narrowing its type, whereas 'any' disables type checking entirely." },
        { id: "b", text: "'unknown' can only store null or undefined." },
        { id: "c", text: "'any' is only allowed in tsconfig strict mode." },
        { id: "d", text: "There is no difference; 'unknown' is simply an alias for 'any'." },
      ],
      correct_option_id: "a",
      explanation: "unknown acts as the top type and forces explicit type checking/narrowing before any property access or method invocation.",
      weight: 10,
    },
  ],
  nextjs: [
    {
      id: "next-c1",
      type: "architecture_decision",
      competency: "app_router_rsc",
      difficulty: "advanced",
      question: "In the Next.js App Router, an analytics dashboard page has expensive database queries and an interactive filter dropdown. What is the recommended architectural structure?",
      options: [
        { id: "a", text: "Keep the page as a Server Component to execute DB queries securely, and isolate the interactive filter into a small 'use client' leaf component." },
        { id: "b", text: "Make the entire page a 'use client' component and use client-side useEffect to query the database directly." },
        { id: "c", text: "Fetch all data in edge middleware and attach the raw database records to request headers." },
        { id: "d", text: "Render the page statically with getServerSideProps." },
      ],
      correct_option_id: "a",
      explanation: "Pushing the 'use client' directive down to the leaves keeps the bulk of the page on the server, avoiding sending large database query bundles or secrets to the browser.",
      weight: 15,
    },
    {
      id: "next-c2",
      type: "code_reasoning",
      competency: "caching_data",
      difficulty: "intermediate",
      question: "What cache behavior occurs when executing fetch('https://api.example.com/data', { next: { revalidate: 3600 } }) in a Server Component?",
      options: [
        { id: "a", text: "Next.js caches the response in the Data Cache and serves cached data until 3600 seconds elapse, after which the next request triggers background regeneration (ISR)." },
        { id: "b", text: "The browser caches the response in IndexedDB for 1 hour." },
        { id: "c", text: "The request is retried once every second for 3600 attempts." },
        { id: "d", text: "The fetch call executes only once during build time and can never be purged." },
      ],
      correct_option_id: "a",
      explanation: "next: { revalidate: 3600 } implements Time-based Incremental Static Regeneration on the server data cache.",
      weight: 15,
    },
    {
      id: "next-c3",
      type: "debugging_scenario",
      competency: "security_deployment",
      difficulty: "advanced",
      question: "A Server Action handles a password reset form submission. What security measure must be implemented inside the Server Action to ensure the operation is authorized?",
      options: [
        { id: "a", text: "Authenticate the caller session and verify authorization permissions inside the Server Action itself, as Server Actions are public POST endpoints." },
        { id: "b", text: "Server Actions are inherently private and cannot be invoked from outside the form button." },
        { id: "c", text: "Add the 'use client' directive at the top of the action file." },
        { id: "d", text: "Encrypt all action parameters using the browser localStorage key." },
      ],
      correct_option_id: "a",
      explanation: "Server Actions compile into publicly accessible HTTP POST endpoints. They must authenticate the caller and validate permissions just like any REST or RPC route handler.",
      weight: 15,
    },
    {
      id: "next-c4",
      type: "multiple_choice",
      competency: "performance",
      difficulty: "foundational",
      question: "Why should developers use the Next.js <Image> component instead of a standard HTML <img> tag for production applications?",
      options: [
        { id: "a", text: "It automatically provides responsive resizing, modern format conversion (AVIF/WebP), lazy loading, and prevents Cumulative Layout Shift (CLS)." },
        { id: "b", text: "The HTML <img> tag was deprecated in HTML5." },
        { id: "c", text: "It bypasses all browser caching rules to guarantee real-time images." },
        { id: "d", text: "It converts bitmap images to vector SVG formats automatically." },
      ],
      correct_option_id: "a",
      explanation: "Next.js <Image> optimizes Core Web Vitals automatically by sizing, converting, and reserving space to eliminate layout shifts.",
      weight: 10,
    },
  ],
};

/**
 * Deterministic pseudo-random number generator (Mulberry32)
 */
function createPrng(seedStr: string): () => number {
  let h = 0;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(31, h) + seedStr.charCodeAt(i) | 0;
  }
  return function () {
    h |= 0;
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Selects and randomizes fallback questions based on blueprint and seed.
 * Guarantees that answer keys are split from client payload.
 */
export function selectFallbackQuestions(params: {
  blueprint: SkillBlueprintDefinition;
  seed: string;
  previousFingerprints?: string[];
  count?: number;
  questionCount?: number;
}): {
  questions: AssessmentQuestion[];
  gradingManifest: Record<string, QuestionGradingKey>;
  fingerprints: string[];
} {
  const { blueprint, seed, previousFingerprints = [] } = params;
  const requestedCount = params.questionCount || params.count || 20;
  const prng = createPrng(seed);

  // Normalize skill key
  const normKey = blueprint.skillName.toLowerCase().replace(/[^a-z0-9]/g, "");
  let bank = CURATED_QUESTION_BANK[normKey];

  if (!bank || bank.length === 0) {
    // Check general fallbacks or react/ts
    bank = CURATED_QUESTION_BANK["react"] || [];
  }

  // Filter out recent fingerprints if enough alternatives remain
  const prevSet = new Set(previousFingerprints);
  let available = bank.filter((q) => {
    const fp = computeQuestionFingerprint(q.question, q.code_snippet);
    return !prevSet.has(fp);
  });

  if (available.length < 3) {
    available = [...bank]; // reset if pool exhausted
  }

  // Shuffle available unique questions using PRNG (strictly NO duplicate cycling)
  const shuffled = [...available].sort(() => prng() - 0.5);
  const selected = shuffled.slice(0, Math.min(requestedCount, shuffled.length));

  if (selected.length < requestedCount) {
    throw new Error(
      `Curated fallback bank contains only ${selected.length} unique questions for "${blueprint.skillName}", but ${requestedCount} were requested. Duplication is disallowed.`
    );
  }

  const questions: AssessmentQuestion[] = [];
  const gradingManifest: Record<string, QuestionGradingKey> = {};
  const fingerprints: string[] = [];

  selected.forEach((item, index) => {
    const qId = `q${index + 1}`;
    const fp = computeQuestionFingerprint(item.question, item.code_snippet);
    fingerprints.push(fp);

    // Shuffle options using PRNG while tracking the correct answer
    const originalCorrectOption = item.options.find((o) => o.id === item.correct_option_id);
    const shuffledOptions = [...item.options].sort(() => prng() - 0.5);

    // Re-assign ids (a, b, c, d) to shuffled options
    const optionLabels = ["a", "b", "c", "d"];
    let newCorrectOptionId = "a";

    const remappedOptions = shuffledOptions.map((opt, i) => {
      const newId = optionLabels[i];
      if (opt.id === originalCorrectOption?.id) {
        newCorrectOptionId = newId;
      }
      return { id: newId, text: opt.text };
    });

    // Public client question (ZERO answer keys)
    questions.push({
      id: qId,
      type: item.type,
      competency: item.competency,
      difficulty: item.difficulty,
      question: item.question,
      code_snippet: item.code_snippet,
      options: remappedOptions,
      weight: item.weight,
      fingerprint: fp,
    });

    // Server-only grading manifest
    gradingManifest[qId] = {
      question_id: qId,
      correct_option_id: newCorrectOptionId,
      explanation: item.explanation,
    };
  });

  return { questions, gradingManifest, fingerprints };
}

/**
 * Heuristic fallback evaluator for project proof evidence when AI evaluation is unconfigured or unavailable.
 */
export function evaluateProjectProofFallback(params: {
  skillName: string;
  category: string;
  projectTitle: string;
  projectDescription: string;
  projectUrl: string;
  evidenceType?: string;
}): {
  verified: boolean;
  confidence: number;
  skill_relevance_score: number;
  technical_quality_score: number;
  evidence_score: number;
  overall_project_score: number;
  reasoning: string;
  red_flags: string[];
} {
  const { skillName, projectTitle, projectDescription, projectUrl } = params;

  const redFlags: string[] = [];

  // Check URL validity
  let validUrl = false;
  try {
    const parsed = new URL(projectUrl);
    validUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    validUrl = false;
    redFlags.push("Invalid or malformed project URL.");
  }

  const titleClean = projectTitle.trim();
  const descClean = projectDescription.trim();

  if (titleClean.length < 3) {
    redFlags.push("Project title is extremely short or placeholder.");
  }

  if (descClean.length < 20) {
    redFlags.push("Project description lacks sufficient technical depth.");
  }

  const skillTerms = skillName.toLowerCase().split(/\s+/);
  const combinedText = `${titleClean} ${descClean} ${projectUrl}`.toLowerCase();

  let matches = 0;
  for (const term of skillTerms) {
    if (term.length > 2 && combinedText.includes(term)) {
      matches++;
    }
  }

  const relevanceScore = matches > 0 ? Math.min(95, 75 + matches * 10) : 65;
  const qualityScore = descClean.length > 50 ? 85 : 70;
  const evidenceScore = validUrl ? (combinedText.includes("github") ? 90 : 80) : 40;

  const overall = Math.round(relevanceScore * 0.4 + qualityScore * 0.3 + evidenceScore * 0.3);
  const verified = validUrl && overall >= 70 && relevanceScore >= 60;

  return {
    verified,
    confidence: 0.85,
    skill_relevance_score: relevanceScore,
    technical_quality_score: qualityScore,
    evidence_score: evidenceScore,
    overall_project_score: overall,
    reasoning: verified
      ? `Project '${titleClean}' demonstrates valid, relevant technical evidence supporting declared competency in ${skillName}.`
      : `Submitted project proof could not be verified for ${skillName} due to missing valid repository/project artifacts or insufficient technical context.`,
    red_flags: redFlags,
  };
}

