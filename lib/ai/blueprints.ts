import { CompetencyArea } from "@/types/database";

export interface SkillBlueprintDefinition {
  skillName: string;
  category: string;
  title: string;
  description: string;
  durationMinutes: number;
  passingScore: number;
  minCriticalScore: number;
  cooldownHours: number;
  competencies: CompetencyArea[];
  difficultyDistribution: {
    foundational: number;
    intermediate: number;
    advanced: number;
    expert: number;
  };
}

/**
 * Standardized Competency Blueprints for Curated Skills
 */
export const SKILL_BLUEPRINTS: Record<string, SkillBlueprintDefinition> = {
  react: {
    skillName: "React",
    category: "Frontend Development",
    title: "React Architecture & Practical Engineering",
    description: "Evaluates component design, custom hooks, state synchronization, concurrent rendering, and performance bottlenecks.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "components", name: "Component Design & Patterns", weight: 15, description: "Compound components, prop contracts, composition over inheritance, and memoization boundaries.", critical: true },
      { id: "hooks", name: "Custom Hooks & Lifecycle", weight: 20, description: "useEffect dependency guarantees, useRef escape hatches, useMemo/useCallback cache invalidation.", critical: true },
      { id: "state_management", name: "State Architecture", weight: 20, description: "Lifting state, reducer patterns, context splitting to prevent re-render cascades, and external stores.", critical: true },
      { id: "rendering_perf", name: "Rendering & Performance", weight: 15, description: "Virtual DOM reconciliation, layout shifts, bundle splitting, React 18 transitions, and server-side hydration.", critical: true },
      { id: "debugging", name: "Debugging & Edge Cases", weight: 15, description: "Race conditions in async effects, closure stale state, memory leaks with listeners, and unhandled boundary errors.", critical: true },
      { id: "architecture", name: "Ecosystem & Architecture", weight: 15, description: "Server components vs client components, testing boundaries, and maintainable project structure.", critical: false },
    ],
  },
  typescript: {
    skillName: "TypeScript",
    category: "Programming Languages",
    title: "TypeScript Type-Safe Engineering & Architecture",
    description: "Tests static type reasoning, conditional generics, narrowing, AST-level utility types, and strict compiler semantics.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "type_fundamentals", name: "Type System & Discriminated Unions", weight: 15, description: "Tagged unions, exhaustive switches, keyof/typeof indexing, and readonly immutability.", critical: true },
      { id: "generics", name: "Generic Constraints & Invariance", weight: 15, description: "Constrained parameters, higher-order generic functions, variance, and generic defaults.", critical: true },
      { id: "narrowing", name: "Type Narrowing & Guards", weight: 15, description: "Custom user-defined type guards (is), assertion signatures (asserts), and control flow analysis.", critical: true },
      { id: "utility_types", name: "Template Literals & Mapped Types", weight: 15, description: "Conditional types (infer), distributive conditionals, key remapping, and mapped modifiers.", critical: false },
      { id: "safe_architecture", name: "Type-Safe System Architecture", weight: 20, description: "API contract validation, branded nominal types, declaration merging, and module augmentation.", critical: true },
      { id: "debugging", name: "Compiler Diagnostics & Problem Solving", weight: 20, description: "Resolving complex type errors, excess property checks, any vs unknown boundaries, and tsconfig optimizations.", critical: true },
    ],
  },
  nextjs: {
    skillName: "Next.js",
    category: "Frontend Development",
    title: "Next.js Full-Stack App Router Benchmark",
    description: "Validates mastery of React Server Components, server actions, route handlers, ISR/SSR caching tiers, and edge deployment.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "app_router_rsc", name: "Server & Client Components", weight: 25, description: "RSC payload streaming, use client boundary positioning, serialization constraints, and suspense boundaries.", critical: true },
      { id: "caching_data", name: "Data Fetching & Cache Granularity", weight: 20, description: "fetch cache options, unstable_cache, revalidateTag/revalidatePath, and request deduplication.", critical: true },
      { id: "routing_middleware", name: "Routing & Edge Middleware", weight: 15, description: "Parallel/intercepting routes, dynamic segment parsing, and secure middleware redirects.", critical: false },
      { id: "performance", name: "Core Web Vitals & Optimization", weight: 20, description: "Next Image loader optimization, Script strategies, font optimization, and minimal client bundles.", critical: true },
      { id: "security_deployment", name: "Server Actions & Security", weight: 20, description: "Mutations with Server Actions, CSRF mitigation, environment variable exposure safeguards, and edge execution.", critical: true },
    ],
  },
  python: {
    skillName: "Python",
    category: "Programming Languages",
    title: "Python Production Engineering & Algorithms",
    description: "Assesses idioms, memory models, decorators, generators, asyncio event loops, and robust backend engineering.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "idioms_structures", name: "Data Structures & Memory Model", weight: 20, description: "Dict hashing, set operations, list comprehension time complexity, shallow vs deep copying, and GIL fundamentals.", critical: true },
      { id: "oop_metaprogramming", name: "OOP & Metaclasses", weight: 20, description: "Dunder methods (__iter__, __enter__), descriptors, class decorators, and multiple inheritance MRO.", critical: true },
      { id: "concurrency_async", name: "Asyncio & Concurrency", weight: 15, description: "Coroutines, event loops, tasks vs futures, threading vs multiprocessing, and thread-safety.", critical: false },
      { id: "error_debugging", name: "Error Handling & Debugging", weight: 20, description: "Exception hierarchies, context managers, logging practices, pytest fixtures, and profiling memory leaks.", critical: true },
      { id: "architecture", name: "Package Design & Best Practices", weight: 25, description: "Virtual environments, type hints (PEP 484), clean architecture, and defensive API design.", critical: true },
    ],
  },
  ui_ux_design: {
    skillName: "UI/UX Design",
    category: "Design/Creative",
    title: "UI/UX Product Design & Usability Benchmark",
    description: "Evaluates information architecture, cognitive psychology heuristics, wireframing tradeoffs, and design systems.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "research_ia", name: "User Research & Information Architecture", weight: 20, description: "User journey mapping, cognitive load minimization, card sorting, and hierarchy.", critical: true },
      { id: "heuristics_usability", name: "Interaction Design & Nielsen Heuristics", weight: 20, description: "Affordances, system feedback, error prevention, mental models, and Fitts's law.", critical: true },
      { id: "design_systems", name: "Design Systems & Token Architecture", weight: 25, description: "Typography scales, color tokens, semantic spacing systems, and scalable UI libraries.", critical: true },
      { id: "accessibility", name: "WCAG Accessibility (a11y)", weight: 20, description: "Contrast ratios (AA/AAA), screen reader navigation, touch target minimums, and focus indicators.", critical: true },
      { id: "prototyping_handoff", name: "Design Handoff & Edge Cases", weight: 15, description: "Responsive breakpoints, internationalization text expansion, empty states, and developer handoff specs.", critical: false },
    ],
  },
  figma: {
    skillName: "Figma",
    category: "Design/Creative",
    title: "Advanced Figma Component & Variable Architecture",
    description: "Tests mastery of Auto Layout 5.0, component variant matrices, variable modes, and design token pipelines.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "auto_layout", name: "Auto Layout & Responsive Constraints", weight: 25, description: "Nested autolayouts, min/max dimensions, absolute positioning within layouts, and wrap properties.", critical: true },
      { id: "variables_modes", name: "Figma Variables & Theme Modes", weight: 25, description: "Color, number, string, boolean variables, scoping tokens, and multi-mode switching (dark/light).", critical: true },
      { id: "component_variants", name: "Component Sets & Property Architecture", weight: 20, description: "Variant properties, boolean properties, instance swap properties, and component slot patterns.", critical: true },
      { id: "prototyping", name: "Interactive Components & Smart Animate", weight: 15, description: "Stateful prototype components, conditional navigation logic, and scroll position preservation.", critical: false },
      { id: "design_operations", name: "Library Publishing & Token Export", weight: 15, description: "Shared team library management, branching, version reviews, and token handoff workflows.", critical: false },
    ],
  },
  frontend_development: {
    skillName: "Frontend Development",
    category: "Web Development",
    title: "Frontend Engineering & Web Standards Benchmark",
    description: "Evaluates comprehensive client-side engineering: DOM APIs, CSS layouts, state architectures, and Web Vitals.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "dom_modern_js", name: "Modern ECMAScript & DOM APIs", weight: 25, description: "Event bubbling, event delegation, MutationObserver, async event loops, and microtasks.", critical: true },
      { id: "css_layouts", name: "Modern CSS & Responsive Systems", weight: 20, description: "CSS Grid, Flexbox alignment, CSS variables, subgrid, container queries, and specificity rules.", critical: true },
      { id: "state_patterns", name: "Component State & Architecture", weight: 20, description: "Unidirectional data flow, caching boundaries, optimistic UI updates, and immutability.", critical: true },
      { id: "web_vitals", name: "Web Performance & Core Web Vitals", weight: 20, description: "LCP, INP, CLS optimization, critical rendering path, resource hints, and asset compression.", critical: true },
      { id: "security_a11y", name: "Frontend Security & Accessibility", weight: 15, description: "XSS prevention, CSP headers, semantic HTML5, and accessible ARIA attributes.", critical: false },
    ],
  },
  backend_development: {
    skillName: "Backend Development",
    category: "Web Development",
    title: "Backend Systems, APIs & Database Engineering",
    description: "Validates distributed systems principles, relational database tuning, authentication security, and REST/RPC architectures.",
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "api_design", name: "API Design & Protocol Architecture", weight: 25, description: "Idempotency, HTTP status semantics, payload validation, pagination strategies, and versioning.", critical: true },
      { id: "db_optimization", name: "Databases, Indexing & Queries", weight: 25, description: "B-tree indexes, execution query plans (EXPLAIN), connection pooling, transactions, and ACID guarantees.", critical: true },
      { id: "auth_security", name: "Authentication, Authorization & Security", weight: 20, description: "JWT validation, refresh token rotation, CORS configuration, SQL injection mitigation, and rate limiting.", critical: true },
      { id: "concurrency_scaling", name: "Concurrency & Caching Systems", weight: 15, description: "Cache-aside pattern with Redis, race condition handling, mutexes, and distributed locking.", critical: false },
      { id: "observability", name: "Logging, Telemetry & Resilience", weight: 15, description: "Structured logging, circuit breakers, retry backoff strategies, and graceful degradation.", critical: false },
    ],
  },
  full_stack_development: {
    skillName: "Full-Stack Development",
    category: "Web Development",
    title: "End-to-End Full-Stack System Architecture Benchmark",
    description: "Assesses cross-tier engineering: client state, server processing, relational persistence, and production deployment.",
    durationMinutes: 30,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      { id: "frontend_client", name: "Frontend Architecture & Client State", weight: 20, description: "Client data fetching, state hydration, optimistic rendering, and responsive UI.", critical: true },
      { id: "backend_services", name: "Backend Services & API Contracts", weight: 25, description: "Server actions, REST APIs, business validation logic, and middleware enforcement.", critical: true },
      { id: "data_persistence", name: "Database Schema & Query Efficiency", weight: 20, description: "Relational modeling, migrations, foreign key constraints, and N+1 query prevention.", critical: true },
      { id: "auth_security", name: "End-to-End Security & Auth", weight: 20, description: "Session lifecycle, cookie flags (HttpOnly/SameSite), RLS database policies, and input sanitization.", critical: true },
      { id: "devops_deployment", name: "Deployment, CI/CD & Observability", weight: 15, description: "Environment configuration, edge routing, serverless cold starts, and error monitoring.", critical: false },
    ],
  },
};

/**
 * Normalizes a skill name string into a blueprint key
 */
function normalizeKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, "_");
}

/**
 * Retrieves the competency blueprint for any given skill.
 * If the skill is not in the curated dictionary, dynamically synthesizes a
 * standardized, robust 5-competency blueprint tailored to its category.
 */
export function getCompetencyBlueprint(skillName: string, category?: string): SkillBlueprintDefinition {
  const norm = normalizeKey(skillName);

  // Check exact or partial matches in curated registry
  if (SKILL_BLUEPRINTS[norm]) {
    return SKILL_BLUEPRINTS[norm];
  }

  for (const [key, blueprint] of Object.entries(SKILL_BLUEPRINTS)) {
    if (norm.includes(key) || key.includes(norm)) {
      return blueprint;
    }
  }

  // Synthesize dynamic standardized blueprint for custom/long-tail skills
  return {
    skillName,
    category: category || "Technical Competency",
    title: `${skillName} Technical Benchmark`,
    description: `Objective competency assessment evaluating foundational concepts, practical application, debugging, and system architecture for ${skillName}.`,
    durationMinutes: 25,
    passingScore: 80,
    minCriticalScore: 60,
    cooldownHours: 1,
    difficultyDistribution: { foundational: 20, intermediate: 40, advanced: 30, expert: 10 },
    competencies: [
      {
        id: "fundamentals",
        name: "Core Fundamentals & Syntax",
        weight: 20,
        description: `Fundamental mental models, core principles, and baseline mechanics of ${skillName}.`,
        critical: true,
      },
      {
        id: "problem_solving",
        name: "Practical Implementation & Problem Solving",
        weight: 25,
        description: `Applying ${skillName} to implement real-world functional requirements under realistic constraints.`,
        critical: true,
      },
      {
        id: "debugging",
        name: "Debugging & Edge Case Handling",
        weight: 20,
        description: `Identifying root causes of subtle bugs, race conditions, memory issues, and error handling in ${skillName}.`,
        critical: true,
      },
      {
        id: "architecture_patterns",
        name: "Architecture, Patterns & Best Practices",
        weight: 20,
        description: `Modular design, maintainability, scalability, and idiomatic conventions for ${skillName}.`,
        critical: true,
      },
      {
        id: "tooling_ecosystem",
        name: "Tooling, Performance & Ecosystem",
        weight: 15,
        description: `Toolchain workflows, performance profiling, optimization, and package integration with ${skillName}.`,
        critical: false,
      },
    ],
  };
}
