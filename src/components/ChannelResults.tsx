'use client';

import { useState } from 'react';
import { ChannelAnalysisResult } from '@/lib/types';
import {
  Users, TrendingUp, TrendingDown, BarChart3, Lightbulb, Video,
  ThumbsUp, MessageSquare, Eye, Calendar, Target, Sparkles,
  ChevronDown, ChevronUp, Download, AlertTriangle, CheckCircle
} from 'lucide-react';
import { formatNumber } from '@/lib/utils';

interface ChannelResultsProps {
  analysis: ChannelAnalysisResult;
}

type TabId = 'overview' | 'videos' | 'strategy' | 'recommendations';

function StatCard({ label, value, icon, color, subtext }: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  subtext?: string;
}) {
  return (
    <div className="glass-card p-4 card-hover">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: color + '20' }}>
          <span style={{ color }}>{icon}</span>
        </div>
        <div>
          <div className="text-2xl font-bold font-display text-white">{value}</div>
          <div className="text-xs text-slate-400">{label}</div>
          {subtext && <div className="text-xs text-slate-500 mt-0.5">{subtext}</div>}
        </div>
      </div>
    </div>
  );
}

function TrendBadge({ trend }: { trend: 'growing' | 'stable' | 'declining' | 'rising' | 'accelerating' | 'steady' | 'slowing' }) {
  const isPositive = ['growing', 'rising', 'accelerating'].includes(trend);
  const isNeutral = ['stable', 'steady'].includes(trend);

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
      isPositive ? 'bg-green-500/20 text-green-400' :
      isNeutral ? 'bg-slate-500/20 text-slate-400' :
      'bg-red-500/20 text-red-400'
    }`}>
      {isPositive ? <TrendingUp className="w-3 h-3" /> : isNeutral ? null : <TrendingDown className="w-3 h-3" />}
      {trend}
    </span>
  );
}

function VideoCard({ video, rank }: {
  video: { videoId: string; title: string; publishedAt: string; viewCount: number; hookStrength?: number; sentimentScore?: number };
  rank?: number;
}) {
  return (
    <div className="p-4 rounded-xl bg-slate-800/30 border border-slate-700/50">
      <div className="flex items-start gap-3">
        {rank && (
          <div className="w-8 h-8 rounded-lg bg-violet-500/20 flex items-center justify-center text-violet-400 font-bold text-sm">
            #{rank}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-white text-sm truncate">{video.title}</h4>
          <div className="flex flex-wrap gap-3 mt-2 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <Eye className="w-3 h-3" />
              {formatNumber(video.viewCount)}
            </span>
            {video.hookStrength && (
              <span className="flex items-center gap-1">
                <Target className="w-3 h-3" />
                Hook: {video.hookStrength}/10
              </span>
            )}
            {video.sentimentScore && (
              <span className="flex items-center gap-1">
                <ThumbsUp className="w-3 h-3" />
                Sentiment: {video.sentimentScore.toFixed(1)}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {new Date(video.publishedAt).toLocaleDateString()}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function CollapsibleSection({ title, icon, children, defaultOpen = false }: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="glass-card overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-4 flex items-center justify-between hover:bg-slate-800/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center text-sky-400">
            {icon}
          </div>
          <h3 className="font-semibold text-white">{title}</h3>
        </div>
        {isOpen ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
      </button>
      {isOpen && <div className="p-4 pt-0 border-t border-slate-700/50">{children}</div>}
    </div>
  );
}

export function ChannelResults({ analysis }: ChannelResultsProps) {
  const [activeTab, setActiveTab] = useState<TabId>('overview');

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'videos', label: 'Video Analysis', icon: <Video className="w-4 h-4" /> },
    { id: 'strategy', label: 'Content Strategy', icon: <Target className="w-4 h-4" /> },
    { id: 'recommendations', label: 'Recommendations', icon: <Lightbulb className="w-4 h-4" /> },
  ];

  const handleExport = () => {
    const dataStr = JSON.stringify(analysis, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `channel-analysis-${analysis.channelInfo.channelId}.json`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card p-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center">
              <Users className="w-8 h-8 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-display text-white">{analysis.channelInfo.channelName}</h2>
              <div className="flex flex-wrap gap-3 mt-2 text-sm text-slate-400">
                <span>{formatNumber(analysis.channelInfo.subscriberCount)} subscribers</span>
                <span>{formatNumber(analysis.channelInfo.viewCount)} total views</span>
                <span>{analysis.metrics.totalVideosAnalyzed} videos analyzed</span>
              </div>
            </div>
          </div>
          <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-300">
            <Download className="w-4 h-4" />Export
          </button>
        </div>
        <div className="mt-4 pt-4 border-t border-slate-700/50 flex flex-wrap gap-3">
          <TrendBadge trend={analysis.metrics.viewsGrowthTrend} />
          <span className="tag tag-info">{analysis.aggregatedSentiment.overall} sentiment</span>
          <span className="text-xs text-slate-500">Analyzed on {new Date(analysis.analyzedAt).toLocaleString()}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg whitespace-nowrap transition-colors ${
              activeTab === tab.id ? 'bg-violet-500/20 text-violet-400' : 'text-slate-400 hover:bg-slate-800/50'
            }`}
          >
            {tab.icon}{tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="animate-fade-in">
        {activeTab === 'overview' && <OverviewTab analysis={analysis} />}
        {activeTab === 'videos' && <VideosTab analysis={analysis} />}
        {activeTab === 'strategy' && <StrategyTab analysis={analysis} />}
        {activeTab === 'recommendations' && <RecommendationsTab analysis={analysis} />}
      </div>
    </div>
  );
}

function OverviewTab({ analysis }: { analysis: ChannelAnalysisResult }) {
  return (
    <div className="space-y-6">
      {/* Key Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Avg Views"
          value={formatNumber(analysis.metrics.averageViews)}
          icon={<Eye className="w-5 h-5" />}
          color="#0ea5e9"
        />
        <StatCard
          label="Avg Likes"
          value={formatNumber(analysis.metrics.averageLikes)}
          icon={<ThumbsUp className="w-5 h-5" />}
          color="#22c55e"
        />
        <StatCard
          label="Avg Comments"
          value={formatNumber(analysis.metrics.averageComments)}
          icon={<MessageSquare className="w-5 h-5" />}
          color="#f59e0b"
        />
        <StatCard
          label="Engagement Rate"
          value={`${analysis.metrics.engagementRate.toFixed(2)}%`}
          icon={<TrendingUp className="w-5 h-5" />}
          color="#8b5cf6"
        />
      </div>

      {/* Trends Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-violet-400" />
            Hook Performance
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-sm">Average Hook Strength</span>
              <span className="font-bold text-white">{analysis.trends.hookPatterns.averageHookStrength.toFixed(1)}/10</span>
            </div>
            <div className="text-sm">
              <span className="text-slate-400">Most Effective Types: </span>
              <span className="text-white">
                {analysis.trends.hookPatterns.mostEffectiveHookTypes.join(', ') || 'Not determined'}
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-sky-400" />
            Posting Patterns
          </h3>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Posts per Month</span>
              <span className="text-white">{analysis.trends.postingPatterns.averagePostsPerMonth}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Best Day to Post</span>
              <span className="text-white">{analysis.trends.postingPatterns.bestDayToPost}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Consistency</span>
              <span className={`${
                analysis.trends.postingPatterns.consistency === 'consistent' ? 'text-green-400' :
                analysis.trends.postingPatterns.consistency === 'irregular' ? 'text-yellow-400' :
                'text-red-400'
              }`}>{analysis.trends.postingPatterns.consistency}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Content Themes */}
      {analysis.trends.contentThemes.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            Content Themes
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {analysis.trends.contentThemes.slice(0, 6).map((theme, i) => (
              <div key={i} className="p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                <div className="font-medium text-white text-sm">{theme.theme}</div>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs text-slate-400">{theme.frequency} videos</span>
                  <TrendBadge trend={theme.trend} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Common Pain Points & Questions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {analysis.commonPainPoints.length > 0 && (
          <div className="glass-card p-6">
            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-400" />
              Common Pain Points
            </h3>
            <div className="space-y-2">
              {analysis.commonPainPoints.slice(0, 5).map((pp, i) => (
                <div key={i} className="p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                  <p className="text-sm text-slate-200">{pp.pain}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Mentioned {pp.frequency}x across {pp.acrossVideos} videos
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {analysis.topKnowledgeGaps.length > 0 && (
          <div className="glass-card p-6">
            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-sky-400" />
              Top Questions
            </h3>
            <div className="space-y-2">
              {analysis.topKnowledgeGaps.slice(0, 5).map((gap, i) => (
                <div key={i} className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/20">
                  <p className="text-sm text-slate-200">{gap.topic}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Asked {gap.totalQuestions}x across {gap.acrossVideos} videos
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function VideosTab({ analysis }: { analysis: ChannelAnalysisResult }) {
  return (
    <div className="space-y-6">
      {/* Top Performers */}
      {analysis.metrics.topPerformingVideos.length > 0 && (
        <CollapsibleSection title="Top Performing Videos" icon={<TrendingUp className="w-5 h-5" />} defaultOpen>
          <div className="space-y-3 mt-4">
            {analysis.metrics.topPerformingVideos.map((video, i) => (
              <VideoCard
                key={video.videoId}
                video={{
                  videoId: video.videoId,
                  title: video.title,
                  publishedAt: video.publishedAt,
                  viewCount: video.viewCount
                }}
                rank={i + 1}
              />
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Under Performers */}
      {analysis.metrics.underperformingVideos.length > 0 && (
        <CollapsibleSection title="Underperforming Videos" icon={<TrendingDown className="w-5 h-5" />}>
          <div className="space-y-3 mt-4">
            {analysis.metrics.underperformingVideos.map((video) => (
              <VideoCard
                key={video.videoId}
                video={{
                  videoId: video.videoId,
                  title: video.title,
                  publishedAt: video.publishedAt,
                  viewCount: video.viewCount
                }}
              />
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* All Analyzed Videos */}
      <CollapsibleSection title={`All Analyzed Videos (${analysis.videoAnalyses.length})`} icon={<Video className="w-5 h-5" />}>
        <div className="space-y-3 mt-4">
          {analysis.videoAnalyses.map((video, i) => (
            <VideoCard key={video.videoId} video={video} rank={i + 1} />
          ))}
        </div>
      </CollapsibleSection>
    </div>
  );
}

function StrategyTab({ analysis }: { analysis: ChannelAnalysisResult }) {
  return (
    <div className="space-y-6">
      {/* Strengths */}
      {analysis.contentStrategy.strengths.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-green-400" />
            Channel Strengths
          </h3>
          <div className="space-y-4">
            {analysis.contentStrategy.strengths.map((s, i) => (
              <div key={i} className="p-4 rounded-lg bg-green-500/10 border border-green-500/20">
                <h4 className="font-medium text-green-400">{s.strength}</h4>
                <p className="text-sm text-slate-300 mt-1">{s.evidence}</p>
                {s.videos.length > 0 && (
                  <p className="text-xs text-slate-500 mt-2">Examples: {s.videos.join(', ')}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Weaknesses */}
      {analysis.contentStrategy.weaknesses.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            Areas for Improvement
          </h3>
          <div className="space-y-4">
            {analysis.contentStrategy.weaknesses.map((w, i) => (
              <div key={i} className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <h4 className="font-medium text-amber-400">{w.weakness}</h4>
                <p className="text-sm text-slate-300 mt-1">{w.evidence}</p>
                <p className="text-sm text-green-400 mt-2">Fix: {w.fix}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Opportunities */}
      {analysis.contentStrategy.opportunities.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-violet-400" />
            Content Opportunities
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {analysis.contentStrategy.opportunities.map((o, i) => (
              <div key={i} className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-medium text-violet-400">{o.opportunity}</h4>
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    o.estimatedImpact === 'high' ? 'bg-green-500/20 text-green-400' :
                    o.estimatedImpact === 'medium' ? 'bg-amber-500/20 text-amber-400' :
                    'bg-slate-500/20 text-slate-400'
                  }`}>{o.estimatedImpact}</span>
                </div>
                <p className="text-sm text-slate-300 mt-2">{o.audienceDemand}</p>
                <p className="text-sm text-sky-400 mt-2">Suggested: "{o.suggestedTitle}"</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Content Gaps */}
      {analysis.contentStrategy.contentGaps.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-sky-400" />
            Content Gaps
          </h3>
          <div className="space-y-3">
            {analysis.contentStrategy.contentGaps.map((gap, i) => (
              <div key={i} className="p-3 rounded-lg bg-slate-800/30 border border-slate-700/50 flex items-center justify-between">
                <div>
                  <span className="text-white text-sm">{gap.topic}</span>
                  <p className="text-xs text-slate-500 mt-1">{gap.competitorCoverage}</p>
                </div>
                <div className="flex items-center gap-1 text-sm">
                  <span className="text-slate-400">Interest:</span>
                  <span className="font-bold text-sky-400">{gap.audienceInterest}/10</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RecommendationsTab({ analysis }: { analysis: ChannelAnalysisResult }) {
  return (
    <div className="space-y-6">
      {/* Priority Recommendations */}
      {analysis.topChannelRecommendations.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-sky-400" />
            Top Recommendations
          </h3>
          <div className="space-y-4">
            {analysis.topChannelRecommendations.map((rec, i) => (
              <div key={i} className="p-4 rounded-lg bg-slate-800/30 border border-slate-700/50">
                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-full bg-sky-500/20 flex items-center justify-center text-sky-400 font-bold text-sm flex-shrink-0">
                    {rec.priority}
                  </span>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        rec.category === 'content' ? 'bg-violet-500/20 text-violet-400' :
                        rec.category === 'audience' ? 'bg-green-500/20 text-green-400' :
                        rec.category === 'growth' ? 'bg-amber-500/20 text-amber-400' :
                        'bg-sky-500/20 text-sky-400'
                      }`}>{rec.category}</span>
                    </div>
                    <h4 className="font-medium text-white">{rec.recommendation}</h4>
                    <p className="text-sm text-slate-400 mt-2">{rec.implementation}</p>
                    <p className="text-sm text-green-400 mt-2">Expected Impact: {rec.expectedImpact}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Next Video Ideas */}
      {analysis.nextVideoIdeas.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-violet-400" />
            Next Video Ideas
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {analysis.nextVideoIdeas.map((idea, i) => (
              <div key={i} className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="font-medium text-white text-sm">{idea.title}</h4>
                  <span className={`px-2 py-0.5 rounded text-xs flex-shrink-0 ${
                    idea.predictedPerformance === 'high' ? 'bg-green-500/20 text-green-400' :
                    idea.predictedPerformance === 'medium' ? 'bg-amber-500/20 text-amber-400' :
                    'bg-slate-500/20 text-slate-400'
                  }`}>{idea.predictedPerformance}</span>
                </div>
                <p className="text-sm text-violet-300">Hook: {idea.hook}</p>
                <p className="text-xs text-slate-500 mt-2">Based on: {idea.basedOn}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Strategy Recommendations (from contentStrategy) */}
      {analysis.contentStrategy.recommendations.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-amber-400" />
            Strategy Recommendations
          </h3>
          <div className="space-y-3">
            {analysis.contentStrategy.recommendations.map((rec, i) => (
              <div key={i} className="p-4 rounded-lg bg-slate-800/30 border border-slate-700/50">
                <div className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-400 font-bold text-xs">
                    {rec.priority}
                  </span>
                  <div>
                    <p className="text-white text-sm">{rec.recommendation}</p>
                    <p className="text-xs text-slate-400 mt-1">{rec.implementation}</p>
                    <p className="text-xs text-green-400 mt-1">Impact: {rec.expectedImpact}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
