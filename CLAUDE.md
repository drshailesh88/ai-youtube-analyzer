# Claude Code Instructions

## CRITICAL: Read HANDOVER.md First
Before starting ANY work, read `/HANDOVER.md` completely. It contains all architecture decisions, rules, and context from previous sessions.

## Project: YouTube Channel Analysis Tool
- **Port**: 3010 (http://localhost:3010)
- **Current Sprint**: Sprint 2 - Agent Implementation
- **Architecture**: Parallel LLM agents with multi-model strategy

## Quick Reference
- Agent code: `src/lib/agents/`
- Orchestrator: `src/lib/agents/orchestrator.ts`
- Config: `src/lib/agents/config.ts`
- Types: `src/lib/agents/types.ts`

## Rules
1. Use haiku for simple tasks, opus for complex reasoning
2. NEVER commit API keys - pre-commit hook will block
3. Port 3010 (not 3000 or 3005)
4. TaskMaster for task tracking
5. Update HANDOVER.md after significant changes

## Task Master AI Instructions
**Import Task Master's development workflow commands and guidelines, treat as if import is in the main CLAUDE.md file.**
@./.taskmaster/CLAUDE.md
