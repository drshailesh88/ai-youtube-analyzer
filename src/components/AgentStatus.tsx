'use client';

import { AgentType } from '@/lib/agents/config';
import {
  Sparkles,
  MessageSquare,
  FileText,
  Brain,
  Zap,
  HelpCircle,
  AlertTriangle,
  BarChart3,
  TrendingUp,
  Loader2,
  CheckCircle
} from 'lucide-react';

export interface AgentInfo {
  type: AgentType;
  name: string;
  description: string;
  icon: React.ReactNode;
  model: string;
  category: 'transcript' | 'comments' | 'analytics' | 'synthesis';
}

// Agent definitions with their display info
export const AGENT_INFO: AgentInfo[] = [
  {
    type: 'hook',
    name: 'Hook Analyzer',
    description: 'Analyzes video opening effectiveness',
    icon: <Zap className="w-4 h-4" />,
    model: 'Gemini Flash',
    category: 'transcript',
  },
  {
    type: 'pacing',
    name: 'Pacing Analyzer',
    description: 'Measures words-per-minute flow',
    icon: <BarChart3 className="w-4 h-4" />,
    model: 'Gemini Flash',
    category: 'transcript',
  },
  {
    type: 'structure',
    name: 'Structure Analyzer',
    description: 'Breaks down video sections',
    icon: <FileText className="w-4 h-4" />,
    model: 'Gemini Flash',
    category: 'transcript',
  },
  {
    type: 'sentiment',
    name: 'Sentiment Analyzer',
    description: 'Gauges audience emotion',
    icon: <Sparkles className="w-4 h-4" />,
    model: 'Grok 4.1',
    category: 'comments',
  },
  {
    type: 'painPoints',
    name: 'Pain Points Finder',
    description: 'Identifies viewer frustrations',
    icon: <AlertTriangle className="w-4 h-4" />,
    model: 'GLM 4.5',
    category: 'comments',
  },
  {
    type: 'questions',
    name: 'Questions Extractor',
    description: 'Finds viewer questions',
    icon: <HelpCircle className="w-4 h-4" />,
    model: 'GPT-OSS',
    category: 'comments',
  },
  {
    type: 'synthesizer',
    name: 'Synthesizer',
    description: 'Combines all insights',
    icon: <Brain className="w-4 h-4" />,
    model: 'User Selected',
    category: 'synthesis',
  },
];

interface AgentStatusProps {
  isAnalyzing: boolean;
  hasTranscript: boolean;
  hasComments: boolean;
}

export function AgentStatus({ isAnalyzing, hasTranscript, hasComments }: AgentStatusProps) {
  // Filter agents based on available data
  const activeAgents = AGENT_INFO.filter(agent => {
    if (agent.category === 'transcript') return hasTranscript;
    if (agent.category === 'comments') return hasComments;
    if (agent.category === 'synthesis') return true;
    return false;
  });

  const transcriptAgents = activeAgents.filter(a => a.category === 'transcript');
  const commentAgents = activeAgents.filter(a => a.category === 'comments');
  const synthesisAgent = activeAgents.find(a => a.category === 'synthesis');

  return (
    <div className="mt-6 p-4 rounded-xl bg-slate-800/30 border border-slate-700/50">
      <div className="flex items-center gap-2 mb-4">
        <Brain className="w-5 h-5 text-violet-400" />
        <h3 className="text-sm font-semibold text-white">Parallel Agent Pipeline</h3>
        {isAnalyzing && (
          <span className="ml-auto text-xs text-sky-400 flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" />
            Running...
          </span>
        )}
      </div>

      <div className="space-y-4">
        {/* Transcript Agents */}
        {transcriptAgents.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-xs font-medium text-sky-400 uppercase tracking-wider">
                Transcript Analysis
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {transcriptAgents.map((agent) => (
                <AgentCard key={agent.type} agent={agent} isAnalyzing={isAnalyzing} />
              ))}
            </div>
          </div>
        )}

        {/* Comment Agents */}
        {commentAgents.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-xs font-medium text-emerald-400 uppercase tracking-wider">
                Comment Analysis
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {commentAgents.map((agent) => (
                <AgentCard key={agent.type} agent={agent} isAnalyzing={isAnalyzing} />
              ))}
            </div>
          </div>
        )}

        {/* Flow Arrow */}
        <div className="flex justify-center py-1">
          <div className="flex flex-col items-center text-slate-500">
            <div className="w-px h-4 bg-gradient-to-b from-slate-600 to-violet-500/50" />
            <TrendingUp className="w-4 h-4 text-violet-400" />
            <div className="w-px h-4 bg-gradient-to-b from-violet-500/50 to-slate-600" />
          </div>
        </div>

        {/* Synthesizer */}
        {synthesisAgent && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Brain className="w-3.5 h-3.5 text-violet-400" />
              <span className="text-xs font-medium text-violet-400 uppercase tracking-wider">
                Synthesis
              </span>
            </div>
            <AgentCard agent={synthesisAgent} isAnalyzing={isAnalyzing} isSynthesizer />
          </div>
        )}
      </div>

      {/* Agent Count */}
      <div className="mt-4 pt-3 border-t border-slate-700/50 flex justify-between text-xs text-slate-500">
        <span>{activeAgents.length - 1} agents running in parallel</span>
        <span>Multi-LLM: 4 providers</span>
      </div>
    </div>
  );
}

function AgentCard({
  agent,
  isAnalyzing,
  isSynthesizer = false
}: {
  agent: AgentInfo;
  isAnalyzing: boolean;
  isSynthesizer?: boolean;
}) {
  return (
    <div
      className={`
        p-2.5 rounded-lg border transition-all duration-300
        ${isAnalyzing
          ? 'bg-slate-700/30 border-slate-600/50 animate-pulse'
          : 'bg-slate-800/50 border-slate-700/30'
        }
        ${isSynthesizer ? 'col-span-3' : ''}
      `}
    >
      <div className="flex items-center gap-2">
        <div className={`
          w-6 h-6 rounded-md flex items-center justify-center
          ${isAnalyzing
            ? 'bg-sky-500/20 text-sky-400'
            : 'bg-slate-700/50 text-slate-400'
          }
        `}>
          {isAnalyzing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            agent.icon
          )}
        </div>
        <div className="flex-grow min-w-0">
          <div className="text-xs font-medium text-white truncate">{agent.name}</div>
          <div className="text-[10px] text-slate-500 truncate">{agent.model}</div>
        </div>
        {!isAnalyzing && (
          <CheckCircle className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
        )}
      </div>
    </div>
  );
}

// Compact version for inline display
export function AgentStatusCompact({ agentCount }: { agentCount: number }) {
  return (
    <div className="flex items-center gap-2 text-xs text-slate-400">
      <div className="flex -space-x-1">
        <div className="w-5 h-5 rounded-full bg-sky-500/20 border border-slate-700 flex items-center justify-center">
          <FileText className="w-2.5 h-2.5 text-sky-400" />
        </div>
        <div className="w-5 h-5 rounded-full bg-emerald-500/20 border border-slate-700 flex items-center justify-center">
          <MessageSquare className="w-2.5 h-2.5 text-emerald-400" />
        </div>
        <div className="w-5 h-5 rounded-full bg-violet-500/20 border border-slate-700 flex items-center justify-center">
          <Brain className="w-2.5 h-2.5 text-violet-400" />
        </div>
      </div>
      <span>{agentCount} agents</span>
    </div>
  );
}
