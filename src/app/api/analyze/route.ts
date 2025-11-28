import { NextRequest, NextResponse } from 'next/server';
import {
  ScrapedData,
  AIModel,
  DeepAnalysisResult,
  SentimentAnalysis,
  PainPoint,
  KnowledgeGap,
  DemandSignal,
  ContentResonance,
  TopRecommendation,
  HookAnalysis,
  ScriptStructure,
  PacingAnalysis,
} from '@/lib/types';
import {
  runAnalysis,
} from '@/lib/agents';
import type {
  AgentResult,
  SentimentAnalysisResult as AgentSentimentResult,
  PainPointsResult,
  QuestionsAnalysisResult,
  HookAnalysisResult,
  PacingAnalysisResult,
  StructureAnalysisResult,
  SynthesizerResult,
  OrchestratorResult,
} from '@/lib/agents';

export const maxDuration = 300; // 5 minutes for LLM analysis

const PRIORITY_RANK: Record<string, number> = {
  high: 1,
  medium: 2,
  low: 3,
};

// =============================================================
// Orchestrator-based pipeline (parallel agents)
// =============================================================

function mapSentimentNew(agent?: AgentResult<AgentSentimentResult>): SentimentAnalysis {
  const breakdown = agent?.data?.sentimentBreakdown;
  const overall = agent?.data?.overallSentiment ?? 'mixed';

  return {
    overall,
    score: Math.round((breakdown?.positive ?? 0) - (breakdown?.negative ?? 0)),
    distribution: {
      positive: breakdown?.positive ?? 0,
      negative: breakdown?.negative ?? 0,
      neutral: breakdown?.neutral ?? 0,
    },
    positiveDrivers: (agent?.data?.topPositiveThemes ?? []).map((theme) => ({
      driver: theme,
      intensity: 'moderate',
      frequency: 1,
      sampleComments: [],
    })),
    negativeDrivers: (agent?.data?.topNegativeThemes ?? []).map((theme) => ({
      driver: theme,
      intensity: 'moderate',
      frequency: 1,
      sampleComments: [],
    })),
  };
}

function mapPainPointsNew(agent?: AgentResult<PainPointsResult>): PainPoint[] {
  if (!agent?.data?.painPoints) return [];

  return agent.data.painPoints.map((point) => ({
    pain: point.issue,
    intensity:
      point.intensity === 'high' ? 'severe' : point.intensity === 'medium' ? 'moderate' : 'mild',
    frequency: point.frequency ?? 1,
    sampleComments: point.exampleComments ?? [],
    desiredSolution: point.contentOpportunity,
    potentialSolution: point.contentOpportunity,
  }));
}

function mapHookNew(agent?: AgentResult<HookAnalysisResult>): HookAnalysis | undefined {
  if (!agent?.data) return undefined;
  const data = agent.data;

  // Map agent hookType to legacy HookAnalysis hookType
  const hookTypeMap: Record<string, HookAnalysis['hookType']> = {
    'curiosity': 'curiosity',
    'pain-agitation': 'pain-agitation',
    'promise': 'promise',
    'story': 'story',
    'question': 'question',
    'statistic': 'statistic',
    'controversy': 'controversy',
    'unknown': 'curiosity', // Fallback for unknown type
  };

  return {
    hookType: hookTypeMap[data.hookType] || 'curiosity',
    hookStrength: data.hookStrength,
    effectiveness: data.effectiveness,
    clarityScore: data.clarityScore,
    timeToHook: data.timeToHook,
    hookText: data.hookTranscript,
    hookAnalysis: {
      attentionGrab: {
        score: data.attentionGrabScore ?? data.hookStrength ?? 0,
        whatWorked: '',
        whatFailed: '',
        viewerReactions: [],
      },
      clarityOfPromise: {
        score: data.clarityScore ?? 0,
        promiseMade: data.hookTranscript ?? '',
        isPromiseClear: true,
        viewerExpectations: [],
      },
      curiosityGenerated: {
        score: data.curiosityScore ?? 0,
        openLoops: [],
        tensionBuilt: '',
      },
      timeToHook: data.timeToHook ?? 0,
      wastes: [],
    },
    improvements: data.improvements,
  };
}

function mapStructureNew(agent?: AgentResult<StructureAnalysisResult>): ScriptStructure | undefined {
  if (!agent?.data) return undefined;

  const scoreFromEffectiveness = (effectiveness?: 'strong' | 'moderate' | 'weak') => {
    if (effectiveness === 'strong') return 9;
    if (effectiveness === 'moderate') return 6;
    if (effectiveness === 'weak') return 3;
    return undefined;
  };

  return {
    totalSections: agent.data.totalSections ?? agent.data.sections?.length ?? 0,
    sections: (agent.data.sections ?? []).map((section, index) => ({
      id: index + 1,
      title: section.name,
      startTime: section.timeRange,
      endTime: section.timeRange,
      duration: section.timeRange,
      purpose: section.purpose,
      summary: section.keyPoints?.join('; '),
      keyQuotes: section.keyPoints,
      effectiveness: scoreFromEffectiveness(section.effectiveness),
      improvements: [],
      viewerReactions: { positive: [], negative: [], questions: [] },
    })),
    structureScore: agent.data.structureScore,
    flowScore: agent.data.flowScore,
    transitionQuality: agent.data.transitionQuality,
    logicalGaps: agent.data.logicalGaps ?? [],
    redundancies: agent.data.redundancies ?? [],
  };
}

function mapPacingNew(agent?: AgentResult<PacingAnalysisResult>): PacingAnalysis | undefined {
  if (!agent?.data) return undefined;

  return {
    overallPace: agent.data.overallPace,
    averageWPM: agent.data.averageWPM,
    pacingIssues: (agent.data.sections ?? []).map((section) => ({
      timestamp: section.timeRange,
      issue: section.issue ?? section.pace,
      wordsPerMinute: section.wpm,
      description: section.issue,
    })),
    fastSections: (agent.data.fastSections ?? []).map((time) => ({
      timestamp: time,
      issue: 'fast',
      wordsPerMinute: undefined,
      description: 'Pace may be too fast',
    })),
    slowSections: (agent.data.slowSections ?? []).map((time) => ({
      timestamp: time,
      issue: 'slow',
      wordsPerMinute: undefined,
      description: 'Pace may be too slow',
    })),
  };
}

function mapKnowledgeGapsNew(agent?: AgentResult<QuestionsAnalysisResult>): KnowledgeGap[] {
  const gaps = agent?.data?.knowledgeGaps ?? [];
  const topQuestions = agent?.data?.topQuestions ?? [];

  const mapped: KnowledgeGap[] = gaps.map((gap) => ({
    topic: gap,
    sampleQuestions: [] as string[],
  }));

  if (topQuestions.length) {
    mapped.push(
      ...topQuestions.map((q) => ({
        topic: q,
        sampleQuestions: [q],
        confusionLevel: 'needs-clarification' as const,
      }))
    );
  }

  return mapped;
}

function mapResonanceNew(synth?: AgentResult<SynthesizerResult>): ContentResonance {
  const strengths = synth?.data?.strengths ?? [];
  const weaknesses = synth?.data?.weaknesses ?? [];

  return {
    whatWorked: strengths.map((item) => ({ element: item, evidence: [] })),
    whatFlopped: weaknesses.map((item) => ({ element: item, evidence: [] })),
  };
}

function mapTopRecommendationsNew(synth?: AgentResult<SynthesizerResult>): TopRecommendation[] {
  const recs = synth?.data?.topRecommendations ?? [];

  return recs.map((rec) => ({
    priority: PRIORITY_RANK[rec.priority] ?? 3,
    category: rec.category as TopRecommendation['category'],
    recommendation: rec.recommendation,
    reasoning: rec.impact,
    implementation: rec.recommendation,
    expectedImpact: rec.impact,
  }));
}

function mapContentIdeasNew(synth?: AgentResult<SynthesizerResult>): string[] {
  const ideas = synth?.data?.nextVideoIdeas ?? [];
  return ideas.map((idea) => `${idea.title}${idea.hook ? ` — ${idea.hook}` : ''}`);
}

function buildDeepAnalysisResultNew(
  orchestratorResult: OrchestratorResult,
  data: ScrapedData,
  model: AIModel
): DeepAnalysisResult {
  const transcriptWordCount = data.transcript?.fullText
    ? data.transcript.fullText.split(/\\s+/).length
    : undefined;
  const wordsPerMinute = data.transcript?.totalDuration
    ? Math.round((transcriptWordCount ?? 0) / (data.transcript.totalDuration / 60000 || 1))
    : undefined;

  const questionsAgent = orchestratorResult.agentResults.questions;
  const synthesizer = orchestratorResult.synthesis;

  return {
    videoId: data.videoId,
    videoTitle: data.videoTitle,
    channelName: data.channelName,
    analyzedAt: new Date().toISOString(),
    model,

    dataSourcesSummary: {
      commentsAnalyzed: data.comments.length,
      transcriptAvailable: Boolean(data.transcript),
      transcriptDuration: data.transcript
        ? `${Math.round(data.transcript.totalDuration / 60000)} minutes`
        : undefined,
      transcriptWordCount,
      wordsPerMinute,
      analysisDepth: orchestratorResult.success ? 'full-agents' : 'partial',
    },

    audienceProfile: undefined,
    sentiment: mapSentimentNew(orchestratorResult.agentResults.sentiment),
    painPoints: mapPainPointsNew(orchestratorResult.agentResults.painPoints),
    audienceDesires: [],
    objections: [],
    knowledgeGaps: mapKnowledgeGapsNew(questionsAgent),
    demandSignals: [],

    hookAnalysis: mapHookNew(orchestratorResult.agentResults.hook),
    scriptStructure: mapStructureNew(orchestratorResult.agentResults.structure),
    contentDelivery: undefined,
    contentGaps: undefined,
    engagementPrediction: undefined,
    pacingAnalysis: mapPacingNew(orchestratorResult.agentResults.pacing),

    quotableLines: [],
    resonance: mapResonanceNew(synthesizer),
    viralElements: undefined,
    competitorMentions: [],
    subscriberConversion: undefined,

    nextVideoBlueprint: undefined,
    scriptImprovements: undefined,
    topRecommendations: mapTopRecommendationsNew(synthesizer),
    blindSpots: [],

    myths: [],
    contentIdeas: mapContentIdeasNew(synthesizer),
  };
}

export async function POST(request: NextRequest) {
  try {
    const {
      data,
      model = 'x-ai/grok-4.1-fast:free',
      includeAnalytics = false,
      analyticsData,
    }: {
      data: ScrapedData;
      model?: AIModel;
      includeAnalytics?: boolean;
      analyticsData?: {
        retention?: { timestamp: number; retention: number }[];
        trafficSources?: { source: string; views: number; percentage: number }[];
        demographics?: { ageGroup: string; gender: string; percentage: number }[];
      };
    } = await request.json();

    if (!data) {
      return NextResponse.json(
        { success: false, error: 'No data provided for analysis' },
        { status: 400 }
      );
    }

    const transcriptText = data.transcript?.fullText;
    const transcriptSections = data.transcript?.sections.map((section) => ({
      startTime: section.startTime,
      endTime: section.endTime,
      text: section.content,
    }));

    const comments = (data.comments ?? []).map((comment) => ({
      text: comment.text,
      likes: comment.likes ?? 0,
    }));

    const orchestratorResult = await runAnalysis(
      {
        videoId: data.videoId,
        videoTitle: data.videoTitle,
        channelName: data.channelName,
        views: data.viewCount,
        likes: data.likeCount,
        commentCount: data.commentCount,
        duration: data.duration,
        transcript: transcriptText,
        transcriptSections,
        comments,
        includeAnalytics,
        analyticsData,
        synthesizerModel: model,
      },
      undefined
    );

    const analysis = buildDeepAnalysisResultNew(orchestratorResult, data, model);

    return NextResponse.json({
      success: orchestratorResult.success,
      analysis,
      errors: orchestratorResult.errors,
    });
  } catch (error) {
    console.error('Analysis error (orchestrator path):', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Analysis failed' },
      { status: 500 }
    );
  }
}
