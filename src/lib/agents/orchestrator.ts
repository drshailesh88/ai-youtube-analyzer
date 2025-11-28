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
