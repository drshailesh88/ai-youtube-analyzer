/**
 * Agent Type Definitions
 *
 * Defines the input/output types for each specialized agent.
 * Each agent has focused input and structured output.
 */

import { AgentType } from './config';

// ===========================================
// Common Types
// ===========================================

export interface AgentResult<T> {
  success: boolean;
  agentType: AgentType;
  model: string;
  data?: T;
  error?: string;
  executionTimeMs: number;
}

export type AgentStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface AgentProgress {
  agentType: AgentType;
  status: AgentStatus;
  progress?: number; // 0-100
  message?: string;
}

// ===========================================
// Transcript Agent Types
// ===========================================

export interface HookAnalysisInput {
  transcript: string; // First 2 minutes only
  videoTitle: string;
  videoDuration: string;
}

export interface HookAnalysisResult {
  hookType:
    | 'curiosity'
    | 'pain-agitation'
    | 'promise'
    | 'story'
    | 'question'
    | 'statistic'
    | 'controversy'
    | 'unknown';
  hookStrength: number; // 1-10
  hookTranscript: string; // Exact hook text
  timeToHook: number; // Seconds until main message
  effectiveness: 'strong' | 'moderate' | 'weak';
  attentionGrabScore: number; // 1-10
  clarityScore: number; // 1-10
  curiosityScore: number; // 1-10
  improvements: string[];
}

export interface PacingAnalysisInput {
  transcriptSections: {
    startTime: number;
    endTime: number;
    text: string;
  }[];
  totalDuration: number;
}

export interface PacingAnalysisResult {
  overallPace: 'too-fast' | 'optimal' | 'too-slow' | 'inconsistent';
  averageWPM: number;
  sections: {
    timeRange: string;
    wpm: number;
    pace: 'fast' | 'optimal' | 'slow';
    issue?: string;
  }[];
  fastSections: string[];
  slowSections: string[];
  recommendations: string[];
}

export interface StructureAnalysisInput {
  fullTranscript: string;
  videoDuration: string;
  videoTitle: string;
}

export interface StructureAnalysisResult {
  totalSections: number;
  sections: {
    name: string;
    purpose: string;
    timeRange: string;
    effectiveness: 'strong' | 'moderate' | 'weak';
    keyPoints: string[];
  }[];
  structureScore: number; // 1-10
  flowScore: number; // 1-10
  transitionQuality: 'smooth' | 'adequate' | 'choppy';
  logicalGaps: string[];
  redundancies: string[];
  recommendations: string[];
}

// ===========================================
// Comment Agent Types
// ===========================================

export interface SentimentAnalysisInput {
  comments: {
    text: string;
    likes: number;
    isTopComment: boolean;
  }[];
  videoTitle: string;
}

export interface SentimentAnalysisResult {
  overallSentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  sentimentBreakdown: {
    positive: number; // percentage
    negative: number;
    neutral: number;
  };
  emotionalTone: string;
  topPositiveThemes: string[];
  topNegativeThemes: string[];
  sentimentDrivers: {
    positive: string[];
    negative: string[];
  };
  audienceMood: string;
}

export interface PainPointsInput {
  comments: {
    text: string;
    likes: number;
  }[];
  videoTitle: string;
}

export interface PainPointsResult {
  painPoints: {
    issue: string;
    frequency: number; // How many comments mention this
    intensity: 'high' | 'medium' | 'low';
    exampleComments: string[];
    contentOpportunity: string;
  }[];
  topFrustrations: string[];
  unmetNeeds: string[];
  contentGaps: string[];
}

export interface QuestionsAnalysisInput {
  comments: {
    text: string;
    likes: number;
  }[];
  videoTitle: string;
}

export interface QuestionsAnalysisResult {
  questions: {
    question: string;
    frequency: number;
    urgency: 'high' | 'medium' | 'low';
    answered: boolean; // If video seems to address it
    contentIdea: string;
  }[];
  topQuestions: string[];
  knowledgeGaps: string[];
  faqOpportunities: string[];
}

// ===========================================
// Analytics Agent Types
// ===========================================

export interface RetentionAnalysisInput {
  retentionData: {
    timestamp: number; // seconds
    retention: number; // percentage
  }[];
  transcript?: string;
  videoDuration: number;
}

export interface RetentionAnalysisResult {
  averageRetention: number;
  keyDropOffPoints: {
    timestamp: string;
    retention: number;
    potentialReason: string;
    transcriptContext?: string;
  }[];
  replayMoments: {
    timestamp: string;
    reason: string;
  }[];
  retentionScore: number; // 1-10
  recommendations: string[];
}

export interface TrafficAnalysisInput {
  trafficSources: {
    source: string;
    views: number;
    percentage: number;
  }[];
  demographics?: {
    ageGroup: string;
    gender: string;
    country: string;
    percentage: number;
  }[];
}

export interface TrafficAnalysisResult {
  primarySource: string;
  sourceBreakdown: {
    source: string;
    performance: 'strong' | 'moderate' | 'weak';
    insight: string;
  }[];
  audienceProfile: string;
  discoveryStrength: number; // 1-10
  seoOpportunities: string[];
  recommendations: string[];
}

// ===========================================
// Synthesizer Types
// ===========================================

export interface SynthesizerInput {
  videoMetadata: {
    title: string;
    channelName: string;
    views: number;
    likes: number;
    comments: number;
    duration: string;
  };
  hookAnalysis?: HookAnalysisResult;
  pacingAnalysis?: PacingAnalysisResult;
  structureAnalysis?: StructureAnalysisResult;
  sentimentAnalysis?: SentimentAnalysisResult;
  painPoints?: PainPointsResult;
  questions?: QuestionsAnalysisResult;
  retentionAnalysis?: RetentionAnalysisResult;
  trafficAnalysis?: TrafficAnalysisResult;
}

export interface SynthesizerResult {
  summary: string;
  overallScore: number; // 1-100
  strengths: string[];
  weaknesses: string[];
  topRecommendations: {
    priority: 'high' | 'medium' | 'low';
    category: string;
    recommendation: string;
    impact: string;
  }[];
  nextVideoIdeas: {
    title: string;
    hook: string;
    targetAudience: string;
    expectedImpact: string;
  }[];
  contentCalendar?: {
    week: number;
    topic: string;
    format: string;
    rationale: string;
  }[];
}

// ===========================================
// Channel-Level Agent Types (Sprint 4)
// ===========================================

export interface VideoAnalysisSummary {
  videoId: string;
  title: string;
  publishedAt: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  hookStrength?: number;
  hookType?: string;
  sentimentScore?: number;
  overallSentiment?: string;
  topPainPoints?: string[];
  topQuestions?: string[];
  topRecommendation?: string;
}

export interface ChannelTrendsInput {
  channelName: string;
  videoSummaries: VideoAnalysisSummary[];
  totalSubscribers: number;
  totalViews: number;
}

export interface ChannelTrendsAgentResult {
  contentThemes: {
    theme: string;
    frequency: number;
    averagePerformance: number;
    trend: 'rising' | 'stable' | 'declining';
  }[];
  postingPatterns: {
    averagePostsPerMonth: number;
    bestDayToPost: string;
    bestTimeToPost: string;
    consistency: 'consistent' | 'irregular' | 'sporadic';
  };
  audienceGrowth: {
    trend: 'accelerating' | 'steady' | 'slowing';
    recentMomentum: string;
  };
  hookPatterns: {
    mostEffectiveHookTypes: string[];
    averageHookStrength: number;
  };
  pacingInsights: {
    averageWPM: number;
    optimalVideoLength: string;
  };
  performanceTrend: {
    viewsTrend: 'growing' | 'stable' | 'declining';
    engagementTrend: 'growing' | 'stable' | 'declining';
    topPerformers: string[];
    underperformers: string[];
  };
}

export interface ContentStrategyInput {
  channelName: string;
  videoSummaries: VideoAnalysisSummary[];
  trends: ChannelTrendsAgentResult;
  aggregatedPainPoints: { pain: string; frequency: number }[];
  aggregatedQuestions: { question: string; frequency: number }[];
}

export interface ContentStrategyAgentResult {
  strengths: {
    strength: string;
    evidence: string;
    videos: string[];
  }[];
  weaknesses: {
    weakness: string;
    evidence: string;
    fix: string;
  }[];
  opportunities: {
    opportunity: string;
    audienceDemand: string;
    suggestedTitle: string;
    estimatedImpact: 'high' | 'medium' | 'low';
  }[];
  contentGaps: {
    topic: string;
    audienceInterest: number;
    competitorCoverage: string;
  }[];
  recommendations: {
    priority: number;
    recommendation: string;
    implementation: string;
    expectedImpact: string;
  }[];
}

export interface ChannelSynthesizerInput {
  channelInfo: {
    name: string;
    subscribers: number;
    totalViews: number;
    videoCount: number;
  };
  videoSummaries: VideoAnalysisSummary[];
  trends: ChannelTrendsAgentResult;
  contentStrategy: ContentStrategyAgentResult;
  aggregatedSentiment: {
    overall: string;
    averageScore: number;
  };
}

export interface ChannelSynthesizerResult {
  executiveSummary: string;
  channelScore: number; // 1-100
  topStrengths: string[];
  criticalIssues: string[];
  topChannelRecommendations: {
    priority: number;
    category: 'content' | 'audience' | 'growth' | 'optimization';
    recommendation: string;
    implementation: string;
    expectedImpact: string;
  }[];
  nextVideoIdeas: {
    title: string;
    hook: string;
    basedOn: string;
    predictedPerformance: 'high' | 'medium' | 'standard';
  }[];
  contentCalendar?: {
    week: number;
    topic: string;
    format: string;
    rationale: string;
  }[];
}

// ===========================================
// Orchestrator Types
// ===========================================

export interface OrchestratorInput {
  videoUrl: string;
  includeAnalytics: boolean;
  synthesizerModel?: string;
}

export interface OrchestratorResult {
  success: boolean;
  videoId: string;
  videoTitle: string;
  agentResults: {
    hook?: AgentResult<HookAnalysisResult>;
    pacing?: AgentResult<PacingAnalysisResult>;
    structure?: AgentResult<StructureAnalysisResult>;
    sentiment?: AgentResult<SentimentAnalysisResult>;
    painPoints?: AgentResult<PainPointsResult>;
    questions?: AgentResult<QuestionsAnalysisResult>;
    retention?: AgentResult<RetentionAnalysisResult>;
    traffic?: AgentResult<TrafficAnalysisResult>;
  };
  synthesis?: AgentResult<SynthesizerResult>;
  totalExecutionTimeMs: number;
  errors: string[];
}

// ===========================================
// Channel Orchestrator Types (Sprint 4)
// ===========================================

export interface ChannelOrchestratorInput {
  channelUrl: string;
  maxVideos: number;
  includeAnalytics?: boolean;
  synthesizerModel?: string;
}

export interface ChannelOrchestratorResult {
  success: boolean;
  channelId: string;
  channelName: string;
  videosAnalyzed: number;
  videoResults: VideoAnalysisSummary[];
  agentResults: {
    channelTrends?: AgentResult<ChannelTrendsAgentResult>;
    contentStrategy?: AgentResult<ContentStrategyAgentResult>;
  };
  synthesis?: AgentResult<ChannelSynthesizerResult>;
  totalExecutionTimeMs: number;
  errors: string[];
}
