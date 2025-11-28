/**
 * Agent Orchestrator
 *
 * Coordinates parallel execution of all specialized agents.
 * Each agent runs independently with its assigned LLM model.
 * Results are collected and passed to the synthesizer.
 */

import { AgentType, getAgentConfig, AGENT_MODEL_CONFIG } from './config';
import {
  AgentResult,
  AgentProgress,
  OrchestratorInput,
  OrchestratorResult,
  HookAnalysisResult,
  PacingAnalysisResult,
  StructureAnalysisResult,
  SentimentAnalysisResult,
  PainPointsResult,
  QuestionsAnalysisResult,
  RetentionAnalysisResult,
  TrafficAnalysisResult,
  SynthesizerResult,
  SynthesizerInput,
  // Channel-level types (Sprint 4)
  VideoAnalysisSummary,
  ChannelTrendsAgentResult,
  ContentStrategyAgentResult,
  ChannelSynthesizerResult,
  ChannelSynthesizerInput,
  ChannelOrchestratorResult,
} from './types';

// Import individual agents (to be implemented)
// import { runHookAgent } from './transcript/hook';
// import { runPacingAgent } from './transcript/pacing';
// import { runStructureAgent } from './transcript/structure';
// import { runSentimentAgent } from './comments/sentiment';
// import { runPainPointsAgent } from './comments/pain-points';
// import { runQuestionsAgent } from './comments/questions';
// import { runRetentionAgent } from './analytics/retention';
// import { runTrafficAgent } from './analytics/traffic';
// import { runSynthesizerAgent } from './synthesizer';

type ProgressCallback = (progress: AgentProgress) => void;

/**
 * Call OpenRouter API with specified model
 */
async function callOpenRouter(
  model: string,
  prompt: string,
  maxTokens: number = 4000,
  temperature: number = 0.3
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY not configured');
  }

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      'X-Title': 'YouTube Channel Analysis Tool',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: maxTokens,
      temperature,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenRouter API error: ${response.status} - ${error}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || '';
}

/**
 * Parse JSON from LLM response with error recovery
 */
function parseJsonResponse<T>(response: string): T {
  // Try to extract JSON from response
  let jsonStr = response;

  // Remove markdown code blocks if present
  const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) {
    jsonStr = jsonMatch[1].trim();
  }

  // Try to find JSON object/array
  const objectMatch = jsonStr.match(/\{[\s\S]*\}/);
  if (objectMatch) {
    jsonStr = objectMatch[0];
  }

  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    // Try to fix common JSON issues
    jsonStr = jsonStr
      .replace(/,\s*}/g, '}') // Remove trailing commas
      .replace(/,\s*]/g, ']')
      .replace(/'/g, '"') // Replace single quotes
      .replace(/\n/g, ' '); // Remove newlines

    return JSON.parse(jsonStr);
  }
}

/**
 * Run a single agent and return result
 */
async function runAgent<T>(
  agentType: AgentType,
  prompt: string,
  onProgress?: ProgressCallback
): Promise<AgentResult<T>> {
  const startTime = Date.now();
  const config = getAgentConfig(agentType);

  onProgress?.({
    agentType,
    status: 'running',
    message: `Running ${agentType} agent with ${config.provider}...`,
  });

  try {
    const response = await callOpenRouter(
      config.model,
      prompt,
      config.maxTokens,
      config.temperature
    );

    const data = parseJsonResponse<T>(response);

    onProgress?.({
      agentType,
      status: 'completed',
      progress: 100,
      message: `${agentType} agent completed`,
    });

    return {
      success: true,
      agentType,
      model: config.model,
      data,
      executionTimeMs: Date.now() - startTime,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    onProgress?.({
      agentType,
      status: 'failed',
      message: `${agentType} agent failed: ${errorMessage}`,
    });

    return {
      success: false,
      agentType,
      model: config.model,
      error: errorMessage,
      executionTimeMs: Date.now() - startTime,
    };
  }
}

/**
 * Build prompt for hook analysis agent
 */
function buildHookPrompt(transcript: string, videoTitle: string): string {
  return `You are an expert YouTube content analyst specializing in video hooks.

Analyze the opening of this video and return a JSON object with your analysis.

VIDEO TITLE: ${videoTitle}

TRANSCRIPT (First 2 minutes):
${transcript}

Analyze the hook and return ONLY a valid JSON object with this structure:
{
  "hookType": "curiosity|pain-agitation|promise|story|question|statistic|controversy|unknown",
  "hookStrength": 1-10,
  "hookTranscript": "exact text of the hook",
  "timeToHook": seconds until main message,
  "effectiveness": "strong|moderate|weak",
  "attentionGrabScore": 1-10,
  "clarityScore": 1-10,
  "curiosityScore": 1-10,
  "improvements": ["improvement 1", "improvement 2"]
}`;
}

/**
 * Build prompt for pacing analysis agent
 */
function buildPacingPrompt(
  transcriptSections: { startTime: number; endTime: number; text: string }[],
  duration: string
): string {
  const sections = transcriptSections
    .slice(0, 15)
    .map(
      (section, i) =>
        `[${i + 1}] ${section.startTime}s-${section.endTime}s: ${section.text.slice(0, 200)}`
    )
    .join('\n');

  return `You are a pacing analyst for YouTube videos.

VIDEO DURATION: ${duration}

TRANSCRIPT SECTIONS (timestamped):
${sections}

Analyze pacing and return ONLY JSON:
{
  "overallPace": "too-fast|optimal|too-slow|inconsistent",
  "averageWPM": number,
  "sections": [
    {
      "timeRange": "0s-60s",
      "wpm": number,
      "pace": "fast|optimal|slow",
      "issue": "optional issue description"
    }
  ],
  "fastSections": ["0s-60s"],
  "slowSections": ["120s-180s"],
  "recommendations": ["rec 1", "rec 2"]
}`;
}

/**
 * Build prompt for structure analysis agent
 */
function buildStructurePrompt(fullTranscript: string, duration: string, videoTitle: string): string {
  return `You are an expert at breaking down YouTube video structure.

VIDEO TITLE: ${videoTitle}
VIDEO DURATION: ${duration}

FULL TRANSCRIPT:
${fullTranscript.slice(0, 12000)}

Return ONLY JSON:
{
  "totalSections": number,
  "sections": [
    {
      "name": "section name",
      "purpose": "purpose",
      "timeRange": "00:00-02:00",
      "effectiveness": "strong|moderate|weak",
      "keyPoints": ["point 1", "point 2"]
    }
  ],
  "structureScore": 1-10,
  "flowScore": 1-10,
  "transitionQuality": "smooth|adequate|choppy",
  "logicalGaps": ["gap 1"],
  "redundancies": ["redundant point"],
  "recommendations": ["rec 1", "rec 2"]
}`;
}

/**
 * Build prompt for sentiment analysis agent
 */
function buildSentimentPrompt(
  comments: { text: string; likes: number }[],
  videoTitle: string
): string {
  const topComments = comments
    .slice(0, 100) // Top 100 comments
    .map((c, i) => `[${i + 1}] (${c.likes} likes): ${c.text}`)
    .join('\n');

  return `You are an expert sentiment analyst for YouTube content.

Analyze the sentiment of these viewer comments and return a JSON object.

VIDEO TITLE: ${videoTitle}

TOP COMMENTS:
${topComments}

Analyze the sentiment and return ONLY a valid JSON object with this structure:
{
  "overallSentiment": "positive|negative|neutral|mixed",
  "sentimentBreakdown": {
    "positive": percentage (0-100),
    "negative": percentage (0-100),
    "neutral": percentage (0-100)
  },
  "emotionalTone": "brief description of emotional tone",
  "topPositiveThemes": ["theme 1", "theme 2"],
  "topNegativeThemes": ["theme 1", "theme 2"],
  "sentimentDrivers": {
    "positive": ["driver 1", "driver 2"],
    "negative": ["driver 1", "driver 2"]
  },
  "audienceMood": "brief summary of audience mood"
}`;
}

/**
 * Build prompt for pain points agent
 */
function buildPainPointsPrompt(
  comments: { text: string; likes: number }[],
  videoTitle: string
): string {
  // Filter for negative/frustrated comments
  const relevantComments = comments
    .slice(0, 150)
    .map((c, i) => `[${i + 1}]: ${c.text}`)
    .join('\n');

  return `You are an expert at identifying audience pain points and frustrations.

Analyze these comments to identify viewer pain points, frustrations, and unmet needs.

VIDEO TITLE: ${videoTitle}

COMMENTS:
${relevantComments}

Return ONLY a valid JSON object with this structure:
{
  "painPoints": [
    {
      "issue": "description of pain point",
      "frequency": number of comments mentioning this,
      "intensity": "high|medium|low",
      "exampleComments": ["example 1"],
      "contentOpportunity": "how to address this in future content"
    }
  ],
  "topFrustrations": ["frustration 1", "frustration 2"],
  "unmetNeeds": ["need 1", "need 2"],
  "contentGaps": ["gap 1", "gap 2"]
}`;
}

/**
 * Build prompt for questions agent
 */
function buildQuestionsPrompt(
  comments: { text: string; likes: number }[],
  videoTitle: string
): string {
  const sampleComments = comments
    .slice(0, 120)
    .map((c, i) => `[${i + 1}] (${c.likes} likes): ${c.text}`)
    .join('\n');

  return `You are an analyst extracting viewer questions from YouTube comments.

VIDEO TITLE: ${videoTitle}

COMMENTS:
${sampleComments}

Return ONLY a valid JSON object:
{
  "questions": [
    {
      "question": "viewer question",
      "frequency": number,
      "urgency": "high|medium|low",
      "answered": true|false,
      "contentIdea": "how to answer in future content"
    }
  ],
  "topQuestions": ["question 1", "question 2"],
  "knowledgeGaps": ["gap 1"],
  "faqOpportunities": ["faq topic 1"]
}`;
}

/**
 * Build prompt for retention analysis agent
 */
function buildRetentionPrompt(
  retentionData: { timestamp: number; retention: number }[],
  transcript: string | undefined,
  videoDuration: string,
  videoTitle: string
): string {
  // Format retention data as a summary
  const retentionSummary = retentionData
    .filter((_, i) => i % 10 === 0) // Sample every 10th point for context
    .map((point) => `${point.timestamp}%: ${point.retention}% retention`)
    .join('\n');

  // Find significant drop-off points (retention drops > 5%)
  const dropOffs: string[] = [];
  for (let i = 1; i < retentionData.length; i++) {
    const drop = retentionData[i - 1].retention - retentionData[i].retention;
    if (drop > 5) {
      dropOffs.push(
        `${retentionData[i].timestamp}%: dropped ${drop.toFixed(1)}% (from ${retentionData[i - 1].retention}% to ${retentionData[i].retention}%)`
      );
    }
  }

  const transcriptContext = transcript
    ? `\nTRANSCRIPT (for context on drop-off points):\n${transcript.slice(0, 6000)}`
    : '';

  return `You are an expert at analyzing YouTube audience retention data.

VIDEO TITLE: ${videoTitle}
VIDEO DURATION: ${videoDuration}

RETENTION DATA (percentage of video : retention percentage):
${retentionSummary}

SIGNIFICANT DROP-OFF POINTS:
${dropOffs.length > 0 ? dropOffs.join('\n') : 'No major drop-offs detected'}
${transcriptContext}

Analyze the retention patterns and return ONLY a valid JSON object:
{
  "averageRetention": number (percentage),
  "retentionScore": 1-10,
  "keyDropOffPoints": [
    {
      "timestamp": "percentage or time string",
      "retention": number,
      "potentialReason": "explanation of why viewers may have left",
      "transcriptContext": "what was happening at this point (if available)"
    }
  ],
  "replayMoments": [
    {
      "timestamp": "where retention spikes suggest replay",
      "reason": "why viewers might be replaying this section"
    }
  ],
  "retentionStrengths": ["what keeps viewers watching"],
  "recommendations": ["how to improve retention"]
}`;
}

/**
 * Build prompt for traffic analysis agent
 */
function buildTrafficPrompt(
  trafficSources: { source: string; views: number; percentage: number }[],
  demographics: { ageGroup: string; gender: string; percentage: number }[] | undefined,
  videoTitle: string
): string {
  const trafficSummary = trafficSources
    .slice(0, 15)
    .map((source) => `${source.source}: ${source.views.toLocaleString()} views (${source.percentage}%)`)
    .join('\n');

  const demographicsSummary = demographics
    ? demographics
        .slice(0, 10)
        .map((d) => `${d.ageGroup} ${d.gender}: ${d.percentage}%`)
        .join('\n')
    : 'Demographics data not available';

  return `You are an expert at analyzing YouTube traffic sources and audience data.

VIDEO TITLE: ${videoTitle}

TRAFFIC SOURCES:
${trafficSummary}

AUDIENCE DEMOGRAPHICS:
${demographicsSummary}

Analyze the traffic patterns and return ONLY a valid JSON object:
{
  "primarySource": "main traffic source",
  "sourceBreakdown": [
    {
      "source": "source name",
      "performance": "strong|moderate|weak",
      "insight": "what this tells us about the video's reach"
    }
  ],
  "audienceProfile": "description of the typical viewer based on demographics",
  "discoveryStrength": 1-10,
  "seoOpportunities": ["opportunities to improve discoverability"],
  "recommendations": ["actionable recommendations for traffic growth"]
}`;
}

/**
 * Build prompt for synthesizer agent
 */
function buildSynthesizerPrompt(input: SynthesizerInput): string {
  return `You are an elite YouTube content strategist synthesizing analysis from multiple specialized agents.

VIDEO METADATA:
- Title: ${input.videoMetadata.title}
- Channel: ${input.videoMetadata.channelName}
- Views: ${input.videoMetadata.views.toLocaleString()}
- Likes: ${input.videoMetadata.likes.toLocaleString()}
- Comments: ${input.videoMetadata.comments.toLocaleString()}
- Duration: ${input.videoMetadata.duration}

AGENT ANALYSIS RESULTS:
${input.hookAnalysis ? `\nHOOK ANALYSIS:\n${JSON.stringify(input.hookAnalysis, null, 2)}` : ''}
${input.pacingAnalysis ? `\nPACING ANALYSIS:\n${JSON.stringify(input.pacingAnalysis, null, 2)}` : ''}
${input.structureAnalysis ? `\nSTRUCTURE ANALYSIS:\n${JSON.stringify(input.structureAnalysis, null, 2)}` : ''}
${input.sentimentAnalysis ? `\nSENTIMENT ANALYSIS:\n${JSON.stringify(input.sentimentAnalysis, null, 2)}` : ''}
${input.painPoints ? `\nPAIN POINTS:\n${JSON.stringify(input.painPoints, null, 2)}` : ''}
${input.questions ? `\nVIEWER QUESTIONS:\n${JSON.stringify(input.questions, null, 2)}` : ''}
${input.retentionAnalysis ? `\nRETENTION ANALYSIS:\n${JSON.stringify(input.retentionAnalysis, null, 2)}` : ''}
${input.trafficAnalysis ? `\nTRAFFIC ANALYSIS:\n${JSON.stringify(input.trafficAnalysis, null, 2)}` : ''}

Synthesize all this data into actionable insights. Return ONLY a valid JSON object:
{
  "summary": "2-3 sentence executive summary",
  "overallScore": 1-100,
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "weaknesses": ["weakness 1", "weakness 2"],
  "topRecommendations": [
    {
      "priority": "high|medium|low",
      "category": "hook|pacing|content|engagement|seo",
      "recommendation": "specific actionable recommendation",
      "impact": "expected impact"
    }
  ],
  "nextVideoIdeas": [
    {
      "title": "suggested video title",
      "hook": "suggested hook approach",
      "targetAudience": "who this targets",
      "expectedImpact": "why this will work"
    }
  ]
}`;
}

/**
 * Main orchestrator function
 * Runs all agents in parallel and synthesizes results
 */
export async function runAnalysis(
  input: {
    videoId: string;
    videoTitle: string;
    channelName: string;
    views: number;
    likes: number;
    commentCount: number;
    duration: string;
    transcript?: string;
    transcriptSections?: { startTime: number; endTime: number; text: string }[];
    comments: { text: string; likes: number }[];
    includeAnalytics?: boolean;
    analyticsData?: {
      retention?: { timestamp: number; retention: number }[];
      trafficSources?: { source: string; views: number; percentage: number }[];
      demographics?: { ageGroup: string; gender: string; percentage: number }[];
    };
    synthesizerModel?: string;
  },
  onProgress?: ProgressCallback
): Promise<OrchestratorResult> {
  const startTime = Date.now();
  const errors: string[] = [];

  // Prepare results container
  const agentResults: OrchestratorResult['agentResults'] = {};

  // Build all agent promises
  const agentPromises: Promise<void>[] = [];

  // Transcript agents (only if transcript available)
  if (input.transcript) {
    // Hook agent - first 2 minutes
    const first2MinTranscript = input.transcript.slice(0, 3000); // Approximate 2 min
    agentPromises.push(
      runAgent<HookAnalysisResult>(
        'hook',
        buildHookPrompt(first2MinTranscript, input.videoTitle),
        onProgress
      ).then((result) => {
        agentResults.hook = result;
        if (!result.success) errors.push(`Hook: ${result.error}`);
      })
    );

    if (input.transcriptSections?.length) {
      agentPromises.push(
        runAgent<PacingAnalysisResult>(
          'pacing',
          buildPacingPrompt(input.transcriptSections, input.duration),
          onProgress
        ).then((result) => {
          agentResults.pacing = result;
          if (!result.success) errors.push(`Pacing: ${result.error}`);
        })
      );
    }

    agentPromises.push(
      runAgent<StructureAnalysisResult>(
        'structure',
        buildStructurePrompt(input.transcript, input.duration, input.videoTitle),
        onProgress
      ).then((result) => {
        agentResults.structure = result;
        if (!result.success) errors.push(`Structure: ${result.error}`);
      })
    );
  }

  // Comment agents
  if (input.comments.length > 0) {
    // Sentiment agent
    agentPromises.push(
      runAgent<SentimentAnalysisResult>(
        'sentiment',
        buildSentimentPrompt(input.comments, input.videoTitle),
        onProgress
      ).then((result) => {
        agentResults.sentiment = result;
        if (!result.success) errors.push(`Sentiment: ${result.error}`);
      })
    );

    // Pain points agent
    agentPromises.push(
      runAgent<PainPointsResult>(
        'painPoints',
        buildPainPointsPrompt(input.comments, input.videoTitle),
        onProgress
      ).then((result) => {
        agentResults.painPoints = result;
        if (!result.success) errors.push(`PainPoints: ${result.error}`);
      })
    );

    // Questions agent
    agentPromises.push(
      runAgent<QuestionsAnalysisResult>(
        'questions',
        buildQuestionsPrompt(input.comments, input.videoTitle),
        onProgress
      ).then((result) => {
        agentResults.questions = result;
        if (!result.success) errors.push(`Questions: ${result.error}`);
      })
    );
  }

  // Analytics agents (only if includeAnalytics is true and data is available)
  if (input.includeAnalytics && input.analyticsData) {
    // Retention agent
    if (input.analyticsData.retention && input.analyticsData.retention.length > 0) {
      agentPromises.push(
        runAgent<RetentionAnalysisResult>(
          'retention',
          buildRetentionPrompt(
            input.analyticsData.retention,
            input.transcript,
            input.duration,
            input.videoTitle
          ),
          onProgress
        ).then((result) => {
          agentResults.retention = result;
          if (!result.success) errors.push(`Retention: ${result.error}`);
        })
      );
    }

    // Traffic agent
    if (input.analyticsData.trafficSources && input.analyticsData.trafficSources.length > 0) {
      agentPromises.push(
        runAgent<TrafficAnalysisResult>(
          'traffic',
          buildTrafficPrompt(
            input.analyticsData.trafficSources,
            input.analyticsData.demographics,
            input.videoTitle
          ),
          onProgress
        ).then((result) => {
          agentResults.traffic = result;
          if (!result.success) errors.push(`Traffic: ${result.error}`);
        })
      );
    }
  }

  // Wait for all agents to complete
  await Promise.allSettled(agentPromises);

  // Run synthesizer with all results
  onProgress?.({
    agentType: 'synthesizer',
    status: 'running',
    message: 'Synthesizing all agent results...',
  });

  const synthesizerInput: SynthesizerInput = {
    videoMetadata: {
      title: input.videoTitle,
      channelName: input.channelName,
      views: input.views,
      likes: input.likes,
      comments: input.commentCount,
      duration: input.duration,
    },
    hookAnalysis: agentResults.hook?.data,
    pacingAnalysis: agentResults.pacing?.data,
    structureAnalysis: agentResults.structure?.data,
    sentimentAnalysis: agentResults.sentiment?.data,
    painPoints: agentResults.painPoints?.data,
    questions: agentResults.questions?.data,
    retentionAnalysis: agentResults.retention?.data,
    trafficAnalysis: agentResults.traffic?.data,
  };

  // Use custom synthesizer model if provided
  const synthesizerConfig = getAgentConfig('synthesizer');
  const synthesizerModel = input.synthesizerModel || synthesizerConfig.model;

  const synthesisResult = await runAgent<SynthesizerResult>(
    'synthesizer',
    buildSynthesizerPrompt(synthesizerInput),
    onProgress
  );

  return {
    success: errors.length === 0,
    videoId: input.videoId,
    videoTitle: input.videoTitle,
    agentResults,
    synthesis: synthesisResult,
    totalExecutionTimeMs: Date.now() - startTime,
    errors,
  };
}

/**
 * Get current agent configuration for display
 */
export function getAgentConfigSummary(): {
  agentType: AgentType;
  model: string;
  provider: string;
}[] {
  return Object.entries(AGENT_MODEL_CONFIG).map(([type, config]) => ({
    agentType: type as AgentType,
    model: config.model,
    provider: config.provider,
  }));
}

// ===========================================
// Channel-Level Analysis (Sprint 4)
// ===========================================

/**
 * Build prompt for channel trends agent
 */
function buildChannelTrendsPrompt(
  channelName: string,
  videoSummaries: VideoAnalysisSummary[],
  totalSubscribers: number,
  totalViews: number
): string {
  const videoData = videoSummaries
    .slice(0, 15)
    .map((v, i) => `[${i + 1}] "${v.title}" - Views: ${v.viewCount.toLocaleString()}, Likes: ${v.likeCount.toLocaleString()}, Hook: ${v.hookType || 'N/A'} (${v.hookStrength || 'N/A'}/10), Sentiment: ${v.overallSentiment || 'N/A'}`)
    .join('\n');

  return `You are an expert YouTube channel analyst identifying trends across multiple videos.

CHANNEL: ${channelName}
SUBSCRIBERS: ${totalSubscribers.toLocaleString()}
TOTAL VIEWS: ${totalViews.toLocaleString()}
VIDEOS ANALYZED: ${videoSummaries.length}

VIDEO SUMMARIES:
${videoData}

Analyze the patterns across these videos and return ONLY a valid JSON object:
{
  "contentThemes": [
    {
      "theme": "theme name",
      "frequency": number of videos covering this,
      "averagePerformance": average views relative to channel average (1-10),
      "trend": "rising|stable|declining"
    }
  ],
  "postingPatterns": {
    "averagePostsPerMonth": number,
    "bestDayToPost": "day of week based on performance",
    "bestTimeToPost": "optimal posting time",
    "consistency": "consistent|irregular|sporadic"
  },
  "audienceGrowth": {
    "trend": "accelerating|steady|slowing",
    "recentMomentum": "description of recent trajectory"
  },
  "hookPatterns": {
    "mostEffectiveHookTypes": ["hook type 1", "hook type 2"],
    "averageHookStrength": number (1-10)
  },
  "pacingInsights": {
    "averageWPM": estimated number,
    "optimalVideoLength": "recommended length based on performance"
  },
  "performanceTrend": {
    "viewsTrend": "growing|stable|declining",
    "engagementTrend": "growing|stable|declining",
    "topPerformers": ["video title 1", "video title 2"],
    "underperformers": ["video title 1"]
  }
}`;
}

/**
 * Build prompt for content strategy agent
 */
function buildContentStrategyPrompt(
  channelName: string,
  videoSummaries: VideoAnalysisSummary[],
  trends: ChannelTrendsAgentResult,
  aggregatedPainPoints: { pain: string; frequency: number }[],
  aggregatedQuestions: { question: string; frequency: number }[]
): string {
  const topPainPoints = aggregatedPainPoints
    .slice(0, 10)
    .map((p) => `- ${p.pain} (mentioned ${p.frequency}x)`)
    .join('\n');

  const topQuestions = aggregatedQuestions
    .slice(0, 10)
    .map((q) => `- ${q.question} (asked ${q.frequency}x)`)
    .join('\n');

  return `You are an elite YouTube content strategist developing actionable strategy from channel analysis.

CHANNEL: ${channelName}
VIDEOS ANALYZED: ${videoSummaries.length}

CHANNEL TRENDS SUMMARY:
${JSON.stringify(trends, null, 2)}

TOP AUDIENCE PAIN POINTS:
${topPainPoints || 'No pain points identified'}

TOP AUDIENCE QUESTIONS:
${topQuestions || 'No questions identified'}

Based on this data, create a content strategy. Return ONLY a valid JSON object:
{
  "strengths": [
    {
      "strength": "what the channel does well",
      "evidence": "data supporting this",
      "videos": ["example video titles"]
    }
  ],
  "weaknesses": [
    {
      "weakness": "area needing improvement",
      "evidence": "data supporting this",
      "fix": "actionable fix"
    }
  ],
  "opportunities": [
    {
      "opportunity": "untapped content opportunity",
      "audienceDemand": "evidence of demand",
      "suggestedTitle": "example video title",
      "estimatedImpact": "high|medium|low"
    }
  ],
  "contentGaps": [
    {
      "topic": "topic not adequately covered",
      "audienceInterest": 1-10,
      "competitorCoverage": "how competitors handle this"
    }
  ],
  "recommendations": [
    {
      "priority": 1,
      "recommendation": "specific action",
      "implementation": "how to implement",
      "expectedImpact": "expected outcome"
    }
  ]
}`;
}

/**
 * Build prompt for channel synthesizer agent
 */
function buildChannelSynthesizerPrompt(input: ChannelSynthesizerInput): string {
  return `You are an elite YouTube channel strategist synthesizing comprehensive channel analysis.

CHANNEL: ${input.channelInfo.name}
SUBSCRIBERS: ${input.channelInfo.subscribers.toLocaleString()}
TOTAL VIEWS: ${input.channelInfo.totalViews.toLocaleString()}
VIDEOS ANALYZED: ${input.videoSummaries.length}

CHANNEL TRENDS:
${JSON.stringify(input.trends, null, 2)}

CONTENT STRATEGY:
${JSON.stringify(input.contentStrategy, null, 2)}

AGGREGATED SENTIMENT:
- Overall: ${input.aggregatedSentiment.overall}
- Average Score: ${input.aggregatedSentiment.averageScore}/10

Synthesize this into a complete channel analysis. Return ONLY a valid JSON object:
{
  "executiveSummary": "2-3 sentence summary of channel performance and trajectory",
  "channelScore": 1-100,
  "topStrengths": ["strength 1", "strength 2", "strength 3"],
  "criticalIssues": ["issue 1", "issue 2"],
  "topChannelRecommendations": [
    {
      "priority": 1,
      "category": "content|audience|growth|optimization",
      "recommendation": "specific recommendation",
      "implementation": "how to implement",
      "expectedImpact": "expected outcome"
    }
  ],
  "nextVideoIdeas": [
    {
      "title": "suggested video title",
      "hook": "suggested hook approach",
      "basedOn": "what data this is based on",
      "predictedPerformance": "high|medium|standard"
    }
  ],
  "contentCalendar": [
    {
      "week": 1,
      "topic": "video topic",
      "format": "video format",
      "rationale": "why this topic now"
    }
  ]
}`;
}

/**
 * Run analysis on a single video and return summary
 * (Lightweight version for batch processing)
 */
export async function runLightweightVideoAnalysis(
  input: {
    videoId: string;
    videoTitle: string;
    views: number;
    likes: number;
    commentCount: number;
    publishedAt: string;
    duration: string;
    transcript?: string;
    comments: { text: string; likes: number }[];
  },
  onProgress?: ProgressCallback
): Promise<VideoAnalysisSummary> {
  const summary: VideoAnalysisSummary = {
    videoId: input.videoId,
    title: input.videoTitle,
    publishedAt: input.publishedAt,
    viewCount: input.views,
    likeCount: input.likes,
    commentCount: input.commentCount,
  };

  // Run hook and sentiment agents in parallel (lightweight)
  const agentPromises: Promise<void>[] = [];

  if (input.transcript) {
    const first2MinTranscript = input.transcript.slice(0, 3000);
    agentPromises.push(
      runAgent<HookAnalysisResult>(
        'hook',
        buildHookPrompt(first2MinTranscript, input.videoTitle),
        onProgress
      ).then((result) => {
        if (result.success && result.data) {
          summary.hookStrength = result.data.hookStrength;
          summary.hookType = result.data.hookType;
        }
      })
    );
  }

  if (input.comments.length > 0) {
    // Sentiment only for lightweight analysis
    agentPromises.push(
      runAgent<SentimentAnalysisResult>(
        'sentiment',
        buildSentimentPrompt(input.comments.slice(0, 50), input.videoTitle),
        onProgress
      ).then((result) => {
        if (result.success && result.data) {
          summary.sentimentScore = result.data.sentimentBreakdown.positive / 10;
          summary.overallSentiment = result.data.overallSentiment;
        }
      })
    );

    // Pain points for aggregation
    agentPromises.push(
      runAgent<PainPointsResult>(
        'painPoints',
        buildPainPointsPrompt(input.comments.slice(0, 50), input.videoTitle),
        onProgress
      ).then((result) => {
        if (result.success && result.data) {
          summary.topPainPoints = result.data.topFrustrations?.slice(0, 3);
        }
      })
    );

    // Questions for aggregation
    agentPromises.push(
      runAgent<QuestionsAnalysisResult>(
        'questions',
        buildQuestionsPrompt(input.comments.slice(0, 50), input.videoTitle),
        onProgress
      ).then((result) => {
        if (result.success && result.data) {
          summary.topQuestions = result.data.topQuestions?.slice(0, 3);
        }
      })
    );
  }

  await Promise.allSettled(agentPromises);

  return summary;
}

/**
 * Aggregate pain points across all video summaries
 */
function aggregatePainPoints(videoSummaries: VideoAnalysisSummary[]): { pain: string; frequency: number }[] {
  const painMap = new Map<string, number>();

  for (const video of videoSummaries) {
    if (video.topPainPoints) {
      for (const pain of video.topPainPoints) {
        painMap.set(pain, (painMap.get(pain) || 0) + 1);
      }
    }
  }

  return Array.from(painMap.entries())
    .map(([pain, frequency]) => ({ pain, frequency }))
    .sort((a, b) => b.frequency - a.frequency);
}

/**
 * Aggregate questions across all video summaries
 */
function aggregateQuestions(videoSummaries: VideoAnalysisSummary[]): { question: string; frequency: number }[] {
  const questionMap = new Map<string, number>();

  for (const video of videoSummaries) {
    if (video.topQuestions) {
      for (const question of video.topQuestions) {
        questionMap.set(question, (questionMap.get(question) || 0) + 1);
      }
    }
  }

  return Array.from(questionMap.entries())
    .map(([question, frequency]) => ({ question, frequency }))
    .sort((a, b) => b.frequency - a.frequency);
}

/**
 * Calculate aggregated sentiment from video summaries
 */
function calculateAggregatedSentiment(videoSummaries: VideoAnalysisSummary[]): { overall: string; averageScore: number } {
  const sentimentCounts = { positive: 0, negative: 0, neutral: 0, mixed: 0 };
  let totalScore = 0;
  let scoreCount = 0;

  for (const video of videoSummaries) {
    if (video.overallSentiment) {
      sentimentCounts[video.overallSentiment as keyof typeof sentimentCounts]++;
    }
    if (video.sentimentScore !== undefined) {
      totalScore += video.sentimentScore;
      scoreCount++;
    }
  }

  // Determine overall sentiment
  const maxCount = Math.max(...Object.values(sentimentCounts));
  let overall = 'neutral';
  for (const [sentiment, count] of Object.entries(sentimentCounts)) {
    if (count === maxCount) {
      overall = sentiment;
      break;
    }
  }

  return {
    overall,
    averageScore: scoreCount > 0 ? totalScore / scoreCount : 5,
  };
}

/**
 * Main channel analysis orchestrator
 * Analyzes multiple videos and synthesizes channel-level insights
 */
export async function runChannelAnalysis(
  input: {
    channelId: string;
    channelName: string;
    subscriberCount: number;
    totalViews: number;
    videos: {
      videoId: string;
      title: string;
      publishedAt: string;
      viewCount: number;
      likeCount: number;
      commentCount: number;
      duration: string;
    }[];
    // Function to fetch video data (transcript + comments)
    fetchVideoData: (videoId: string) => Promise<{
      transcript?: string;
      comments: { text: string; likes: number }[];
    }>;
    synthesizerModel?: string;
  },
  onProgress?: ProgressCallback
): Promise<ChannelOrchestratorResult> {
  const startTime = Date.now();
  const errors: string[] = [];

  console.log(`Starting channel analysis for ${input.channelName} with ${input.videos.length} videos`);

  // Step 1: Analyze each video (lightweight analysis)
  const videoSummaries: VideoAnalysisSummary[] = [];

  for (let i = 0; i < input.videos.length; i++) {
    const video = input.videos[i];

    onProgress?.({
      agentType: 'hook', // Using hook as placeholder for video analysis progress
      status: 'running',
      progress: Math.round((i / input.videos.length) * 50),
      message: `Analyzing video ${i + 1}/${input.videos.length}: ${video.title.slice(0, 30)}...`,
    });

    try {
      const videoData = await input.fetchVideoData(video.videoId);

      const summary = await runLightweightVideoAnalysis({
        videoId: video.videoId,
        videoTitle: video.title,
        views: video.viewCount,
        likes: video.likeCount,
        commentCount: video.commentCount,
        publishedAt: video.publishedAt,
        duration: video.duration,
        transcript: videoData.transcript,
        comments: videoData.comments,
      });

      videoSummaries.push(summary);
    } catch (error) {
      console.error(`Error analyzing video ${video.videoId}:`, error);
      errors.push(`Video ${video.title}: ${error instanceof Error ? error.message : 'Unknown error'}`);

      // Still add basic summary
      videoSummaries.push({
        videoId: video.videoId,
        title: video.title,
        publishedAt: video.publishedAt,
        viewCount: video.viewCount,
        likeCount: video.likeCount,
        commentCount: video.commentCount,
      });
    }
  }

  console.log(`Completed analysis of ${videoSummaries.length} videos`);

  // Step 2: Run channel-level agents
  const agentResults: ChannelOrchestratorResult['agentResults'] = {};

  // Channel trends agent
  onProgress?.({
    agentType: 'channelTrends',
    status: 'running',
    progress: 60,
    message: 'Analyzing channel trends...',
  });

  const trendsResult = await runAgent<ChannelTrendsAgentResult>(
    'channelTrends',
    buildChannelTrendsPrompt(
      input.channelName,
      videoSummaries,
      input.subscriberCount,
      input.totalViews
    ),
    onProgress
  );
  agentResults.channelTrends = trendsResult;
  if (!trendsResult.success) errors.push(`ChannelTrends: ${trendsResult.error}`);

  // Content strategy agent (depends on trends)
  if (trendsResult.success && trendsResult.data) {
    onProgress?.({
      agentType: 'contentStrategy',
      status: 'running',
      progress: 75,
      message: 'Developing content strategy...',
    });

    const aggregatedPainPoints = aggregatePainPoints(videoSummaries);
    const aggregatedQuestions = aggregateQuestions(videoSummaries);

    const strategyResult = await runAgent<ContentStrategyAgentResult>(
      'contentStrategy',
      buildContentStrategyPrompt(
        input.channelName,
        videoSummaries,
        trendsResult.data,
        aggregatedPainPoints,
        aggregatedQuestions
      ),
      onProgress
    );
    agentResults.contentStrategy = strategyResult;
    if (!strategyResult.success) errors.push(`ContentStrategy: ${strategyResult.error}`);
  }

  // Step 3: Channel synthesizer
  onProgress?.({
    agentType: 'channelSynthesizer',
    status: 'running',
    progress: 90,
    message: 'Synthesizing channel analysis...',
  });

  let synthesisResult: AgentResult<ChannelSynthesizerResult> | undefined;

  if (agentResults.channelTrends?.data && agentResults.contentStrategy?.data) {
    const aggregatedSentiment = calculateAggregatedSentiment(videoSummaries);

    const synthesizerInput: ChannelSynthesizerInput = {
      channelInfo: {
        name: input.channelName,
        subscribers: input.subscriberCount,
        totalViews: input.totalViews,
        videoCount: input.videos.length,
      },
      videoSummaries,
      trends: agentResults.channelTrends.data,
      contentStrategy: agentResults.contentStrategy.data,
      aggregatedSentiment,
    };

    synthesisResult = await runAgent<ChannelSynthesizerResult>(
      'channelSynthesizer',
      buildChannelSynthesizerPrompt(synthesizerInput),
      onProgress
    );

    if (!synthesisResult.success) errors.push(`ChannelSynthesizer: ${synthesisResult.error}`);
  }

  onProgress?.({
    agentType: 'channelSynthesizer',
    status: 'completed',
    progress: 100,
    message: 'Channel analysis complete!',
  });

  return {
    success: errors.length === 0,
    channelId: input.channelId,
    channelName: input.channelName,
    videosAnalyzed: videoSummaries.length,
    videoResults: videoSummaries,
    agentResults,
    synthesis: synthesisResult,
    totalExecutionTimeMs: Date.now() - startTime,
    errors,
  };
}
