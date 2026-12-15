import { X, ShieldCheck, Keyboard, BookOpen } from 'lucide-react';

interface HelpAboutModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: '⌘K / Ctrl+K', action: 'Open Command Palette & Search Everywhere' },
  { keys: 'G then D', action: 'Jump to Executive Dashboard' },
  { keys: 'G then R', action: 'Jump to Fleet & Robot Management' },
  { keys: 'G then T', action: 'Jump to Digital Twin Telemetry' },
  { keys: 'G then A', action: 'Jump to AI Predictive Analytics' },
  { keys: 'G then N', action: 'Jump to Notification Center' },
  { keys: 'G then S', action: 'Jump to Settings & Governance' },
];

export function HelpAboutModal({ open, onClose }: HelpAboutModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="help-modal-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Help Center &amp; About RoboTrust
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Intelligent Robotic Fleet Monitoring &amp; Predictive Maintenance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help modal"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Operational Architecture</span>
          </div>
          <p>
            RoboTrust unifies 13-channel industrial sensor telemetry, Gemini predictive maintenance diagnostics, digital twin kinematics, and 6-tier RBAC governance over a normalized relational database.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Keyboard className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Keyboard Shortcuts</span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
            {SHORTCUTS.map((s) => (
              <div key={s.keys} className="flex items-center justify-between px-3.5 py-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300">{s.action}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">{s.keys}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
