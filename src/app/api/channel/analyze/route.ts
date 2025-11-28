import { NextRequest, NextResponse } from 'next/server';
import { runChannelAnalysis, ChannelOrchestratorResult } from '@/lib/agents';
import { ChannelAnalysisResult, ChannelVideo, ChannelMetrics } from '@/lib/types';

export const maxDuration = 300; // 5 minutes timeout for channel analysis

interface ChannelAnalyzeRequest {
  channelId: string;
  channelName: string;
  subscriberCount: number;
  totalViews: number;
  videos: ChannelVideo[];
  synthesizerModel?: string;
}

/**
 * Fetch video data (transcript + comments) for a single video
 * This is passed to the orchestrator to fetch data for each video
 */
async function fetchVideoData(videoId: string): Promise<{
  transcript?: string;
  comments: { text: string; likes: number }[];
}> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3010';

  // Fetch transcript
  let transcript: string | undefined;
  try {
    const transcriptResponse = await fetch(`${baseUrl}/api/transcript`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: `https://youtube.com/watch?v=${videoId}` })
    });
    const transcriptData = await transcriptResponse.json();
    if (transcriptData.success && transcriptData.transcript) {
      transcript = transcriptData.transcript.fullText;
    }
  } catch (error) {
    console.warn(`Failed to fetch transcript for ${videoId}:`, error);
  }

  // Fetch comments (limited to 100 for batch processing)
  let comments: { text: string; likes: number }[] = [];
  try {
    const scrapeResponse = await fetch(`${baseUrl}/api/scrape`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: `https://youtube.com/watch?v=${videoId}`,
        maxComments: 100
      })
    });
    const scrapeData = await scrapeResponse.json();
    if (scrapeData.success && scrapeData.data?.comments) {
      comments = scrapeData.data.comments.map((c: { text: string; likes: number }) => ({
        text: c.text,
        likes: c.likes
      }));
    }
  } catch (error) {
    console.warn(`Failed to fetch comments for ${videoId}:`, error);
  }

  return { transcript, comments };
}

/**
 * Transform orchestrator result to the API response format
 */
function transformToChannelAnalysisResult(
  orchestratorResult: ChannelOrchestratorResult,
  channelId: string,
  channelName: string,
  subscriberCount: number,
  totalViews: number,
  videos: ChannelVideo[]
): ChannelAnalysisResult {
  const videoResults = orchestratorResult.videoResults;

  // Calculate metrics
  const totalViewsAnalyzed = videoResults.reduce((sum, v) => sum + v.viewCount, 0);
  const totalLikes = videoResults.reduce((sum, v) => sum + v.likeCount, 0);
  const totalComments = videoResults.reduce((sum, v) => sum + v.commentCount, 0);

  // Sort by views for top/underperformers
  const sortedByViews = [...videoResults].sort((a, b) => b.viewCount - a.viewCount);
  const avgViews = totalViewsAnalyzed / videoResults.length;

  const topPerformingVideos = sortedByViews.slice(0, 3).map(v => {
    const video = videos.find(vid => vid.videoId === v.videoId);
    return video || {
      videoId: v.videoId,
      title: v.title,
      description: '',
      publishedAt: v.publishedAt,
      viewCount: v.viewCount,
      likeCount: v.likeCount,
      commentCount: v.commentCount,
      duration: 'PT0S'
    };
  });

  const underperformingVideos = sortedByViews
    .slice(-3)
    .filter(v => v.viewCount < avgViews * 0.5)
    .map(v => {
      const video = videos.find(vid => vid.videoId === v.videoId);
      return video || {
        videoId: v.videoId,
        title: v.title,
        description: '',
        publishedAt: v.publishedAt,
        viewCount: v.viewCount,
        likeCount: v.likeCount,
        commentCount: v.commentCount,
        duration: 'PT0S'
      };
    });

  const metrics: ChannelMetrics = {
    totalVideosAnalyzed: videoResults.length,
    totalViews: totalViewsAnalyzed,
    totalLikes,
    totalComments,
    averageViews: Math.round(avgViews),
    averageLikes: Math.round(totalLikes / videoResults.length),
    averageComments: Math.round(totalComments / videoResults.length),
    engagementRate: totalViewsAnalyzed > 0 ? ((totalLikes + totalComments) / totalViewsAnalyzed) * 100 : 0,
    viewsGrowthTrend: orchestratorResult.agentResults.channelTrends?.data?.performanceTrend?.viewsTrend || 'stable',
    topPerformingVideos,
    underperformingVideos
  };

  // Aggregate pain points
  const painPointMap = new Map<string, { pain: string; frequency: number; acrossVideos: number }>();
  for (const video of videoResults) {
    if (video.topPainPoints) {
      for (const pain of video.topPainPoints) {
        const existing = painPointMap.get(pain);
        if (existing) {
          existing.frequency++;
          existing.acrossVideos++;
        } else {
          painPointMap.set(pain, { pain, frequency: 1, acrossVideos: 1 });
        }
      }
    }
  }
  const commonPainPoints = Array.from(painPointMap.values())
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);

  // Aggregate questions/knowledge gaps
  const questionMap = new Map<string, { topic: string; totalQuestions: number; acrossVideos: number }>();
  for (const video of videoResults) {
    if (video.topQuestions) {
      for (const question of video.topQuestions) {
        const existing = questionMap.get(question);
        if (existing) {
          existing.totalQuestions++;
          existing.acrossVideos++;
        } else {
          questionMap.set(question, { topic: question, totalQuestions: 1, acrossVideos: 1 });
        }
      }
    }
  }
  const topKnowledgeGaps = Array.from(questionMap.values())
    .sort((a, b) => b.totalQuestions - a.totalQuestions)
    .slice(0, 10);

  // Calculate aggregated sentiment
  const sentimentCounts = { positive: 0, negative: 0, neutral: 0, mixed: 0 };
  let totalSentimentScore = 0;
  let sentimentCount = 0;
  for (const video of videoResults) {
    if (video.overallSentiment) {
      sentimentCounts[video.overallSentiment as keyof typeof sentimentCounts]++;
    }
    if (video.sentimentScore !== undefined) {
      totalSentimentScore += video.sentimentScore;
      sentimentCount++;
    }
  }
  const maxSentimentCount = Math.max(...Object.values(sentimentCounts));
  let overallSentiment: 'positive' | 'negative' | 'mixed' | 'neutral' = 'neutral';
  for (const [sentiment, count] of Object.entries(sentimentCounts)) {
    if (count === maxSentimentCount) {
      overallSentiment = sentiment as typeof overallSentiment;
      break;
    }
  }

  return {
    channelInfo: {
      channelId,
      channelName,
      channelUrl: `https://www.youtube.com/channel/${channelId}`,
      subscriberCount,
      videoCount: videos.length,
      viewCount: totalViews,
      description: '',
      publishedAt: new Date().toISOString()
    },
    analyzedAt: new Date().toISOString(),
    metrics,
    trends: orchestratorResult.agentResults.channelTrends?.data || {
      contentThemes: [],
      postingPatterns: {
        averagePostsPerMonth: 0,
        bestDayToPost: 'Unknown',
        bestTimeToPost: 'Unknown',
        consistency: 'irregular'
      },
      audienceGrowth: {
        trend: 'steady',
        recentMomentum: 'Unknown'
      },
      hookPatterns: {
        mostEffectiveHookTypes: [],
        averageHookStrength: 0
      },
      pacingInsights: {
        averageWPM: 0,
        optimalVideoLength: 'Unknown'
      }
    },
    contentStrategy: orchestratorResult.agentResults.contentStrategy?.data || {
      strengths: [],
      weaknesses: [],
      opportunities: [],
      contentGaps: [],
      recommendations: []
    },
    aggregatedSentiment: {
      overall: overallSentiment,
      averageScore: sentimentCount > 0 ? totalSentimentScore / sentimentCount : 5,
      distribution: {
        positive: sentimentCounts.positive,
        negative: sentimentCounts.negative,
        neutral: sentimentCounts.neutral
      }
    },
    commonPainPoints,
    topKnowledgeGaps,
    videoAnalyses: videoResults.map(v => ({
      videoId: v.videoId,
      title: v.title,
      publishedAt: v.publishedAt,
      viewCount: v.viewCount,
      hookStrength: v.hookStrength,
      sentimentScore: v.sentimentScore,
      topRecommendation: v.topRecommendation
    })),
    topChannelRecommendations: orchestratorResult.synthesis?.data?.topChannelRecommendations || [],
    nextVideoIdeas: orchestratorResult.synthesis?.data?.nextVideoIdeas || []
  };
}

export async function POST(request: NextRequest) {
  try {
    const body: ChannelAnalyzeRequest = await request.json();

    if (!body.channelId || !body.channelName || !body.videos?.length) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: channelId, channelName, and videos' },
        { status: 400 }
      );
    }

    console.log(`Starting channel analysis for ${body.channelName} with ${body.videos.length} videos`);

    // Run the channel analysis
    const orchestratorResult = await runChannelAnalysis({
      channelId: body.channelId,
      channelName: body.channelName,
      subscriberCount: body.subscriberCount,
      totalViews: body.totalViews,
      videos: body.videos.map(v => ({
        videoId: v.videoId,
        title: v.title,
        publishedAt: v.publishedAt,
        viewCount: v.viewCount,
        likeCount: v.likeCount,
        commentCount: v.commentCount,
        duration: v.duration
      })),
      fetchVideoData,
      synthesizerModel: body.synthesizerModel
    });

    console.log(`Channel analysis completed. Success: ${orchestratorResult.success}, Errors: ${orchestratorResult.errors.length}`);

    // Transform to API response format
    const analysis = transformToChannelAnalysisResult(
      orchestratorResult,
      body.channelId,
      body.channelName,
      body.subscriberCount,
      body.totalViews,
      body.videos
    );

    return NextResponse.json({
      success: true,
      analysis,
      executionTimeMs: orchestratorResult.totalExecutionTimeMs,
      errors: orchestratorResult.errors
    });

  } catch (error: unknown) {
    console.error('Channel analysis error:', error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error during channel analysis'
      },
      { status: 500 }
    );
  }
}
