/**
 * Agents Module
 *
 * Exports all agent-related functionality for the parallel analysis system.
 */

// Configuration
export type { AgentType, AgentModelConfig } from './config';
export {
  FREE_MODELS,
  AGENT_MODEL_CONFIG,
  SYNTHESIZER_OPTIONS,
  getAgentConfig,
  getAllAgentTypes,
} from './config';

// Types
export type {
  AgentResult,
  AgentProgress,
  AgentStatus,
  HookAnalysisInput,
  HookAnalysisResult,
  PacingAnalysisInput,
  PacingAnalysisResult,
  StructureAnalysisInput,
  StructureAnalysisResult,
  SentimentAnalysisInput,
  SentimentAnalysisResult,
  PainPointsInput,
  PainPointsResult,
  QuestionsAnalysisInput,
  QuestionsAnalysisResult,
  RetentionAnalysisInput,
  RetentionAnalysisResult,
  TrafficAnalysisInput,
  TrafficAnalysisResult,
  SynthesizerInput,
  SynthesizerResult,
  OrchestratorInput,
  OrchestratorResult,
  // Channel-level types (Sprint 4)
  VideoAnalysisSummary,
  ChannelTrendsInput,
  ChannelTrendsAgentResult,
  ContentStrategyInput,
  ContentStrategyAgentResult,
  ChannelSynthesizerInput,
  ChannelSynthesizerResult,
  ChannelOrchestratorInput,
  ChannelOrchestratorResult,
} from './types';

// Orchestrator
export {
  runAnalysis,
  getAgentConfigSummary,
  // Channel-level analysis (Sprint 4)
  runChannelAnalysis,
  runLightweightVideoAnalysis,
} from './orchestrator';
