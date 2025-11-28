# COMPREHENSIVE PROJECT HANDOVER

**Last Updated**: 2025-11-28
**Project**: YouTube Channel Analysis Tool
**Location**: `/Users/shaileshsingh/AI powered youtube analysis`
**Port**: 3010 (http://localhost:3010)

---

## CRITICAL CONTEXT FOR NEW SESSION

Read this entire document before starting any work. This contains all decisions, architecture, and rules agreed upon with the user.

---

## 1. PROJECT OVERVIEW

### What We're Building
An AI-powered YouTube channel analysis tool that:
- Analyzes videos (transcripts + comments + analytics)
- Uses **parallel LLM agents** to avoid token overflow
- Supports **multi-LLM strategy** (free models from different providers)
- Integrates **YouTube Analytics API** (OAuth - user owns channel)
- Has **Firebase history** (ChatGPT-style collapsible sidebar)
- Deploys to **Vercel** for team sharing

### The Core Problem We're Solving
The original app (`youtube-deep-analyzer`) had critical issues:
- **Token overflow**: Single LLM handling transcript (10k-50k tokens) + 500 comments (20k-100k tokens)
- **Result**: Empty outputs, truncated JSON, parse errors
- **Solution**: Parallel agent architecture with multi-LLM strategy

---

## 2. SOURCE ASSETS

| Asset | Location | Use |
|-------|----------|-----|
| youtube-deep-analyzer | GitHub + `/Users/shaileshsingh/Youtube deep analyser/` | Base codebase (copied and enhanced) |
| Python Comment Analyzer | `/Users/shaileshsingh/Automation projects for youtube/` | SKIP - CLI doesn't work |
| youtube-analyzer (GitHub) | `github.com/drshailesh88/youtube-analyzer` | Different project, uses Apify (deprecated) |

**Note**: We use YouTube Data API for comments (not Apify - ran out of free credits).

---

## 3. ARCHITECTURE DECISION: PARALLEL AGENTS

```
Input: Video URL
       │
       ├─────────────────┬─────────────────┐
       ↓                 ↓                 ↓
   [YouTube API]    [Transcript]    [Analytics API]
   Comments + Meta   Fetch           OAuth (owner)
       │                 │                 │
       ↓                 ↓                 ↓
   ┌───────────────────────────────────────────┐
   │         PARALLEL SPECIALIZED AGENTS       │
   │  (Each gets ~5-10k tokens, runs parallel) │
   ├───────────────────────────────────────────┤
   │                                           │
   │  TRANSCRIPT AGENTS (Gemini 2.0 Flash)     │
   │  ├── Hook Agent (first 2 min)             │
   │  ├── Pacing Agent (WPM per section)       │
   │  └── Structure Agent (section breaks)     │
   │                                           │
   │  COMMENT AGENTS (distributed providers)   │
   │  ├── Sentiment Agent (Grok 4.1)           │
   │  ├── Pain Points Agent (GLM 4.5)          │
   │  └── Questions Agent (GPT-OSS)            │
   │                                           │
   │  ANALYTICS AGENTS (if OAuth available)    │
   │  ├── Retention Agent (Grok 4.1)           │
   │  └── Traffic Agent (GLM 4.5)              │
   │                                           │
   └───────────────────────────────────────────┘
                       │
               ┌───────┴───────┐
               │  SYNTHESIZER  │
               │  (Swappable)  │
               │  User picks   │
               │  model in UI  │
               └───────┬───────┘
                       ↓
               Final JSON Output
               (Complete, valid)
```

### Why This Architecture
1. **Each agent**: ~5-10k tokens (well under limits)
2. **Parallel execution**: Faster overall
3. **Focused context**: Better results per agent
4. **Fault tolerant**: One agent fails, others succeed
5. **Multi-provider**: Spreads rate limits across 4 providers

---

## 4. MULTI-LLM STRATEGY (ZERO COST)

### Free Models via OpenRouter

| Model ID | Provider | Context | Used By |
|----------|----------|---------|---------|
| `google/gemini-2.0-flash-exp:free` | Google | **1M** | Transcript agents |
| `x-ai/grok-4.1-fast:free` | xAI | 128K | Sentiment, Retention |
| `z-ai/glm-4.5-air:free` | Zhipu | 32K | Pain Points, Traffic |
| `openai/gpt-oss-20b:free` | OpenAI | 32K | Questions |

### Agent-to-Model Mapping (in `src/lib/agents/config.ts`)

```typescript
const AGENT_MODEL_CONFIG = {
  // Transcript agents → Gemini (1M context)
  hookAgent: 'google/gemini-2.0-flash-exp:free',
  pacingAgent: 'google/gemini-2.0-flash-exp:free',
  structureAgent: 'google/gemini-2.0-flash-exp:free',

  // Comment agents → Distributed
  sentimentAgent: 'x-ai/grok-4.1-fast:free',
  painPointsAgent: 'z-ai/glm-4.5-air:free',
  questionsAgent: 'openai/gpt-oss-20b:free',

  // Analytics agents
  retentionAgent: 'x-ai/grok-4.1-fast:free',
  trafficAgent: 'z-ai/glm-4.5-air:free',

  // Synthesizer → User selectable
  synthesizer: 'USER_SELECTED' // Default: grok-4.1-fast:free
};
```

### Synthesizer Options (UI Dropdown)
- FREE: Gemini Flash, Grok 4.1, GLM 4.5 Air, GPT-OSS
- PAID: Claude Sonnet 4, GPT-4o, Gemini 2.5 Pro

---

## 5. YOUTUBE ANALYTICS API (OAuth)

User owns the channel → can access private analytics via OAuth 2.0.

### Scopes Required
```
https://www.googleapis.com/auth/youtube.readonly
https://www.googleapis.com/auth/yt-analytics.readonly
```

### Data Available
- Audience retention curves (drop-off points)
- Watch time
- Traffic sources
- Demographics (age, gender, country)
- Subscriber growth
- Revenue (if monetized)

### OAuth Flow (to implement in Sprint 3)
1. `/api/auth/youtube` → Redirect to Google consent
2. `/api/auth/youtube/callback` → Store refresh_token in Firebase
3. `/api/analytics/[videoId]` → Fetch private analytics

---

## 6. RULES AND CONSTRAINTS

### User Requirements (MUST FOLLOW)
1. **Sterile virtual environment**: No conflicts with other projects
2. **Handover file**: This document for session continuity
3. **Strict version control**: .gitignore for sensitive files
4. **NO API key exposure**: Never commit keys, use .env.local
5. **Context efficiency**: Use haiku agents for simple tasks, opus for complex
6. **Multi-agent workflow**: Works with Codex, Cursor, Claude Code
7. **TaskMaster integration**: Shared context between agents

### Agent Usage Guidelines
| Task Type | Agent Model | Rationale |
|-----------|-------------|-----------|
| File exploration | Haiku | Fast, cheap |
| Simple edits | Haiku | Doesn't need reasoning |
| Architecture decisions | Opus | Complex reasoning |
| Complex debugging | Opus/Sonnet | Needs deep analysis |
| Test writing | Sonnet | Moderate complexity |
| Documentation | Haiku | Straightforward |

### Port Configuration
- **This project**: Port 3010 (http://localhost:3010)
- Original youtube-deep-analyzer: Port 3005
- Other projects on 3000

---

## 7. PROJECT STRUCTURE

```
/Users/shaileshsingh/AI powered youtube analysis/
├── .env.example              # Template (no real keys)
├── .env.local               # Real keys (NEVER COMMIT)
├── .gitignore               # Strict security patterns
├── .nvmrc                   # Node 18.20.8
├── HANDOVER.md              # THIS FILE
├── package.json             # Port 3010, v3.0.0
├── scripts/
│   └── pre-commit           # API key leak detection hook
├── .taskmaster/
│   ├── config.json          # TaskMaster config
│   ├── docs/
│   │   └── prd.txt          # Product requirements
│   └── tasks/               # Task tracking
├── .mcp.json                # MCP config for Claude
├── .cursor/mcp.json         # MCP config for Cursor
├── .windsurf/mcp.json       # MCP config for Windsurf
├── CLAUDE.md                # Claude Code instructions
└── src/
    ├── app/
    │   ├── page.tsx         # Main UI
    │   └── api/
    │       ├── scrape/      # YouTube Data API
    │       ├── transcript/  # 3-tier transcript fetch
    │       ├── analyze/     # LLM analysis (TO BE REFACTORED)
    │       └── history/     # Firebase CRUD
    ├── components/
    │   ├── HistoryPanel.tsx # ChatGPT-style sidebar
    │   ├── ResultsDisplay.tsx
    │   └── ...
    └── lib/
        ├── agents/          # NEW - Parallel agent system
        │   ├── config.ts    # Agent-to-model mapping
        │   ├── types.ts     # Type definitions
        │   ├── orchestrator.ts # Parallel execution
        │   ├── index.ts     # Exports
        │   ├── transcript/  # Hook, Pacing, Structure agents
        │   ├── comments/    # Sentiment, Pain Points, Questions
        │   └── analytics/   # Retention, Traffic agents
        ├── prompts.ts       # LLM prompts (existing)
        ├── types.ts         # App types (existing, 968 lines)
        ├── utils.ts         # Utilities
        ├── firebase.ts      # Firebase config
        └── transcript.ts    # 3-tier transcript fetching
```

---

## 8. IMPLEMENTATION STATUS

### Sprint 1: Foundation (COMPLETED)
- [x] Copy youtube-deep-analyzer to new location
- [x] Strict .gitignore + .env.example
- [x] HANDOVER.md template
- [x] .nvmrc (Node 18.20.8)
- [x] TaskMaster initialized with PRD
- [x] Agent architecture scaffolding (`src/lib/agents/`)
- [x] Multi-LLM config (`config.ts`, `types.ts`, `orchestrator.ts`)
- [x] Build verified (npm run build passes)
- [x] Pre-commit hook for API key detection

### Sprint 2: Agent Implementation (NEXT)
- [ ] Integrate orchestrator with `/api/analyze` route
- [ ] Implement all transcript agents (hook, pacing, structure)
- [ ] Implement all comment agents (sentiment, pain points, questions)
- [ ] Add synthesizer with model selector UI
- [ ] Add AgentStatus.tsx component (show which agent is running)
- [ ] Test with real videos - verify no more JSON errors

### Sprint 3: YouTube Analytics & OAuth
- [ ] Set up Google OAuth for channel owner
- [ ] Implement `/api/auth/youtube` flow
- [ ] Create analytics data fetchers
- [ ] Implement retention/traffic agents
- [ ] Add analytics visualizations

### Sprint 4: Channel-Level Analysis
- [ ] Channel URL input (alongside video URL)
- [ ] `/api/channel` endpoint
- [ ] Aggregate metrics across 50 videos
- [ ] Competitor comparison (multi-channel)

### Sprint 5: Polish & Export
- [ ] Content calendar generation
- [ ] Export formats (Notion, CSV, PDF)
- [ ] Mobile optimization
- [ ] Rate limiting UI

---

## 9. KEY FILES TO READ

Before making changes, read these files:

| File | Why |
|------|-----|
| `src/lib/agents/orchestrator.ts` | Core parallel execution logic |
| `src/lib/agents/config.ts` | Agent-to-model mapping |
| `src/lib/agents/types.ts` | All type definitions for agents |
| `src/app/api/analyze/route.ts` | Current analyze endpoint (to refactor) |
| `src/lib/types.ts` | Existing types (968 lines) |
| `src/lib/prompts.ts` | Existing prompt templates |

---

## 10. ENVIRONMENT SETUP

### Quick Start
```bash
cd "/Users/shaileshsingh/AI powered youtube analysis"
npm install
cp .env.example .env.local  # Then fill in real keys
npm run dev
# Opens at http://localhost:3010
```

### Required API Keys (in .env.local)
```env
YOUTUBE_DATA_API_KEY=xxx        # YouTube Data API v3
OPENROUTER_API_KEY=xxx          # For LLM access (free models)
NEXT_PUBLIC_FIREBASE_*          # Firebase config (6 values)
```

### Optional API Keys
```env
GOOGLE_CLIENT_ID=xxx            # YouTube Analytics OAuth
GOOGLE_CLIENT_SECRET=xxx
SUPADATA_API_KEY=xxx            # Transcript fallback tier 2
GOOGLE_API_KEY=xxx              # Transcript fallback tier 3
```

---

## 11. COMMANDS

```bash
# Development
npm run dev           # Start on port 3010
npm run build         # Production build
npm run lint          # ESLint
npm run typecheck     # TypeScript check

# TaskMaster
task-master list      # Show all tasks
task-master next      # Get next task
task-master show <id> # View task details

# Git
git status            # Check changes
git add . && git commit -m "message"  # Pre-commit hook will scan for keys
```

---

## 12. SUCCESS CRITERIA

### Must Have (Sprint 1-2)
1. **No more JSON errors** - Parallel agents fix token overflow
2. **No more empty/truncated outputs** - Each agent under limits
3. **Multi-LLM working** - All 4 free models functional
4. **Synthesizer swappable** - UI dropdown to change model
5. **Agent status visible** - Users see which agent is running

### Should Have (Sprint 3-4)
6. YouTube Analytics integration (OAuth working)
7. Retention curves with drop-off analysis
8. Channel-level analysis
9. Competitor comparison

### Nice to Have (Sprint 5)
10. Content calendar export
11. Mobile responsive
12. Rate limit warnings

---

## 13. KNOWN ISSUES / GOTCHAS

1. **Port conflicts**: Original app on 3005, this project on 3010
2. **node_modules**: Don't copy, always `npm install` fresh
3. **TaskMaster**: Initialized with `--yes --no-aliases` for non-interactive
4. **.env.local**: Already copied from source (has real keys)
5. **Pre-commit hook**: Installed at `.git/hooks/pre-commit`

---

## 14. PLAN FILE

Full detailed plan at: `/Users/shaileshsingh/.claude/plans/temporal-singing-dongarra.md`

---

## 15. CONTACT / RESOURCES

- **User**: Dr. Shailesh Singh (cardiologist/content creator)
- **Channel**: User owns the YouTube channel (can use Analytics API)
- **Source Repo**: https://github.com/drshailesh88/youtube-deep-analyzer
- **PRD**: `.taskmaster/docs/prd.txt`

---

## 16. NEXT SESSION CHECKLIST

When starting a new session:

1. Read this HANDOVER.md completely
2. Check `task-master next` for current task
3. Verify `.env.local` exists with keys
4. Run `npm run build` to verify project state
5. Continue with Sprint 2 tasks

---

**END OF HANDOVER DOCUMENT**
