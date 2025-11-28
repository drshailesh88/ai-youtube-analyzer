/**
 * Agent Configuration - Multi-LLM Strategy
 *
 * Maps each specialized agent to a specific free LLM model.
 * This spreads rate limits across providers and matches model
 * strengths to task requirements.
 */

export type AgentType =
  | 'hook'
  | 'pacing'
  | 'structure'
  | 'sentiment'
  | 'painPoints'
  | 'questions'
  | 'retention'
  | 'traffic'
  | 'synthesizer'
  // Channel-level agents (Sprint 4)
  | 'channelTrends'
  | 'contentStrategy'
  | 'channelSynthesizer';

export interface AgentModelConfig {
  model: string;
  provider: string;
  maxTokens: number;
  temperature: number;
  description: string;
}

// Free models available via OpenRouter
export const FREE_MODELS = {
  GEMINI_FLASH: 'google/gemini-2.0-flash-exp:free',
  GROK_FAST: 'x-ai/grok-4.1-fast:free',
  GLM_AIR: 'z-ai/glm-4.5-air:free',
  GPT_OSS: 'openai/gpt-oss-20b:free',
} as const;

// Agent-to-model mapping
// Transcript agents → Gemini (1M context for full transcripts)
// Comment agents → Distributed across providers (spread rate limits)
// Analytics agents → Mix of Grok and GLM
export const AGENT_MODEL_CONFIG: Record<AgentType, AgentModelConfig> = {
  // Transcript agents - use Gemini for massive context
  hook: {
    model: process.env.AGENT_MODEL_HOOK || FREE_MODELS.GEMINI_FLASH,
    provider: 'Google',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Analyzes first 2 minutes of transcript for hook effectiveness',
  },
  pacing: {
    model: process.env.AGENT_MODEL_PACING || FREE_MODELS.GEMINI_FLASH,
    provider: 'Google',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Analyzes words-per-minute and pacing throughout video',
  },
  structure: {
    model: process.env.AGENT_MODEL_STRUCTURE || FREE_MODELS.GEMINI_FLASH,
    provider: 'Google',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Breaks down video into logical sections',
  },

  // Comment agents - distribute across providers
  sentiment: {
    model: process.env.AGENT_MODEL_SENTIMENT || FREE_MODELS.GROK_FAST,
    provider: 'xAI',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Analyzes overall sentiment from top comments',
  },
  painPoints: {
    model: process.env.AGENT_MODEL_PAIN_POINTS || FREE_MODELS.GLM_AIR,
    provider: 'Zhipu',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Extracts viewer frustrations and problems',
  },
  questions: {
    model: process.env.AGENT_MODEL_QUESTIONS || FREE_MODELS.GPT_OSS,
    provider: 'OpenAI',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Extracts questions from viewer comments',
  },

  // Analytics agents
  retention: {
    model: process.env.AGENT_MODEL_RETENTION || FREE_MODELS.GROK_FAST,
    provider: 'xAI',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Analyzes audience retention and drop-off points',
  },
  traffic: {
    model: process.env.AGENT_MODEL_TRAFFIC || FREE_MODELS.GLM_AIR,
    provider: 'Zhipu',
    maxTokens: 4000,
    temperature: 0.3,
    description: 'Analyzes traffic sources and discovery patterns',
  },

  // Synthesizer - user selectable (default to Grok)
  synthesizer: {
    model: process.env.DEFAULT_SYNTHESIZER_MODEL || FREE_MODELS.GROK_FAST,
    provider: 'xAI',
    maxTokens: 8000,
    temperature: 0.5,
    description: 'Combines all agent outputs into final analysis',
  },

  // Channel-level agents (Sprint 4)
  channelTrends: {
    model: process.env.AGENT_MODEL_CHANNEL_TRENDS || FREE_MODELS.GEMINI_FLASH,
    provider: 'Google',
    maxTokens: 6000,
    temperature: 0.3,
    description: 'Analyzes trends across multiple videos in a channel',
  },
  contentStrategy: {
    model: process.env.AGENT_MODEL_CONTENT_STRATEGY || FREE_MODELS.GROK_FAST,
    provider: 'xAI',
    maxTokens: 6000,
    temperature: 0.4,
    description: 'Generates content strategy insights from channel analysis',
  },
  channelSynthesizer: {
    model: process.env.DEFAULT_CHANNEL_SYNTHESIZER_MODEL || FREE_MODELS.GROK_FAST,
    provider: 'xAI',
    maxTokens: 8000,
    temperature: 0.5,
    description: 'Synthesizes channel-level analysis into actionable recommendations',
  },
};

// Models available for synthesizer dropdown
export const SYNTHESIZER_OPTIONS = [
  // Free tier
  {
    id: FREE_MODELS.GEMINI_FLASH,
    label: 'Gemini Flash (Free)',
    tier: 'free' as const,
    context: '1M tokens',
  },
  {
    id: FREE_MODELS.GROK_FAST,
    label: 'Grok 4.1 Fast (Free)',
    tier: 'free' as const,
    context: '128K tokens',
  },
  {
    id: FREE_MODELS.GLM_AIR,
    label: 'GLM 4.5 Air (Free)',
    tier: 'free' as const,
    context: '32K tokens',
  },
  {
    id: FREE_MODELS.GPT_OSS,
    label: 'GPT-OSS 20B (Free)',
    tier: 'free' as const,
    context: '32K tokens',
  },

  // Paid tier (for better quality when needed)
  {
    id: 'anthropic/claude-sonnet-4',
    label: 'Claude Sonnet 4 (Paid)',
    tier: 'paid' as const,
    context: '200K tokens',
  },
  {
    id: 'openai/gpt-4o',
    label: 'GPT-4o (Paid)',
    tier: 'paid' as const,
    context: '128K tokens',
  },
  {
    id: 'google/gemini-2.5-pro',
    label: 'Gemini 2.5 Pro (Paid)',
    tier: 'paid' as const,
    context: '1M tokens',
  },
];

// Get config for a specific agent
export function getAgentConfig(agentType: AgentType): AgentModelConfig {
  return AGENT_MODEL_CONFIG[agentType];
}

// Get all agent types
export function getAllAgentTypes(): AgentType[] {
  return Object.keys(AGENT_MODEL_CONFIG) as AgentType[];
}
