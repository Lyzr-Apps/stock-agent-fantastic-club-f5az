'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, pauseSchedule, resumeSchedule, updateScheduleMessage, cronToHuman } from '@/lib/scheduler'
import type { Schedule } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import {
  FiTrendingUp,
  FiTrendingDown,
  FiMinus,
  FiSearch,
  FiPlus,
  FiTrash2,
  FiPlay,
  FiClock,
  FiSettings,
  FiList,
  FiHome,
  FiChevronDown,
  FiChevronUp,
  FiMail,
  FiAlertTriangle,
  FiCheckCircle,
  FiXCircle,
  FiRefreshCw,
  FiCalendar,
  FiPause,
  FiActivity,
  FiBarChart2,
  FiLoader,
} from 'react-icons/fi'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MANAGER_AGENT_ID = '699f244ed0323866e4581dd7'
const MARKET_RESEARCH_AGENT_ID = '699f241ff13aaac966413c7a'
const ANALYSIS_COMPOSER_AGENT_ID = '699f241fb803405c3b940627'
const INITIAL_SCHEDULE_ID = '699f2453399dfadeac398da4'

const LS_WATCHLIST = 'stockpulse_watchlist'
const LS_EMAIL = 'stockpulse_email'
const LS_HISTORY = 'stockpulse_history'
const LS_DEPTH = 'stockpulse_depth'

type Screen = 'dashboard' | 'watchlist' | 'history' | 'settings'

// ---------------------------------------------------------------------------
// Interfaces matching the Manager agent JSON response schema
// ---------------------------------------------------------------------------

interface PortfolioOverview {
  overall_sentiment?: string
  bullish_count?: string
  bearish_count?: string
  neutral_count?: string
}

interface StockAnalysis {
  ticker?: string
  current_price?: string
  daily_change?: string
  signal?: string
  confidence?: string
  reasoning?: string[]
  risk_factors?: string[]
  key_news_impact?: string
}

interface AnalysisResult {
  status?: string
  stocks_analyzed?: string[]
  portfolio_overview?: PortfolioOverview
  stock_analyses?: StockAnalysis[]
  risk_alerts?: string[]
  action_items?: string[]
  email_sent?: string
  email_recipient?: string
  briefing_date?: string
  briefing_summary?: string
  error_message?: string
}

interface HistoryEntry {
  date: string
  data: AnalysisResult
}

// ---------------------------------------------------------------------------
// Sample data for preview mode
// ---------------------------------------------------------------------------

const SAMPLE_RESULT: AnalysisResult = {
  status: 'completed',
  stocks_analyzed: ['AAPL', 'TSLA', 'MSFT', 'NVDA', 'AMZN'],
  portfolio_overview: {
    overall_sentiment: 'Cautiously Bullish',
    bullish_count: '3',
    bearish_count: '1',
    neutral_count: '1',
  },
  stock_analyses: [
    {
      ticker: 'AAPL',
      current_price: '$189.84',
      daily_change: '+1.42%',
      signal: 'BUY',
      confidence: 'HIGH',
      reasoning: [
        'Strong iPhone 16 pre-order numbers exceeding analyst expectations',
        'Services revenue continues its upward trajectory with double-digit growth',
        'Technical indicators show bullish crossover on the 50/200 day moving averages',
      ],
      risk_factors: [
        'China regulatory headwinds remain a concern',
        'Premium valuation relative to sector peers',
      ],
    },
    {
      ticker: 'TSLA',
      current_price: '$248.50',
      daily_change: '-2.18%',
      signal: 'HOLD',
      confidence: 'MEDIUM',
      reasoning: [
        'Cybertruck deliveries ramping but below initial forecasts',
        'Energy storage segment growing rapidly at 40% YoY',
        'FSD v12 showing promising real-world performance metrics',
      ],
      risk_factors: [
        'Increasing EV competition from legacy automakers',
        'Margin pressure from aggressive price cuts',
        'CEO distraction risk',
      ],
    },
    {
      ticker: 'MSFT',
      current_price: '$415.20',
      daily_change: '+0.87%',
      signal: 'BUY',
      confidence: 'HIGH',
      reasoning: [
        'Azure cloud revenue growth accelerating driven by AI workloads',
        'Copilot enterprise adoption exceeding internal targets',
        'Strong enterprise spending environment for cloud and security',
      ],
      risk_factors: ['Regulatory scrutiny on AI market dominance', 'High absolute valuation'],
    },
    {
      ticker: 'NVDA',
      current_price: '$875.30',
      daily_change: '+3.24%',
      signal: 'BUY',
      confidence: 'HIGH',
      reasoning: [
        'Blackwell GPU architecture receiving unprecedented demand',
        'Data center revenue continues to set quarterly records',
        'AI training and inference compute demand shows no signs of slowing',
      ],
      risk_factors: [
        'Extreme valuation multiples create downside risk',
        'Export restrictions to China limit TAM',
      ],
    },
    {
      ticker: 'AMZN',
      current_price: '$178.90',
      daily_change: '-0.34%',
      signal: 'SELL',
      confidence: 'LOW',
      reasoning: [
        'AWS growth deceleration raising concerns about market share',
        'Retail margins under pressure from increased competition',
        'Advertising revenue growth rate normalizing',
      ],
      risk_factors: [
        'Antitrust proceedings could force structural changes',
        'Rising fulfillment costs from wage increases',
      ],
    },
  ],
  risk_alerts: [
    'Federal Reserve meeting next week -- potential rate decision volatility',
    'Geopolitical tensions in the Middle East could impact energy prices',
    'Q4 earnings season begins in 2 weeks -- expect increased sector rotation',
  ],
  action_items: [
    'Consider adding to NVDA position on any pullback below $850',
    'Set stop-loss for AMZN at $172 to limit downside',
    'Review TSLA position sizing given elevated volatility',
    'Monitor AAPL closely ahead of Q4 earnings report',
  ],
  email_sent: 'true',
  email_recipient: 'investor@example.com',
  briefing_date: '2025-02-25',
  briefing_summary:
    'Market conditions remain constructive with technology sector leading gains. Portfolio shows a cautiously bullish tilt with 3 buy signals, 1 hold, and 1 sell recommendation. Key risk: Fed meeting next week.',
}

// ---------------------------------------------------------------------------
// Markdown renderer
// ---------------------------------------------------------------------------

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-medium">
        {part}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-medium text-sm mt-3 mb-1 tracking-widest uppercase text-foreground">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-medium text-base mt-3 mb-1 tracking-widest uppercase text-foreground">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-medium text-lg mt-4 mb-2 tracking-widest uppercase text-foreground">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm text-muted-foreground">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm text-muted-foreground">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm text-muted-foreground">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// ErrorBoundary
// ---------------------------------------------------------------------------

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-medium mb-2 tracking-widest uppercase">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-6 py-2 bg-primary text-primary-foreground text-sm tracking-widest uppercase"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getSignalBg(signal: string): string {
  const s = (signal ?? '').toUpperCase()
  if (s === 'BUY') return 'bg-emerald-400/10 border-emerald-400/30 text-emerald-400'
  if (s === 'SELL') return 'bg-red-400/10 border-red-400/30 text-red-400'
  return 'bg-amber-400/10 border-amber-400/30 text-amber-400'
}

function getChangeIcon(change: string) {
  if (!change) return <FiMinus className="w-4 h-4" />
  if (change.startsWith('+') || parseFloat(change.replace(/[^0-9.\-]/g, '')) > 0) {
    return <FiTrendingUp className="w-4 h-4 text-emerald-400" />
  }
  if (change.startsWith('-') || parseFloat(change.replace(/[^0-9.\-]/g, '')) < 0) {
    return <FiTrendingDown className="w-4 h-4 text-red-400" />
  }
  return <FiMinus className="w-4 h-4 text-muted-foreground" />
}

function getChangeColor(change: string): string {
  if (!change) return 'text-muted-foreground'
  if (change.startsWith('+') || parseFloat(change.replace(/[^0-9.\-]/g, '')) > 0) return 'text-emerald-400'
  if (change.startsWith('-') || parseFloat(change.replace(/[^0-9.\-]/g, '')) < 0) return 'text-red-400'
  return 'text-muted-foreground'
}

// ---------------------------------------------------------------------------
// Sidebar Navigation
// ---------------------------------------------------------------------------

function SidebarNav({
  activeScreen,
  onNavigate,
}: {
  activeScreen: Screen
  onNavigate: (s: Screen) => void
}) {
  const items: { id: Screen; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <FiHome className="w-5 h-5" /> },
    { id: 'watchlist', label: 'Watchlist', icon: <FiList className="w-5 h-5" /> },
    { id: 'history', label: 'History', icon: <FiClock className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <FiSettings className="w-5 h-5" /> },
  ]

  return (
    <aside className="fixed left-0 top-0 bottom-0 w-60 bg-card border-r border-border flex flex-col z-40">
      <div className="p-6 pb-4">
        <div className="flex items-center gap-3 mb-1">
          <FiActivity className="w-6 h-6 text-primary" />
          <h1 className="text-xl font-medium tracking-widest uppercase text-foreground">StockPulse</h1>
        </div>
        <div className="h-px bg-primary/40 mt-4" />
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={cn(
              'w-full flex items-center gap-3 px-4 py-3 text-sm tracking-widest uppercase transition-all duration-200',
              activeScreen === item.id
                ? 'bg-primary/10 text-primary border-l-2 border-primary'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50 border-l-2 border-transparent'
            )}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-border">
        <p className="text-xs tracking-widest uppercase text-muted-foreground mb-2">Agents</p>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/60" />
            <span className="tracking-wider">Manager</span>
            <span className="ml-auto text-[10px] opacity-50 font-mono">{MANAGER_AGENT_ID.slice(-6)}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/60" />
            <span className="tracking-wider">Research</span>
            <span className="ml-auto text-[10px] opacity-50 font-mono">{MARKET_RESEARCH_AGENT_ID.slice(-6)}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/60" />
            <span className="tracking-wider">Composer</span>
            <span className="ml-auto text-[10px] opacity-50 font-mono">{ANALYSIS_COMPOSER_AGENT_ID.slice(-6)}</span>
          </div>
        </div>
      </div>
    </aside>
  )
}

// ---------------------------------------------------------------------------
// Stock Card Component
// ---------------------------------------------------------------------------

function StockCard({ stock }: { stock: StockAnalysis }) {
  const [expanded, setExpanded] = useState(false)
  const reasoning = Array.isArray(stock?.reasoning) ? stock.reasoning : []
  const risks = Array.isArray(stock?.risk_factors) ? stock.risk_factors : []

  return (
    <Card className="group hover:border-primary/30 transition-all duration-300">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-lg font-medium tracking-widest text-foreground">{stock?.ticker ?? '--'}</p>
            <p className="text-xl font-medium text-foreground mt-1">{stock?.current_price ?? '--'}</p>
          </div>
          <div className="text-right">
            <Badge variant="outline" className={cn('tracking-widest uppercase text-xs px-3 py-1 border', getSignalBg(stock?.signal ?? ''))}>
              {stock?.signal ?? 'N/A'}
            </Badge>
            <div className={cn('flex items-center gap-1 mt-2 justify-end text-sm', getChangeColor(stock?.daily_change ?? ''))}>
              {getChangeIcon(stock?.daily_change ?? '')}
              <span>{stock?.daily_change ?? '--'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs tracking-widest uppercase text-muted-foreground">
            Confidence: {stock?.confidence ?? 'N/A'}
          </span>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-primary tracking-wider flex items-center gap-1 hover:opacity-80 transition-opacity"
          >
            {expanded ? 'Less' : 'Details'}
            {expanded ? <FiChevronUp className="w-3 h-3" /> : <FiChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {expanded && (
          <div className="mt-4 pt-4 border-t border-border space-y-4">
            {reasoning.length > 0 && (
              <div>
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-2">Reasoning</p>
                <ul className="space-y-1.5">
                  {reasoning.map((r, i) => (
                    <li key={i} className="text-xs text-muted-foreground flex items-start gap-2">
                      <span className="text-primary mt-0.5 shrink-0">--</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {risks.length > 0 && (
              <div>
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-2">Risk Factors</p>
                <ul className="space-y-1.5">
                  {risks.map((r, i) => (
                    <li key={i} className="text-xs text-red-400/80 flex items-start gap-2">
                      <FiAlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {stock?.key_news_impact && (
              <div>
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-2">News Impact</p>
                <p className="text-xs text-muted-foreground">{stock.key_news_impact}</p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Dashboard Screen
// ---------------------------------------------------------------------------

function DashboardScreen({
  analysisData,
  loading,
  error,
  statusMsg,
  onRunAnalysis,
  watchlist,
  sampleMode,
  activeAgentId,
}: {
  analysisData: AnalysisResult | null
  loading: boolean
  error: string | null
  statusMsg: string | null
  onRunAnalysis: () => void
  watchlist: string[]
  sampleMode: boolean
  activeAgentId: string | null
}) {
  const data = sampleMode ? SAMPLE_RESULT : analysisData
  const stocks = Array.isArray(data?.stock_analyses) ? data.stock_analyses : []
  const alerts = Array.isArray(data?.risk_alerts) ? data.risk_alerts : []
  const actions = Array.isArray(data?.action_items) ? data.action_items : []
  const overview = data?.portfolio_overview
  const bullish = parseInt(overview?.bullish_count ?? '0', 10) || 0
  const bearish = parseInt(overview?.bearish_count ?? '0', 10) || 0
  const neutral = parseInt(overview?.neutral_count ?? '0', 10) || 0
  const total = bullish + bearish + neutral || 1

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-medium tracking-widest uppercase text-foreground">Dashboard</h2>
          {data?.briefing_date && (
            <p className="text-xs text-muted-foreground tracking-wider mt-1">
              Last analysis: {data.briefing_date}
            </p>
          )}
          {!data && !loading && (
            <p className="text-xs text-muted-foreground tracking-wider mt-1">No analysis data yet</p>
          )}
        </div>
        <Button
          onClick={onRunAnalysis}
          disabled={loading || watchlist.length === 0}
          className="tracking-widest uppercase text-xs px-6 py-2 gap-2"
        >
          {loading ? (
            <>
              <FiLoader className="w-4 h-4 animate-spin" />
              Analyzing...
            </>
          ) : (
            <>
              <FiPlay className="w-4 h-4" />
              Run Analysis Now
            </>
          )}
        </Button>
      </div>

      {/* Active agent indicator */}
      {loading && activeAgentId && (
        <div className="flex items-center gap-2 text-xs text-primary tracking-wider">
          <FiLoader className="w-3 h-3 animate-spin" />
          <span>Agent {activeAgentId.slice(-6)} is processing your request...</span>
        </div>
      )}

      {/* Status / Error messages */}
      {error && (
        <div className="flex items-center gap-3 p-4 bg-red-400/5 border border-red-400/20 text-red-400">
          <FiXCircle className="w-5 h-5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium tracking-wider">Analysis Failed</p>
            <p className="text-xs mt-0.5 opacity-80">{error}</p>
          </div>
        </div>
      )}
      {statusMsg && !error && (
        <div className="flex items-center gap-3 p-4 bg-emerald-400/5 border border-emerald-400/20 text-emerald-400">
          <FiCheckCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm tracking-wider">{statusMsg}</p>
        </div>
      )}

      {/* Empty state */}
      {!data && !loading && (
        <Card className="border-dashed">
          <CardContent className="py-16 text-center">
            <FiBarChart2 className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
            <p className="text-lg font-medium tracking-widest uppercase text-foreground mb-2">No Analysis Data</p>
            <p className="text-sm text-muted-foreground tracking-wider max-w-md mx-auto">
              {watchlist.length === 0
                ? 'Add stocks to your watchlist first, then run an analysis to see your personalized daily briefing.'
                : 'Click "Run Analysis Now" to generate your first daily stock briefing.'}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Skeleton loaders */}
      {loading && !data && (
        <div className="space-y-6">
          <Skeleton className="h-20 w-full" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48 w-full" />
            ))}
          </div>
        </div>
      )}

      {/* Data display */}
      {data && (
        <>
          {/* Portfolio Overview Bar */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Portfolio Sentiment</p>
                  <p className="text-lg font-medium tracking-wider text-foreground">
                    {overview?.overall_sentiment ?? 'N/A'}
                  </p>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <p className="text-2xl font-medium text-emerald-400">{bullish}</p>
                    <p className="text-[10px] tracking-widest uppercase text-muted-foreground">Bullish</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-medium text-amber-400">{neutral}</p>
                    <p className="text-[10px] tracking-widest uppercase text-muted-foreground">Neutral</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-medium text-red-400">{bearish}</p>
                    <p className="text-[10px] tracking-widest uppercase text-muted-foreground">Bearish</p>
                  </div>
                </div>
              </div>
              {/* Sentiment distribution bar */}
              <div className="w-full h-2 bg-secondary flex overflow-hidden">
                <div className="bg-emerald-400 h-full transition-all duration-500" style={{ width: `${(bullish / total) * 100}%` }} />
                <div className="bg-amber-400 h-full transition-all duration-500" style={{ width: `${(neutral / total) * 100}%` }} />
                <div className="bg-red-400 h-full transition-all duration-500" style={{ width: `${(bearish / total) * 100}%` }} />
              </div>
            </CardContent>
          </Card>

          {/* Briefing summary */}
          {data?.briefing_summary && (
            <Card>
              <CardContent className="p-6">
                <p className="text-xs tracking-widest uppercase text-muted-foreground mb-3">Daily Briefing</p>
                {renderMarkdown(data.briefing_summary)}
              </CardContent>
            </Card>
          )}

          {/* Stock cards grid */}
          <div>
            <p className="text-xs tracking-widest uppercase text-muted-foreground mb-4">
              Stock Analyses ({stocks.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {stocks.map((stock, idx) => (
                <StockCard key={stock?.ticker ?? idx} stock={stock} />
              ))}
            </div>
          </div>

          {/* Risk alerts & Action items */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {alerts.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-xs tracking-widest uppercase flex items-center gap-2 font-medium">
                    <FiAlertTriangle className="w-4 h-4 text-amber-400" />
                    Risk Alerts
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {alerts.map((alert, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 bg-secondary/50">
                      <span className="text-amber-400 mt-0.5 text-xs">--</span>
                      <p className="text-sm text-muted-foreground">{alert}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
            {actions.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-xs tracking-widest uppercase flex items-center gap-2 font-medium">
                    <FiCheckCircle className="w-4 h-4 text-primary" />
                    Action Items
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {actions.map((action, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 bg-secondary/50">
                      <span className="text-primary mt-0.5 text-xs">{i + 1}.</span>
                      <p className="text-sm text-muted-foreground">{action}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Email delivery status */}
          {data?.email_sent && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground tracking-wider">
              <FiMail className="w-3.5 h-3.5" />
              <span>
                Email {data.email_sent === 'true' ? 'sent' : 'status: ' + data.email_sent}
                {data.email_recipient ? ` to ${data.email_recipient}` : ''}
              </span>
            </div>
          )}

          {/* Error message from agent */}
          {data?.error_message && (
            <div className="flex items-center gap-2 text-xs text-red-400 tracking-wider p-3 bg-red-400/5 border border-red-400/20">
              <FiXCircle className="w-3.5 h-3.5" />
              <span>{data.error_message}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Watchlist Screen
// ---------------------------------------------------------------------------

function WatchlistScreen({
  watchlist,
  onAdd,
  onRemove,
  onBulkRemove,
}: {
  watchlist: string[]
  onAdd: (ticker: string) => void
  onRemove: (ticker: string) => void
  onBulkRemove: (tickers: string[]) => void
}) {
  const [input, setInput] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const handleAdd = () => {
    const ticker = input.trim().toUpperCase()
    if (ticker && !watchlist.includes(ticker)) {
      onAdd(ticker)
      setInput('')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleAdd()
  }

  const toggleSelect = (ticker: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(ticker)) next.delete(ticker)
      else next.add(ticker)
      return next
    })
  }

  const handleBulkRemove = () => {
    onBulkRemove(Array.from(selected))
    setSelected(new Set())
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-medium tracking-widest uppercase text-foreground mb-1">Watchlist</h2>
        <p className="text-xs text-muted-foreground tracking-wider">Manage the stocks you track daily</p>
      </div>

      {/* Add input */}
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-3">
            <FiSearch className="w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Enter stock ticker (e.g. AAPL)"
              value={input}
              onChange={(e) => setInput(e.target.value.toUpperCase())}
              onKeyDown={handleKeyDown}
              className="flex-1 bg-secondary/50 border-border tracking-wider text-sm uppercase"
            />
            <Button onClick={handleAdd} disabled={!input.trim()} className="tracking-widest uppercase text-xs px-4 gap-1">
              <FiPlus className="w-4 h-4" />
              Add
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tracking-wider">{selected.size} selected</span>
          <Button variant="destructive" size="sm" onClick={handleBulkRemove} className="tracking-widest uppercase text-xs gap-1">
            <FiTrash2 className="w-3 h-3" />
            Remove Selected
          </Button>
        </div>
      )}

      {/* Watchlist items */}
      {watchlist.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-16 text-center">
            <FiList className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
            <p className="text-lg font-medium tracking-widest uppercase text-foreground mb-2">Empty Watchlist</p>
            <p className="text-sm text-muted-foreground tracking-wider">
              Add your first stock ticker above to get started with daily analysis.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {watchlist.map((ticker) => (
            <Card key={ticker} className="hover:border-primary/30 transition-all duration-200">
              <CardContent className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleSelect(ticker)}
                    className={cn(
                      'w-5 h-5 border flex items-center justify-center transition-all',
                      selected.has(ticker) ? 'bg-primary border-primary' : 'border-border'
                    )}
                  >
                    {selected.has(ticker) && <FiCheckCircle className="w-3 h-3 text-primary-foreground" />}
                  </button>
                  <FiBarChart2 className="w-4 h-4 text-primary" />
                  <span className="text-sm tracking-widest uppercase font-medium text-foreground">{ticker}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onRemove(ticker)} className="text-muted-foreground hover:text-red-400">
                  <FiTrash2 className="w-4 h-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground tracking-wider">
        {watchlist.length} {watchlist.length === 1 ? 'stock' : 'stocks'} in watchlist
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// History Screen
// ---------------------------------------------------------------------------

function HistoryScreen({
  history,
  sampleMode,
}: {
  history: HistoryEntry[]
  sampleMode: boolean
}) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null)

  const sampleHistory: HistoryEntry[] = [
    { date: '2025-02-25', data: SAMPLE_RESULT },
    {
      date: '2025-02-24',
      data: {
        ...SAMPLE_RESULT,
        briefing_date: '2025-02-24',
        portfolio_overview: { ...SAMPLE_RESULT.portfolio_overview, overall_sentiment: 'Moderately Bullish' },
      },
    },
    {
      date: '2025-02-21',
      data: {
        ...SAMPLE_RESULT,
        briefing_date: '2025-02-21',
        portfolio_overview: { ...SAMPLE_RESULT.portfolio_overview, overall_sentiment: 'Neutral' },
      },
    },
  ]

  const displayHistory = sampleMode ? sampleHistory : history

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-medium tracking-widest uppercase text-foreground mb-1">History</h2>
        <p className="text-xs text-muted-foreground tracking-wider">Review past daily briefings and analysis results</p>
      </div>

      {displayHistory.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-16 text-center">
            <FiClock className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
            <p className="text-lg font-medium tracking-widest uppercase text-foreground mb-2">No History Yet</p>
            <p className="text-sm text-muted-foreground tracking-wider">Completed analyses will appear here for review.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {displayHistory.map((entry, idx) => {
            const isExpanded = expandedIdx === idx
            const d = entry.data
            const entryStocks = Array.isArray(d?.stock_analyses) ? d.stock_analyses : []
            const entryOverview = d?.portfolio_overview

            return (
              <Card key={idx} className="hover:border-primary/20 transition-all duration-200">
                <CardContent className="p-0">
                  <button
                    onClick={() => setExpandedIdx(isExpanded ? null : idx)}
                    className="w-full p-5 flex items-center justify-between text-left"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-secondary flex items-center justify-center">
                        <FiCalendar className="w-4 h-4 text-primary" />
                      </div>
                      <div>
                        <p className="text-sm font-medium tracking-widest uppercase text-foreground">{entry.date}</p>
                        <p className="text-xs text-muted-foreground tracking-wider mt-0.5">
                          {entryOverview?.overall_sentiment ?? 'N/A'} -- {entryStocks.length} stocks analyzed
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {entryStocks.length > 0 && (
                        <div className="flex gap-2">
                          {entryStocks.slice(0, 4).map((s, si) => (
                            <Badge key={si} variant="outline" className={cn('text-[10px] tracking-wider border', getSignalBg(s?.signal ?? ''))}>
                              {s?.ticker ?? '--'}
                            </Badge>
                          ))}
                          {entryStocks.length > 4 && (
                            <Badge variant="outline" className="text-[10px] tracking-wider">+{entryStocks.length - 4}</Badge>
                          )}
                        </div>
                      )}
                      {isExpanded ? <FiChevronUp className="w-4 h-4 text-muted-foreground" /> : <FiChevronDown className="w-4 h-4 text-muted-foreground" />}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-5 border-t border-border pt-5 space-y-4">
                      {d?.briefing_summary && (
                        <div>
                          <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-2">Summary</p>
                          {renderMarkdown(d.briefing_summary)}
                        </div>
                      )}
                      {entryStocks.length > 0 && (
                        <div>
                          <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-3">Per-Stock Detail</p>
                          <div className="space-y-3">
                            {entryStocks.map((stock, si) => {
                              const sReasoning = Array.isArray(stock?.reasoning) ? stock.reasoning : []
                              const sRisks = Array.isArray(stock?.risk_factors) ? stock.risk_factors : []
                              return (
                                <div key={si} className="p-3 bg-secondary/40 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                      <span className="text-sm font-medium tracking-widest text-foreground">{stock?.ticker ?? '--'}</span>
                                      <span className="text-sm text-foreground">{stock?.current_price ?? '--'}</span>
                                      <span className={cn('text-xs', getChangeColor(stock?.daily_change ?? ''))}>{stock?.daily_change ?? '--'}</span>
                                    </div>
                                    <Badge variant="outline" className={cn('text-[10px] tracking-widest border', getSignalBg(stock?.signal ?? ''))}>
                                      {stock?.signal ?? 'N/A'}
                                    </Badge>
                                  </div>
                                  {sReasoning.length > 0 && (
                                    <ul className="space-y-1">
                                      {sReasoning.map((r, ri) => (
                                        <li key={ri} className="text-xs text-muted-foreground flex items-start gap-2">
                                          <span className="text-primary shrink-0">--</span>
                                          <span>{r}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  {sRisks.length > 0 && (
                                    <ul className="space-y-1">
                                      {sRisks.map((r, ri) => (
                                        <li key={ri} className="text-xs text-red-400/70 flex items-start gap-2">
                                          <FiAlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                                          <span>{r}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                      {Array.isArray(d?.risk_alerts) && d.risk_alerts.length > 0 && (
                        <div>
                          <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-2">Risk Alerts</p>
                          <ul className="space-y-1">
                            {d.risk_alerts.map((a, i) => (
                              <li key={i} className="text-xs text-amber-400/80 flex items-start gap-2">
                                <FiAlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                                <span>{a}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {Array.isArray(d?.action_items) && d.action_items.length > 0 && (
                        <div>
                          <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-2">Action Items</p>
                          <ul className="space-y-1">
                            {d.action_items.map((a, i) => (
                              <li key={i} className="text-xs text-muted-foreground flex items-start gap-2">
                                <span className="text-primary shrink-0">{i + 1}.</span>
                                <span>{a}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Settings Screen
// ---------------------------------------------------------------------------

function SettingsScreen({
  email,
  setEmail,
  depth,
  setDepth,
  scheduleId,
  schedules,
  scheduleLoading,
  scheduleError,
  onSaveEmail,
  onToggleSchedule,
  onRefreshSchedules,
  watchlist,
  emailSaved,
}: {
  email: string
  setEmail: (e: string) => void
  depth: string
  setDepth: (d: string) => void
  scheduleId: string
  schedules: Schedule[]
  scheduleLoading: boolean
  scheduleError: string | null
  onSaveEmail: () => void
  onToggleSchedule: () => void
  onRefreshSchedules: () => void
  watchlist: string[]
  emailSaved: boolean
}) {
  const schedule = schedules.find((s) => s.id === scheduleId) ?? schedules.find((s) => s.agent_id === MANAGER_AGENT_ID) ?? null
  const isActive = schedule?.is_active ?? false
  const cronStr = schedule?.cron_expression ? cronToHuman(schedule.cron_expression) : 'Not configured'
  const nextRun = schedule?.next_run_time ?? null
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  const canActivate = emailSaved && watchlist.length > 0

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-medium tracking-widest uppercase text-foreground mb-1">Settings</h2>
        <p className="text-xs text-muted-foreground tracking-wider">Configure delivery preferences and schedule management</p>
      </div>

      {/* Email Configuration */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-xs tracking-widest uppercase font-medium flex items-center gap-2">
            <FiMail className="w-4 h-4 text-primary" />
            Email Delivery
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs tracking-widest uppercase text-muted-foreground">Recipient Email Address</Label>
            <div className="flex gap-3 mt-2">
              <Input
                type="email"
                placeholder="investor@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="flex-1 bg-secondary/50 border-border tracking-wider text-sm"
              />
              <Button onClick={onSaveEmail} disabled={!isValidEmail || scheduleLoading} className="tracking-widest uppercase text-xs px-6">
                {scheduleLoading ? <FiLoader className="w-4 h-4 animate-spin" /> : 'Save'}
              </Button>
            </div>
            {emailSaved && (
              <p className="text-xs text-emerald-400 tracking-wider mt-2 flex items-center gap-1">
                <FiCheckCircle className="w-3 h-3" />
                Email saved and synced to schedule
              </p>
            )}
            {!isValidEmail && email.length > 0 && (
              <p className="text-xs text-red-400 tracking-wider mt-2">Please enter a valid email address</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Schedule Management */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-xs tracking-widest uppercase font-medium flex items-center gap-2">
            <FiCalendar className="w-4 h-4 text-primary" />
            Schedule Management
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {scheduleError && (
            <div className="flex items-center gap-2 text-xs text-red-400 tracking-wider p-3 bg-red-400/5 border border-red-400/20">
              <FiXCircle className="w-3.5 h-3.5" />
              <span>{scheduleError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1">Schedule</p>
                <p className="text-sm tracking-wider text-foreground">{cronStr}</p>
              </div>
              <div>
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1">Timezone</p>
                <p className="text-sm tracking-wider text-foreground">America/New_York (ET)</p>
              </div>
              <div>
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1">Status</p>
                <div className="flex items-center gap-2">
                  <div className={cn('w-2 h-2 rounded-full', isActive ? 'bg-emerald-400' : 'bg-red-400')} />
                  <span className={cn('text-sm tracking-wider', isActive ? 'text-emerald-400' : 'text-red-400')}>
                    {isActive ? 'Active' : 'Paused'}
                  </span>
                </div>
              </div>
              {nextRun && (
                <div>
                  <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1">Next Run</p>
                  <p className="text-sm tracking-wider text-foreground">{nextRun}</p>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground mb-3">Schedule Control</p>
                {!canActivate && !isActive && (
                  <p className="text-xs text-amber-400 tracking-wider mb-3 flex items-center gap-1">
                    <FiAlertTriangle className="w-3 h-3" />
                    {!emailSaved ? 'Save your email first to activate the schedule' : 'Add stocks to your watchlist first'}
                  </p>
                )}
                <Button
                  onClick={onToggleSchedule}
                  disabled={scheduleLoading || (!canActivate && !isActive) || !schedule}
                  variant={isActive ? 'destructive' : 'default'}
                  className="w-full tracking-widest uppercase text-xs gap-2"
                >
                  {scheduleLoading ? (
                    <FiLoader className="w-4 h-4 animate-spin" />
                  ) : isActive ? (
                    <>
                      <FiPause className="w-4 h-4" />
                      Pause Schedule
                    </>
                  ) : (
                    <>
                      <FiPlay className="w-4 h-4" />
                      Activate Schedule
                    </>
                  )}
                </Button>
              </div>

              <Button
                variant="outline"
                onClick={onRefreshSchedules}
                disabled={scheduleLoading}
                className="w-full tracking-widest uppercase text-xs gap-2"
              >
                <FiRefreshCw className={cn('w-3.5 h-3.5', scheduleLoading && 'animate-spin')} />
                Refresh Status
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Analysis Depth */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-xs tracking-widest uppercase font-medium flex items-center gap-2">
            <FiBarChart2 className="w-4 h-4 text-primary" />
            Analysis Preferences
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs tracking-widest uppercase text-muted-foreground mb-3 block">Analysis Depth</Label>
            <div className="flex gap-3">
              <Button
                variant={depth === 'brief' ? 'default' : 'outline'}
                onClick={() => setDepth('brief')}
                className="flex-1 tracking-widest uppercase text-xs"
              >
                Brief
              </Button>
              <Button
                variant={depth === 'detailed' ? 'default' : 'outline'}
                onClick={() => setDepth('detailed')}
                className="flex-1 tracking-widest uppercase text-xs"
              >
                Detailed
              </Button>
            </div>
            <p className="text-xs text-muted-foreground tracking-wider mt-2">
              {depth === 'brief'
                ? 'Quick overview with key signals and price data'
                : 'Comprehensive analysis including reasoning, risks, and action items'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Current watchlist summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-xs tracking-widest uppercase font-medium flex items-center gap-2">
            <FiList className="w-4 h-4 text-primary" />
            Active Watchlist
          </CardTitle>
        </CardHeader>
        <CardContent>
          {watchlist.length === 0 ? (
            <p className="text-sm text-muted-foreground tracking-wider">No stocks in watchlist</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {watchlist.map((t) => (
                <Badge key={t} variant="outline" className="tracking-widest text-xs px-3 py-1">
                  {t}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Page Component
// ---------------------------------------------------------------------------

export default function Page() {
  // Navigation
  const [activeScreen, setActiveScreen] = useState<Screen>('dashboard')

  // Sample data toggle
  const [sampleMode, setSampleMode] = useState(false)

  // Analysis state
  const [analysisData, setAnalysisData] = useState<AnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Watchlist state
  const [watchlist, setWatchlist] = useState<string[]>([])

  // Email state
  const [email, setEmail] = useState('')
  const [emailSaved, setEmailSaved] = useState(false)

  // History state
  const [history, setHistory] = useState<HistoryEntry[]>([])

  // Analysis depth
  const [depth, setDepth] = useState('brief')

  // Schedule state
  const [scheduleId, setScheduleId] = useState(INITIAL_SCHEDULE_ID)
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)

  // ---------------------------------------------------------------------------
  // localStorage initialization
  // ---------------------------------------------------------------------------

  useEffect(() => {
    try {
      const storedWatchlist = localStorage.getItem(LS_WATCHLIST)
      if (storedWatchlist) {
        const parsed = JSON.parse(storedWatchlist)
        if (Array.isArray(parsed)) setWatchlist(parsed)
      }
      const storedEmail = localStorage.getItem(LS_EMAIL)
      if (storedEmail) {
        setEmail(storedEmail)
        setEmailSaved(true)
      }
      const storedHistory = localStorage.getItem(LS_HISTORY)
      if (storedHistory) {
        const parsed = JSON.parse(storedHistory)
        if (Array.isArray(parsed)) setHistory(parsed)
      }
      const storedDepth = localStorage.getItem(LS_DEPTH)
      if (storedDepth === 'brief' || storedDepth === 'detailed') setDepth(storedDepth)
    } catch {
      // Silently ignore localStorage errors
    }
  }, [])

  // Load schedules on mount
  useEffect(() => {
    loadSchedules()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------------------------------------------------------------------------
  // Persistence helpers
  // ---------------------------------------------------------------------------

  const saveWatchlist = useCallback((wl: string[]) => {
    setWatchlist(wl)
    try {
      localStorage.setItem(LS_WATCHLIST, JSON.stringify(wl))
    } catch {
      // ignore
    }
  }, [])

  const saveHistory = useCallback(
    (entry: HistoryEntry) => {
      const newHistory = [entry, ...history].slice(0, 50)
      setHistory(newHistory)
      try {
        localStorage.setItem(LS_HISTORY, JSON.stringify(newHistory))
      } catch {
        // ignore
      }
    },
    [history]
  )

  const saveDepth = useCallback((d: string) => {
    setDepth(d)
    try {
      localStorage.setItem(LS_DEPTH, d)
    } catch {
      // ignore
    }
  }, [])

  // ---------------------------------------------------------------------------
  // Watchlist actions
  // ---------------------------------------------------------------------------

  const addToWatchlist = useCallback(
    (ticker: string) => {
      if (!watchlist.includes(ticker)) {
        saveWatchlist([...watchlist, ticker])
      }
    },
    [watchlist, saveWatchlist]
  )

  const removeFromWatchlist = useCallback(
    (ticker: string) => {
      saveWatchlist(watchlist.filter((t) => t !== ticker))
    },
    [watchlist, saveWatchlist]
  )

  const bulkRemoveFromWatchlist = useCallback(
    (tickers: string[]) => {
      saveWatchlist(watchlist.filter((t) => !tickers.includes(t)))
    },
    [watchlist, saveWatchlist]
  )

  // ---------------------------------------------------------------------------
  // Schedule functions
  // ---------------------------------------------------------------------------

  const loadSchedules = useCallback(async () => {
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      const result = await listSchedules()
      if (result.success) {
        setSchedules(result.schedules)
        // Update scheduleId if the current one is no longer in the list
        const found = result.schedules.find((s) => s.id === scheduleId)
        if (!found && result.schedules.length > 0) {
          const agentSchedule = result.schedules.find((s) => s.agent_id === MANAGER_AGENT_ID)
          if (agentSchedule) {
            setScheduleId(agentSchedule.id)
          }
        }
      } else {
        setScheduleError(result.error ?? 'Failed to load schedules')
      }
    } catch {
      setScheduleError('Failed to load schedules')
    }
    setScheduleLoading(false)
  }, [scheduleId])

  const handleSaveEmail = useCallback(async () => {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return

    try {
      localStorage.setItem(LS_EMAIL, email)
    } catch {
      // ignore
    }

    setScheduleLoading(true)
    setScheduleError(null)

    try {
      const tickers = watchlist.length > 0 ? watchlist.join(', ') : 'AAPL, MSFT, TSLA'
      const newMessage = `Analyze the following stocks: ${tickers}. Send the morning briefing email to ${email}`
      const result = await updateScheduleMessage(scheduleId, newMessage)

      if (result.success && result.newScheduleId) {
        setScheduleId(result.newScheduleId)
        setEmailSaved(true)
        await loadSchedules()
      } else {
        setEmailSaved(true)
        setScheduleError(result.error ?? 'Failed to sync email with schedule')
      }
    } catch {
      setEmailSaved(true)
      setScheduleError('Failed to sync email with schedule')
    }

    setScheduleLoading(false)
  }, [email, watchlist, scheduleId, loadSchedules])

  const handleToggleSchedule = useCallback(async () => {
    const schedule = schedules.find((s) => s.id === scheduleId) ?? schedules.find((s) => s.agent_id === MANAGER_AGENT_ID) ?? null
    if (!schedule) return

    setScheduleLoading(true)
    setScheduleError(null)

    try {
      if (schedule.is_active) {
        await pauseSchedule(schedule.id)
      } else {
        await resumeSchedule(schedule.id)
      }
      await loadSchedules()
    } catch {
      setScheduleError('Failed to update schedule status')
    }

    setScheduleLoading(false)
  }, [schedules, scheduleId, loadSchedules])

  // ---------------------------------------------------------------------------
  // Run analysis
  // ---------------------------------------------------------------------------

  const runAnalysis = useCallback(async () => {
    if (watchlist.length === 0) return

    setLoading(true)
    setError(null)
    setStatusMsg(null)
    setActiveAgentId(MANAGER_AGENT_ID)

    const recipientEmail = email || 'no-email-specified'
    const tickers = watchlist.join(', ')
    const depthInstruction = depth === 'detailed' ? ' Provide a detailed analysis with full reasoning and risk factors.' : ''
    const message = `Analyze the following stocks: ${tickers}. Send the morning briefing email to ${recipientEmail}.${depthInstruction}`

    try {
      const result = await callAIAgent(message, MANAGER_AGENT_ID)

      if (result.success) {
        const data = result?.response?.result as AnalysisResult | undefined
        if (data) {
          setAnalysisData(data)
          setStatusMsg('Analysis completed successfully')

          const dateStr = data.briefing_date ?? new Date().toISOString().split('T')[0]
          saveHistory({ date: dateStr, data })
        } else {
          setError('Unexpected response format from agent')
        }
      } else {
        setError(result.error ?? result?.response?.message ?? 'Analysis failed')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    }

    setLoading(false)
    setActiveAgentId(null)
  }, [watchlist, email, depth, saveHistory])

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* Sidebar */}
        <SidebarNav activeScreen={activeScreen} onNavigate={setActiveScreen} />

        {/* Main content */}
        <main className="ml-60 flex-1 min-h-screen">
          <ScrollArea className="h-screen">
            <div className="max-w-6xl mx-auto p-8 pb-20">
              {/* Top bar with Sample Data toggle */}
              <div className="flex items-center justify-end mb-8 gap-3">
                <Label htmlFor="sample-toggle" className="text-xs tracking-widest uppercase text-muted-foreground">
                  Sample Data
                </Label>
                <Switch id="sample-toggle" checked={sampleMode} onCheckedChange={setSampleMode} />
              </div>

              {/* Screen content */}
              {activeScreen === 'dashboard' && (
                <DashboardScreen
                  analysisData={analysisData}
                  loading={loading}
                  error={error}
                  statusMsg={statusMsg}
                  onRunAnalysis={runAnalysis}
                  watchlist={watchlist}
                  sampleMode={sampleMode}
                  activeAgentId={activeAgentId}
                />
              )}

              {activeScreen === 'watchlist' && (
                <WatchlistScreen
                  watchlist={watchlist}
                  onAdd={addToWatchlist}
                  onRemove={removeFromWatchlist}
                  onBulkRemove={bulkRemoveFromWatchlist}
                />
              )}

              {activeScreen === 'history' && <HistoryScreen history={history} sampleMode={sampleMode} />}

              {activeScreen === 'settings' && (
                <SettingsScreen
                  email={email}
                  setEmail={setEmail}
                  depth={depth}
                  setDepth={saveDepth}
                  scheduleId={scheduleId}
                  schedules={schedules}
                  scheduleLoading={scheduleLoading}
                  scheduleError={scheduleError}
                  onSaveEmail={handleSaveEmail}
                  onToggleSchedule={handleToggleSchedule}
                  onRefreshSchedules={loadSchedules}
                  watchlist={watchlist}
                  emailSaved={emailSaved}
                />
              )}
            </div>
          </ScrollArea>
        </main>
      </div>
    </ErrorBoundary>
  )
}
