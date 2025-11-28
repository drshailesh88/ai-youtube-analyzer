# COMPREHENSIVE PROJECT HANDOVER

**Last Updated**: 2025-11-28
**Project**: YouTube Channel Analysis Tool
**Location**: `/Users/shaileshsingh/AI powered youtube analysis`
**Port**: 3010 (http://localhost:3010)
**Current Sprint**: Sprint 4 - Channel-Level Analysis (Sprint 3 Complete)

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

## 2. CURRENT STATE (Sprint 3 Complete - Ready for Sprint 4)

### Git History
```
c6f72f4 feat: Sprint 3 - YouTube Analytics & OAuth Integration
ea63180 feat: Sprint 2 complete - Agent Pipeline & UI Integration
c51605b feat: Sprint 1 complete - Foundation & Agent Architecture
```

### What's Working NOW
1. **8 Agents Running in Parallel**: hook, pacing, structure, sentiment, painPoints, questions + retention, traffic (when Analytics connected)
2. **AgentStatus.tsx**: Visual component showing agent pipeline during analysis
3. **Model Selector**: User can pick synthesizer model (free/paid dropdown)
4. **LoadingState Integration**: Shows agent grid when analyzing
5. **Clean API Route**: Legacy code removed, only orchestrator-based flow
6. **YouTube OAuth Flow**: `/api/auth/youtube/*` routes implemented
7. **Analytics Data Fetchers**: `/api/analytics/retention/[videoId]` and `/api/analytics/traffic/[videoId]`
8. **Connect Analytics UI**: Button in main form to connect/disconnect YouTube Analytics
9. **Token Management**: Firebase stores refresh_token, auto-refresh on expiry
10. **Build Passing**: `npm run build` completes successfully

### What's NOT Done Yet
1. **Real-Time Agent Progress**: Current UI shows static grid (no server→client streaming)
2. **Channel-Level Analysis**: Single video only
3. **Retention Chart Visualization**: Data available, chart component not built
4. **Traffic Sources Component**: Data available, visualization not built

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
   │  ├── Hook Agent (first 2 min) ✅          │
   │  ├── Pacing Agent (WPM per section) ✅    │
   │  └── Structure Agent (section breaks) ✅  │
   │                                           │
   │  COMMENT AGENTS (distributed providers)   │
   │  ├── Sentiment Agent (Grok 4.1) ✅        │
   │  ├── Pain Points Agent (GLM 4.5) ✅       │
   │  └── Questions Agent (GPT-OSS) ✅         │
   │                                           │
   │  ANALYTICS AGENTS (OAuth required)         │
   │  ├── Retention Agent (Grok 4.1) ✅        │
   │  └── Traffic Agent (GLM 4.5) ✅           │
   │                                           │
   └───────────────────────────────────────────┘
                       │
               ┌───────┴───────┐
               │  SYNTHESIZER  │
               │  (Swappable)  │
               │  User picks   │ ✅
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
  hook: 'google/gemini-2.0-flash-exp:free',
  pacing: 'google/gemini-2.0-flash-exp:free',
  structure: 'google/gemini-2.0-flash-exp:free',

  // Comment agents → Distributed
  sentiment: 'x-ai/grok-4.1-fast:free',
  painPoints: 'z-ai/glm-4.5-air:free',
  questions: 'openai/gpt-oss-20b:free',

  // Analytics agents (Sprint 3)
  retention: 'x-ai/grok-4.1-fast:free',
  traffic: 'z-ai/glm-4.5-air:free',

  // Synthesizer → User selectable
  synthesizer: 'USER_SELECTED' // Default: grok-4.1-fast:free
};
```

### Synthesizer Options (UI Dropdown)
- FREE: Gemini Flash, Grok 4.1, GLM 4.5 Air, GPT-OSS
- PAID: Claude Sonnet 4, GPT-4o, Gemini 2.5 Pro

---

## 5. SPRINT 3: YOUTUBE ANALYTICS & OAUTH

### Goal
Enable channel owners to access their private YouTube Analytics data (retention curves, traffic sources, demographics).

### Prerequisites
- User owns the YouTube channel being analyzed
- Google Cloud Console project with YouTube Analytics API enabled
- OAuth 2.0 credentials (web application type)

### Scopes Required
```
https://www.googleapis.com/auth/youtube.readonly
https://www.googleapis.com/auth/yt-analytics.readonly
```

### Data Available via Analytics API
- **Audience retention curves** (drop-off points per second)
- **Watch time** (total, average)
- **Traffic sources** (search, suggested, external, etc.)
- **Demographics** (age, gender, country)
- **Subscriber growth** (gained/lost per video)
- **Revenue** (if monetized)

### Implementation Plan

#### Task 1: Google OAuth Setup
1. Create `/api/auth/youtube/route.ts` - Redirect to Google consent screen
2. Create `/api/auth/youtube/callback/route.ts` - Handle OAuth callback
3. Store `refresh_token` in Firebase (per user or single user mode)

#### Task 2: Analytics Data Fetchers
1. Create `/api/analytics/retention/[videoId]/route.ts`
2. Create `/api/analytics/traffic/[videoId]/route.ts`
3. Use googleapis npm package for YouTube Analytics API

#### Task 3: Analytics Agents
1. Implement `buildRetentionPrompt()` in orchestrator.ts
2. Implement `buildTrafficPrompt()` in orchestrator.ts
3. Wire analytics agents into `runAnalysis()` when `includeAnalytics: true`

#### Task 4: UI Integration
1. Add "Connect YouTube Analytics" button (triggers OAuth)
2. Show analytics toggle (enabled only after OAuth)
3. Add retention chart component (visualize drop-off points)
4. Add traffic sources breakdown component

### OAuth Flow Diagram
```
User clicks "Connect Analytics"
       │
       ↓
/api/auth/youtube (redirect)
       │
       ↓
Google Consent Screen
       │
       ↓
/api/auth/youtube/callback
       │
       ├── Store refresh_token in Firebase
       ├── Set cookie/session for auth state
       └── Redirect back to app
       │
       ↓
App shows "Analytics Connected" ✓
       │
       ↓
Analysis includes retention/traffic agents
```

---

## 6. PROJECT STRUCTURE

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
    │   ├── page.tsx         # Main UI (updated Sprint 2)
    │   └── api/
    │       ├── scrape/      # YouTube Data API
    │       ├── transcript/  # 3-tier transcript fetch
    │       ├── analyze/     # Orchestrator-based (cleaned up Sprint 2)
    │       ├── history/     # Firebase CRUD
    │       ├── auth/        # ✅ Sprint 3: OAuth routes
    │       │   └── youtube/ # Google OAuth for Analytics
    │       │       ├── route.ts      # OAuth initiation
    │       │       ├── callback/     # OAuth callback handler
    │       │       ├── status/       # Check connection status
    │       │       └── disconnect/   # Remove stored tokens
    │       └── analytics/   # ✅ Sprint 3: Analytics fetchers
    │           ├── retention/[videoId]/ # Audience retention data
    │           └── traffic/[videoId]/   # Traffic sources data
    ├── components/
    │   ├── AgentStatus.tsx  # NEW Sprint 2: Agent pipeline visualization
    │   ├── HistoryPanel.tsx # ChatGPT-style sidebar
    │   ├── LoadingState.tsx # Updated Sprint 2: Shows AgentStatus
    │   ├── ResultsDisplay.tsx
    │   └── ...
    └── lib/
        ├── agents/          # Parallel agent system
        │   ├── config.ts    # Agent-to-model mapping
        │   ├── types.ts     # Type definitions
        │   ├── orchestrator.ts # Parallel execution (updated Sprint 2)
        │   └── index.ts     # Exports
        ├── prompts.ts       # LLM prompts (existing)
        ├── types.ts         # App types
        ├── utils.ts         # Utilities
        ├── firebase.ts      # Firebase config
        └── transcript.ts    # 3-tier transcript fetching
```

---

## 7. IMPLEMENTATION STATUS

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

### Sprint 2: Agent Implementation (COMPLETED)
- [x] Integrate orchestrator with `/api/analyze` route
- [x] Implement all transcript agents (hook, pacing, structure)
- [x] Implement all comment agents (sentiment, pain points, questions)
- [x] Add synthesizer with model selector UI
- [x] Add AgentStatus.tsx component (shows agent pipeline)
- [x] Clean up legacy code in /api/analyze/route.ts
- [x] Integrate AgentStatus into LoadingState
- [x] Type fixes (hook type mapping, KnowledgeGap array)
- [x] Build verified

### Sprint 3: YouTube Analytics & OAuth (IN PROGRESS)
- [x] Set up Google OAuth for channel owner
- [x] Create `/api/auth/youtube` flow (initiation + redirect)
- [x] Create `/api/auth/youtube/callback` handler
- [x] Store refresh_token in Firebase (`youtube_tokens` collection)
- [x] Create `/api/analytics/retention/[videoId]` endpoint
- [x] Create `/api/analytics/traffic/[videoId]` endpoint
- [x] Implement retention agent (buildRetentionPrompt)
- [x] Implement traffic agent (buildTrafficPrompt)
- [x] Wire analytics agents into orchestrator (runAnalysis accepts analyticsData)
- [x] Add "Connect Analytics" button to UI
- [x] Create `/api/auth/youtube/status` endpoint
- [x] Create `/api/auth/youtube/disconnect` endpoint
- [x] Update page.tsx with analytics toggle
- [x] Update analyze route to accept analytics data
- [x] Build verified
- [ ] Add retention chart visualization (data ready, UI component pending)
- [ ] Add traffic sources component (data ready, UI component pending)
- [ ] Test end-to-end with real channel (requires Google OAuth credentials)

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

## 8. KEY FILES TO READ

Before starting Sprint 4 (Channel-Level Analysis), read these files:

| File | Why |
|------|-----|
| `src/lib/agents/orchestrator.ts` | Current parallel agent system - may need channel-level aggregation |
| `src/app/api/scrape/route.ts` | YouTube Data API - add channel endpoint pattern |
| `src/app/api/analyze/route.ts` | Entry point - add channel analysis mode |
| `src/app/page.tsx` | UI - add channel URL input option |
| `src/lib/types.ts` | Add ChannelAnalysisResult types |

### Files Added in Sprint 3 (Reference)
| File | Purpose |
|------|---------|
| `src/app/api/auth/youtube/route.ts` | OAuth initiation |
| `src/app/api/auth/youtube/callback/route.ts` | OAuth callback + token storage |
| `src/app/api/auth/youtube/status/route.ts` | Check if connected |
| `src/app/api/auth/youtube/disconnect/route.ts` | Remove tokens |
| `src/app/api/analytics/retention/[videoId]/route.ts` | Fetch retention curve |
| `src/app/api/analytics/traffic/[videoId]/route.ts` | Fetch traffic sources |
| `src/lib/firebase.ts` | Updated with token management functions |

---

## 9. ENVIRONMENT SETUP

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

### Sprint 3 API Keys (add these)
```env
GOOGLE_CLIENT_ID=xxx            # OAuth 2.0 Client ID
GOOGLE_CLIENT_SECRET=xxx        # OAuth 2.0 Client Secret
GOOGLE_REDIRECT_URI=http://localhost:3010/api/auth/youtube/callback
```

### Optional API Keys
```env
SUPADATA_API_KEY=xxx            # Transcript fallback tier 2
GOOGLE_API_KEY=xxx              # Transcript fallback tier 3
```

---

## 10. COMMANDS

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
git log --oneline -5  # Recent commits
git add . && git commit -m "message"  # Pre-commit hook will scan for keys
```

---

## 11. SUCCESS CRITERIA

### Must Have (Sprint 1-2) ✅ DONE
1. **No more JSON errors** - Parallel agents fix token overflow ✅
2. **No more empty/truncated outputs** - Each agent under limits ✅
3. **Multi-LLM working** - All 4 free models functional ✅
4. **Synthesizer swappable** - UI dropdown to change model ✅
5. **Agent status visible** - Users see which agent is running ✅

### Should Have (Sprint 3-4) ⏳ IN PROGRESS
6. YouTube Analytics integration (OAuth working)
7. Retention curves with drop-off analysis
8. Channel-level analysis
9. Competitor comparison

### Nice to Have (Sprint 5)
10. Content calendar export
11. Mobile responsive
12. Rate limit warnings

---

## 12. KNOWN ISSUES / GOTCHAS

1. **Port conflicts**: Original app on 3005, this project on 3010
2. **node_modules**: Don't copy, always `npm install` fresh
3. **TaskMaster**: Initialized with `--yes --no-aliases` for non-interactive
4. **.env.local**: Already has real keys (never commit)
5. **Pre-commit hook**: Installed at `.git/hooks/pre-commit`
6. **Type mappings**: Agent types differ from legacy types (see mapHookNew in route.ts)
7. **Firebase permissions**: youtube_tokens collection needs Firestore rules if deploying
8. **No git remote**: Local repo only - no remote configured yet

---

## 13. SPRINT 4 NEXT SESSION CHECKLIST

When starting Sprint 4 (Channel-Level Analysis):

1. **Read this HANDOVER.md completely**
2. **Verify environment**:
   ```bash
   cd "/Users/shaileshsingh/AI powered youtube analysis"
   npm run build  # Should pass
   git log --oneline -5  # Should show Sprint 1, 2, 3 commits
   ```
3. **Understand current architecture**:
   - Single video analysis flow works
   - 8 agents available (6 base + 2 analytics when OAuth connected)
   - OAuth flow ready but untested (needs real Google credentials)

4. **Sprint 4 Tasks**:
   - Add channel URL input alongside video URL
   - Create `/api/channel/route.ts` - fetch channel videos
   - Create `/api/channel/[channelId]/videos/route.ts` - list recent videos
   - Add `ChannelAnalysisResult` type
   - Aggregate metrics across multiple videos (e.g., 50 most recent)
   - Create ChannelResults component for visualization

5. **Key API endpoints needed**:
   - YouTube Data API: `channels.list` (get channel ID from URL)
   - YouTube Data API: `search.list` (list videos by channel)
   - Batch analysis: Run orchestrator on multiple videos

6. **Architecture consideration**:
   - Option A: Analyze each video individually, then aggregate
   - Option B: Create channel-specific agents that work on aggregated data
   - Recommend Option A for reusability

---

## 14. CONTACT / RESOURCES

- **User**: Dr. Shailesh Singh (cardiologist/content creator)
- **Channel**: User owns the YouTube channel (can use Analytics API)
- **Source Repo**: https://github.com/drshailesh88/youtube-deep-analyzer
- **PRD**: `.taskmaster/docs/prd.txt`

### Useful Links
- [YouTube Analytics API Docs](https://developers.google.com/youtube/analytics)
- [YouTube Data API - Channels](https://developers.google.com/youtube/v3/docs/channels)
- [YouTube Data API - Search](https://developers.google.com/youtube/v3/docs/search/list)
- [Google OAuth 2.0 for Web](https://developers.google.com/identity/protocols/oauth2/web-server)

---

## 15. AGENT PIPELINE REFERENCE

### All Agents (Sprint 1-3 Complete)

| Agent | Model | Input | Output | Status |
|-------|-------|-------|--------|--------|
| hook | Gemini Flash | First 2min transcript | HookAnalysisResult | ✅ |
| pacing | Gemini Flash | Transcript sections | PacingAnalysisResult | ✅ |
| structure | Gemini Flash | Full transcript | StructureAnalysisResult | ✅ |
| sentiment | Grok 4.1 | Top 100 comments | SentimentAnalysisResult | ✅ |
| painPoints | GLM 4.5 | Top 150 comments | PainPointsResult | ✅ |
| questions | GPT-OSS | Top 120 comments | QuestionsAnalysisResult | ✅ |
| retention | Grok 4.1 | Retention data (OAuth) | RetentionAnalysisResult | ✅ |
| traffic | GLM 4.5 | Traffic sources (OAuth) | TrafficAnalysisResult | ✅ |
| synthesizer | User-selected | All agent outputs | SynthesizerResult | ✅ |

### Sprint 4: Channel-Level Agents (Planned)

| Agent | Model | Input | Output |
|-------|-------|-------|--------|
| channelTrends | TBD | Aggregated video metrics | ChannelTrendsResult |
| contentStrategy | TBD | All video analyses | ContentStrategyResult |
| competitorCompare | TBD | Multiple channel data | CompetitorAnalysisResult |

---

## 16. QUICK REFERENCE

### Start Dev Server
```bash
cd "/Users/shaileshsingh/AI powered youtube analysis"
npm run dev
# http://localhost:3010
```

### Run Build
```bash
npm run build
```

### Check Status
```bash
git log --oneline -5
git status
```

### Key Directories
```
src/app/api/          # API routes
src/lib/agents/       # Agent system
src/components/       # React components
src/lib/firebase.ts   # Firebase + OAuth token management
```

---

**END OF HANDOVER DOCUMENT**

*Last commit: c6f72f4 - Sprint 3 complete*
