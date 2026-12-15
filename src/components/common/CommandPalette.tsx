import { useEffect, useState } from 'react';
import {
  Search,
  Bot,
  AlertTriangle,
  Wrench,
  LayoutDashboard,
  Cpu,
  BrainCircuit,
  Bell,
  FileBarChart,
  Settings,
  X,
} from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import type { GlobalSearchResults } from '../../types/fleet.types';

export type AppTab =
  | 'dashboard'
  | 'robots'
  | 'digital-twin'
  | 'ai-predictions'
  | 'notifications'
  | 'reports'
  | 'settings'
  | 'profile';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: AppTab, selectedRobotId?: string) => void;
}

const NAV_COMMANDS: Array<{ id: AppTab; label: string; shortcut: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Executive Dashboard', shortcut: 'G D', icon: LayoutDashboard },
  { id: 'robots', label: 'Fleet & Robot Management', shortcut: 'G R', icon: Bot },
  { id: 'digital-twin', label: 'Digital Twin Telemetry', shortcut: 'G T', icon: Cpu },
  { id: 'ai-predictions', label: 'AI Predictive Analytics', shortcut: 'G A', icon: BrainCircuit },
  { id: 'notifications', label: 'Notification Center', shortcut: 'G N', icon: Bell },
  { id: 'reports', label: 'Reports & Exports', shortcut: 'G P', icon: FileBarChart },
  { id: 'settings', label: 'Organization & Security Settings', shortcut: 'G S', icon: Settings },
];

export function CommandPalette({ open, onClose, onNavigate }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResults>({ robots: [], faults: [], maintenance: [] });
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults({ robots: [], faults: [], maintenance: [] });
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults({ robots: [], faults: [], maintenance: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fleetApi.globalSearch(query);
        setResults(res);
      } catch {
        setResults({ robots: [], faults: [], maintenance: [] });
      } finally {
        setIsSearching(false);
      }
    }, 160);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const filteredNav = NAV_COMMANDS.filter((c) =>
    c.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette and global search"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] bg-slate-950/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search robots, serial IDs, faults, maintenance, or jump to module..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {filteredNav.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-xs font-medium text-slate-500 dark:text-slate-400">Navigation</p>
              {filteredNav.map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      onNavigate(cmd.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>{cmd.label}</span>
                    </span>
                    <span className="font-mono text-xs text-slate-400">{cmd.shortcut}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isSearching && (
            <p className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">Searching fleet index...</p>
          )}

          {results.robots.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-xs font-medium text-slate-500 dark:text-slate-400">Robots</p>
              {results.robots.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onNavigate('digital-twin', r.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Bot className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate">{r.name}</span>
                    <span className="font-mono text-xs text-slate-400">{r.serialCode}</span>
                  </span>
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {r.healthScore}% · {r.status}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.faults.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-xs font-medium text-slate-500 dark:text-slate-400">Faults</p>
              {results.faults.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    onNavigate('notifications');
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="font-mono text-xs">{f.code}</span>
                    <span className="truncate">{f.subsystem}</span>
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{f.severity}</span>
                </button>
              ))}
            </div>
          )}

          {results.maintenance.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-xs font-medium text-slate-500 dark:text-slate-400">Maintenance</p>
              {results.maintenance.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onNavigate('robots', m.robotId);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Wrench className="w-4 h-4 text-blue-500 shrink-0" />
                    <span className="truncate">{m.title}</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {m.scheduledDate}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Press Esc to close</span>
          <span className="font-mono">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
