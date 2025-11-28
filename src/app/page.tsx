'use client';

import { useState, useCallback, useEffect } from 'react';
import { ScrapedData, DeepAnalysisResult, AnalysisProgress, AIModel, AI_MODELS, ChannelInfo, ChannelAnalysisResult } from '@/lib/types';
import { extractVideoId, extractChannelIdentifier, formatDuration } from '@/lib/utils';
import { LoadingState } from '@/components/LoadingState';
import { ResultsDisplay } from '@/components/ResultsDisplay';
import { ChannelResults } from '@/components/ChannelResults';
import { HistoryPanel } from '@/components/HistoryPanel';
import { Youtube, Search, Sparkles, ChevronDown, FileText, MessageSquare, Brain, Zap, BarChart3, Link2, Unlink, Users, Video } from 'lucide-react';

type AnalysisMode = 'video' | 'channel';

export default function Home() {
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('video');
  const [url, setUrl] = useState('');
  const [selectedModel, setSelectedModel] = useState<AIModel>('x-ai/grok-4.1-fast:free');
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress>({ step: 'idle', message: '', progress: 0 });
  const [scrapedData, setScrapedData] = useState<ScrapedData | null>(null);
  const [analysis, setAnalysis] = useState<DeepAnalysisResult | null>(null);
  const [channelInfo, setChannelInfo] = useState<ChannelInfo | null>(null);
  const [channelAnalysis, setChannelAnalysis] = useState<ChannelAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [currentAnalysisId, setCurrentAnalysisId] = useState<string | null>(null);
  const [hasTranscript, setHasTranscript] = useState(false);
  const [hasComments, setHasComments] = useState(false);
  const [analyticsConnected, setAnalyticsConnected] = useState(false);
  const [includeAnalytics, setIncludeAnalytics] = useState(false);

  // Check for OAuth callback messages and analytics connection status
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authSuccess = params.get('auth_success');
    const authError = params.get('auth_error');

    if (authSuccess) {
      setAnalyticsConnected(true);
      setIncludeAnalytics(true);
      // Clean up URL
      window.history.replaceState({}, '', window.location.pathname);
    } else if (authError) {
      setError(`YouTube Analytics: ${authError}`);
      window.history.replaceState({}, '', window.location.pathname);
    }

    // Check if analytics is already connected
    checkAnalyticsConnection();
  }, []);

  const checkAnalyticsConnection = async () => {
    try {
      const response = await fetch('/api/auth/youtube/status');
      if (response.ok) {
        const data = await response.json();
        setAnalyticsConnected(data.connected);
      }
    } catch {
      // Silently fail - not critical
    }
  };

  const handleConnectAnalytics = () => {
    window.location.href = '/api/auth/youtube';
  };

  const handleDisconnectAnalytics = async () => {
    try {
      const response = await fetch('/api/auth/youtube/disconnect', { method: 'POST' });
      if (response.ok) {
        setAnalyticsConnected(false);
        setIncludeAnalytics(false);
      }
    } catch {
      setError('Failed to disconnect YouTube Analytics');
    }
  };

  // Auto-save analysis to Firebase
  const saveToHistory = useCallback(async (
    videoData: ScrapedData,
    analysisResult: DeepAnalysisResult,
    model: string
  ) => {
    try {
      console.log('Saving analysis to history...');
      const response = await fetch('/api/history/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId: videoData.videoId,
          videoTitle: videoData.videoTitle,
          videoChannel: videoData.channelName,
          videoUrl: url,
          modelUsed: model,
          totalComments: videoData.comments.length,
          analysis: analysisResult
        })
      });

      const data = await response.json();
      if (data.success) {
        console.log('Analysis saved with ID:', data.docId);
        setCurrentAnalysisId(data.docId);
      } else {
        console.error('Failed to save analysis:', data.error);
      }
    } catch (error) {
      console.error('Error saving to history:', error);
    }
  }, [url]);

  const handleAnalyze = useCallback(async () => {
    const videoId = extractVideoId(url);
    if (!videoId) { setError('Please enter a valid YouTube URL'); return; }
    setError(null); setAnalysis(null); setScrapedData(null); setCurrentAnalysisId(null);
    setHasTranscript(false); setHasComments(false);

    try {
      setProgress({ step: 'fetching-comments', message: 'Fetching video data and comments...', progress: 10 });
      const scrapeResponse = await fetch('/api/scrape', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, maxComments: 2000 })
      });
      const scrapeData = await scrapeResponse.json();
      if (!scrapeData.success) throw new Error(scrapeData.error || 'Failed to fetch comments');
      let data: ScrapedData = scrapeData.data;
      setHasComments(data.comments.length > 0);
      setProgress({ step: 'fetching-comments', message: `Fetched ${data.comments.length} comments`, progress: 35 });

      setProgress({ step: 'fetching-transcript', message: 'Fetching video transcript...', progress: 45 });
      try {
        const transcriptResponse = await fetch('/api/transcript', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url })
        });
        const transcriptData = await transcriptResponse.json();
        if (transcriptData.success && transcriptData.transcript) {
          data = { ...data, transcript: transcriptData.transcript };
          setHasTranscript(true);
          setProgress({ step: 'fetching-transcript', message: `Transcript loaded: ${transcriptData.transcript.segments.length} segments`, progress: 55 });
        } else {
          setHasTranscript(false);
          setProgress({ step: 'fetching-transcript', message: 'Transcript not available - proceeding with comments only', progress: 55 });
        }
      } catch {
        setProgress({ step: 'fetching-transcript', message: 'Transcript fetch failed - proceeding with comments only', progress: 55 });
      }
      setScrapedData(data);

      // Fetch analytics data if connected and enabled
      let analyticsData = undefined;
      if (includeAnalytics && analyticsConnected) {
        setProgress({ step: 'analyzing', message: 'Fetching YouTube Analytics data...', progress: 60 });
        try {
          const [retentionRes, trafficRes] = await Promise.all([
            fetch(`/api/analytics/retention/${data.videoId}`),
            fetch(`/api/analytics/traffic/${data.videoId}`)
          ]);

          const retentionData = await retentionRes.json();
          const trafficData = await trafficRes.json();

          analyticsData = {
            retention: retentionData.success ? retentionData.data : undefined,
            trafficSources: trafficData.success ? trafficData.trafficSources : undefined,
            demographics: trafficData.success ? trafficData.demographics : undefined
          };

          setProgress({ step: 'analyzing', message: 'Analytics data loaded', progress: 65 });
        } catch (analyticsError) {
          console.warn('Failed to fetch analytics data:', analyticsError);
          // Continue without analytics
        }
      }

      setProgress({ step: 'analyzing', message: `Analyzing with ${AI_MODELS.find(m => m.id === selectedModel)?.name || selectedModel}...`, progress: 70 });
      const analyzeResponse = await fetch('/api/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, model: selectedModel, includeAnalytics, analyticsData })
      });
      const analyzeData = await analyzeResponse.json();
      if (!analyzeData.success) throw new Error(analyzeData.error || 'Analysis failed');

      const analysisResult = analyzeData.analysis;
      setAnalysis(analysisResult);
      setProgress({ step: 'complete', message: 'Analysis complete! Saving to history...', progress: 95 });

      // Auto-save to Firebase
      await saveToHistory(data, analysisResult, selectedModel);

      setProgress({ step: 'complete', message: 'Analysis complete!', progress: 100 });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(message);
      setProgress({ step: 'error', message, progress: 0 });
    }
  }, [url, selectedModel, saveToHistory]);

  const handleLoadFromHistory = useCallback(async (id: string) => {
    setLoadingHistory(true);
    try {
      const response = await fetch(`/api/history/${id}`);
      const data = await response.json();

      if (data.success) {
        // Reconstruct the analysis and video data
        setAnalysis(data.analysis);
        setUrl(data.videoUrl);
        setSelectedModel(data.modelUsed);
        setCurrentAnalysisId(id);

        // Create minimal scraped data for display
        setScrapedData({
          videoId: data.videoId,
          videoTitle: data.videoTitle,
          videoDescription: '',
          channelName: data.videoChannel,
          channelUrl: '',
          viewCount: 0,
          likeCount: 0,
          commentCount: data.totalComments,
          publishedAt: data.createdAt,
          duration: 'PT0S',
          comments: []
        });

        setProgress({ step: 'complete', message: 'Loaded from history', progress: 100 });
      } else {
        setError('Failed to load analysis from history');
      }
    } catch (error) {
      console.error('Error loading from history:', error);
      setError('Failed to load analysis from history');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const handleReset = () => {
    setUrl(''); setProgress({ step: 'idle', message: '', progress: 0 });
    setScrapedData(null); setAnalysis(null); setError(null); setCurrentAnalysisId(null);
    setChannelInfo(null); setChannelAnalysis(null);
  };

  // Channel analysis handler
  const handleChannelAnalyze = useCallback(async () => {
    const identifier = extractChannelIdentifier(url);
    if (!identifier) {
      setError('Please enter a valid YouTube channel URL (e.g., youtube.com/@channelname or youtube.com/channel/...)');
      return;
    }

    setError(null);
    setChannelAnalysis(null);
    setChannelInfo(null);
    setCurrentAnalysisId(null);

    try {
      // Step 1: Get channel info
      setProgress({ step: 'fetching-comments', message: 'Fetching channel information...', progress: 10 });
      const channelResponse = await fetch('/api/channel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      const channelData = await channelResponse.json();
      if (!channelData.success) throw new Error(channelData.error || 'Failed to fetch channel');

      const channel: ChannelInfo = channelData.channel;
      setChannelInfo(channel);
      setProgress({ step: 'fetching-comments', message: `Found channel: ${channel.channelName}`, progress: 20 });

      // Step 2: Get channel videos (10 most recent)
      setProgress({ step: 'fetching-transcript', message: 'Fetching recent videos...', progress: 30 });
      const videosResponse = await fetch(`/api/channel/${channel.channelId}/videos?max=10`);
      const videosData = await videosResponse.json();
      if (!videosData.success) throw new Error(videosData.error || 'Failed to fetch videos');

      const videos = videosData.videos;
      setProgress({ step: 'fetching-transcript', message: `Found ${videos.length} videos to analyze`, progress: 40 });

      // Step 3: Analyze channel (calls the API which uses runChannelAnalysis)
      setProgress({ step: 'analyzing', message: 'Analyzing channel (this may take 2-5 minutes)...', progress: 50 });

      const analyzeResponse = await fetch('/api/channel/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: channel.channelId,
          channelName: channel.channelName,
          subscriberCount: channel.subscriberCount,
          totalViews: channel.viewCount,
          videos: videos,
          synthesizerModel: selectedModel
        })
      });

      const analyzeData = await analyzeResponse.json();
      if (!analyzeData.success) throw new Error(analyzeData.error || 'Channel analysis failed');

      setChannelAnalysis(analyzeData.analysis);
      setProgress({ step: 'complete', message: 'Channel analysis complete!', progress: 100 });

    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(message);
      setProgress({ step: 'error', message, progress: 0 });
    }
  }, [url, selectedModel]);

  const isLoading = ['fetching-comments', 'fetching-transcript', 'analyzing'].includes(progress.step) || loadingHistory;

  // Group models by category
  const freeModels = AI_MODELS.filter(m => m.category === 'free');
  const paidModels = AI_MODELS.filter(m => m.category === 'paid');

  return (
    <main className="min-h-screen">
      <header className="border-b border-slate-800/50 bg-slate-900/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 cursor-pointer" onClick={handleReset}>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-violet-500 flex items-center justify-center">
                <Youtube className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold font-display text-white">YouTube Deep Analyzer</h1>
                <p className="text-xs text-slate-400">Comments + Transcript AI Analysis</p>
              </div>
            </div>
            {analysis && <button onClick={handleReset} className="text-sm text-slate-400 hover:text-white transition-colors">← New Analysis</button>}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {(progress.step === 'idle' || progress.step === 'error') && !analysis && (
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-12">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-sm mb-6">
                <Sparkles className="w-4 h-4" />Now with Transcript Analysis
              </div>
              <h2 className="text-4xl md:text-5xl font-bold font-display text-white mb-4">
                Understand Your<span className="gradient-text"> Audience Deeply</span>
              </h2>
              <p className="text-lg text-slate-400 max-w-2xl mx-auto">
                Analyze YouTube comments AND video transcript together. Get insights on hook effectiveness, script structure, content gaps, and what your viewers really think.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <FeatureCard icon={<MessageSquare className="w-5 h-5" />} title="Comments" description="Up to 2,000 comments" />
              <FeatureCard icon={<FileText className="w-5 h-5" />} title="Transcript" description="Full video script" />
              <FeatureCard icon={<Brain className="w-5 h-5" />} title="AI Analysis" description="Deep correlation" />
              <FeatureCard icon={<Zap className="w-5 h-5" />} title="Insights" description="Actionable results" />
            </div>

            <div className="glass-card p-6">
              <div className="space-y-4">
                {/* Mode Toggle */}
                <div className="flex items-center justify-center gap-2 p-1 rounded-xl bg-slate-800/50 border border-slate-700">
                  <button
                    onClick={() => setAnalysisMode('video')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      analysisMode === 'video'
                        ? 'bg-sky-500 text-white'
                        : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    Single Video
                  </button>
                  <button
                    onClick={() => setAnalysisMode('channel')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      analysisMode === 'channel'
                        ? 'bg-violet-500 text-white'
                        : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Full Channel
                  </button>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    {analysisMode === 'video' ? 'YouTube Video URL' : 'YouTube Channel URL'}
                  </label>
                  <div className="relative">
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder={analysisMode === 'video'
                        ? 'https://youtube.com/watch?v=...'
                        : 'https://youtube.com/@channelname or /channel/...'
                      }
                      className="w-full px-4 py-3 pl-12 rounded-xl bg-slate-800/50 border border-slate-700 text-white placeholder-slate-500 focus:border-sky-500 transition-colors"
                      disabled={isLoading}
                    />
                    {analysisMode === 'video' ? (
                      <Youtube className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    ) : (
                      <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  {analysisMode === 'channel' && (
                    <p className="text-xs text-slate-500 mt-2">
                      Analyzes 10 most recent videos to identify channel trends and content strategy opportunities.
                    </p>
                  )}
                </div>

                {/* YouTube Analytics Connection */}
                <div className="p-4 rounded-xl bg-slate-800/30 border border-slate-700/50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${analyticsConnected ? 'bg-green-500/20' : 'bg-slate-700/50'}`}>
                        <BarChart3 className={`w-5 h-5 ${analyticsConnected ? 'text-green-400' : 'text-slate-400'}`} />
                      </div>
                      <div>
                        <div className="font-medium text-white text-sm">YouTube Analytics</div>
                        <div className="text-xs text-slate-400">
                          {analyticsConnected ? 'Connected - retention & traffic data available' : 'Connect to analyze retention curves & traffic sources'}
                        </div>
                      </div>
                    </div>
                    {analyticsConnected ? (
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={includeAnalytics}
                            onChange={(e) => setIncludeAnalytics(e.target.checked)}
                            className="w-4 h-4 rounded bg-slate-700 border-slate-600 text-sky-500 focus:ring-sky-500"
                          />
                          <span className="text-sm text-slate-300">Include</span>
                        </label>
                        <button
                          onClick={handleDisconnectAnalytics}
                          className="p-2 rounded-lg hover:bg-slate-700/50 text-slate-400 hover:text-red-400 transition-colors"
                          title="Disconnect"
                        >
                          <Unlink className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={handleConnectAnalytics}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-sky-500/20 text-sky-400 hover:bg-sky-500/30 transition-colors text-sm"
                      >
                        <Link2 className="w-4 h-4" />
                        Connect
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">AI Model</label>
                  <div className="relative">
                    <button onClick={() => setShowModelDropdown(!showModelDropdown)}
                      className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700 text-white text-left flex items-center justify-between hover:border-slate-600 transition-colors"
                      disabled={isLoading}>
                      <div>
                        <span className="font-medium">{AI_MODELS.find(m => m.id === selectedModel)?.name}</span>
                        <span className="text-slate-500 text-sm ml-2">
                          ({AI_MODELS.find(m => m.id === selectedModel)?.contextWindow})
                        </span>
                        {AI_MODELS.find(m => m.id === selectedModel)?.category === 'free' && (
                          <span className="ml-2 px-2 py-0.5 rounded text-xs bg-green-500/20 text-green-400">FREE</span>
                        )}
                      </div>
                      <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${showModelDropdown ? 'rotate-180' : ''}`} />
                    </button>
                    {showModelDropdown && (
                      <div className="absolute top-full left-0 right-0 mt-2 py-2 rounded-xl bg-slate-800 border border-slate-700 shadow-xl z-10 max-h-96 overflow-y-auto">
                        <div className="px-4 py-2 text-xs font-semibold text-sky-400 uppercase tracking-wider">Free Models</div>
                        {freeModels.map(model => (
                          <button key={model.id} onClick={() => { setSelectedModel(model.id); setShowModelDropdown(false); }}
                            className={`w-full px-4 py-3 text-left hover:bg-slate-700/50 transition-colors ${selectedModel === model.id ? 'bg-slate-700/30' : ''}`}>
                            <div className="flex items-center gap-2">
                              <div className="font-medium text-white">{model.name}</div>
                              <span className="px-2 py-0.5 rounded text-xs bg-green-500/20 text-green-400">FREE</span>
                            </div>
                            <div className="text-sm text-slate-400">{model.description} • {model.contextWindow}</div>
                          </button>
                        ))}
                        <div className="px-4 py-2 text-xs font-semibold text-violet-400 uppercase tracking-wider mt-2">Paid Models</div>
                        {paidModels.map(model => (
                          <button key={model.id} onClick={() => { setSelectedModel(model.id); setShowModelDropdown(false); }}
                            className={`w-full px-4 py-3 text-left hover:bg-slate-700/50 transition-colors ${selectedModel === model.id ? 'bg-slate-700/30' : ''}`}>
                            <div className="font-medium text-white">{model.name}</div>
                            <div className="text-sm text-slate-400">{model.description} • {model.contextWindow}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {error && <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>}

                <button
                  onClick={analysisMode === 'video' ? handleAnalyze : handleChannelAnalyze}
                  disabled={!url || isLoading}
                  className={`w-full py-4 rounded-xl font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all ${
                    analysisMode === 'video'
                      ? 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500'
                      : 'bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-400 hover:to-purple-500'
                  }`}
                >
                  <Search className="w-5 h-5" />
                  {analysisMode === 'video' ? 'Analyze Video' : 'Analyze Channel'}
                </button>
              </div>
            </div>

            <p className="text-center text-sm text-slate-500 mt-6">
              Analysis typically takes 2-5 minutes depending on comment count.<br />
              Requires YouTube Data API and OpenRouter API keys configured.
            </p>
          </div>
        )}

        {isLoading && <LoadingState progress={progress} hasTranscript={hasTranscript} hasComments={hasComments} />}
        {analysis && scrapedData && (
          <ResultsDisplay analysis={analysis} videoData={{
            videoTitle: scrapedData.videoTitle, channelName: scrapedData.channelName,
            viewCount: scrapedData.viewCount, likeCount: scrapedData.likeCount,
            commentCount: scrapedData.commentCount, duration: formatDuration(scrapedData.duration)
          }} />
        )}
        {channelAnalysis && (
          <ChannelResults analysis={channelAnalysis} />
        )}
      </div>

      {/* History Panel */}
      <HistoryPanel onSelectAnalysis={handleLoadFromHistory} isLoading={loadingHistory} />

      <footer className="border-t border-slate-800/50 mt-auto">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="text-center text-sm text-slate-500">
            Built for content creators who want to deeply understand their audience.<br />
            Powered by YouTube Data API, OpenRouter, Firebase, and Next.js.
          </div>
        </div>
      </footer>
    </main>
  );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="glass-card p-4 text-center">
      <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center mx-auto mb-2 text-sky-400">{icon}</div>
      <div className="font-medium text-white text-sm">{title}</div>
      <div className="text-xs text-slate-400">{description}</div>
    </div>
  );
}
