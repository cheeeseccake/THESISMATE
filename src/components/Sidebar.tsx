import {
  BarChart3,
  BookMarked,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileArchive,
  FileCheck2,
  FilePenLine,
  FileSpreadsheet,
  FolderKanban,
  Gauge,
  GitCompareArrows,
  History,
  LayoutDashboard,
  Library,
  MessageSquareQuote,
  Network,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { ModuleId } from '../types';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV_GROUPS: { heading: string; items: NavItem[] }[] = [
  {
    heading: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'projects', label: 'Research Projects', icon: FolderKanban },
      { id: 'editor', label: 'Manuscript Editor', icon: FilePenLine },
      { id: 'library', label: 'Document Library', icon: Library },
    ],
  },
  {
    heading: 'Verification',
    items: [
      { id: 'zip-analyzer', label: 'ZIP System Analyzer', icon: FileArchive },
      { id: 'pdf-analyzer', label: 'PDF Format Analyzer', icon: FileCheck2 },
      { id: 'consistency', label: 'Consistency Checker', icon: GitCompareArrows },
    ],
  },
  {
    heading: 'Writing Studio',
    items: [
      { id: 'writing-assistant', label: 'AI Writing Assistant', icon: Sparkles },
      { id: 'style-selector', label: 'Writing Style Selector', icon: SlidersHorizontal },
      { id: 'style-analyzer', label: 'Writing Style Analyzer', icon: Type },
    ],
  },
  {
    heading: 'Evaluation & Defense',
    items: [
      { id: 'evaluation', label: 'Evaluation Dashboard', icon: BarChart3 },
      { id: 'defense-readiness', label: 'Defense Readiness', icon: Gauge },
      { id: 'defense-simulator', label: 'AI Defense Simulator', icon: MessageSquareQuote },
      { id: 'figure-prompts', label: 'Figure Prompt Generator', icon: Network },
    ],
  },
  {
    heading: 'Management',
    items: [
      { id: 'tracker', label: 'Improvement Tracker', icon: CheckSquare },
      { id: 'citations', label: 'References & Citations', icon: BookMarked },
      { id: 'history', label: 'Version History', icon: History },
      { id: 'reports', label: 'Reports & Export', icon: FileSpreadsheet },
      { id: 'settings', label: 'Project Settings', icon: Settings },
    ],
  },
];

export function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 select-none">
      <div className={`h-14 px-4 flex items-center ${collapsed ? 'justify-center' : 'justify-between'} border-b border-slate-200 shrink-0`}>
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardCheck className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="text-sm font-bold tracking-tight text-slate-900 font-display whitespace-nowrap truncate">
              THESISMATE AI
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5" aria-label="Workspace navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            {!collapsed && (
              <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500">
                {group.heading}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        onCloseMobile();
                      }}
                      title={collapsed ? item.label : undefined}
                      className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'px-2.5'} py-2 text-[13px] rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700 font-medium'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-normal'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-500'}`} />
                      {!collapsed && <span className="ml-2.5 truncate">{item.label}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      <aside className={`hidden lg:block shrink-0 transition-[width] duration-150 ${collapsed ? 'w-[60px]' : 'w-[248px]'}`}>
        <div className="sticky top-0 h-screen">{sidebarBody}</div>
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-slate-900/35" onClick={onCloseMobile} />
          <aside className="relative w-[264px] max-w-[85vw] h-full z-10">{sidebarBody}</aside>
        </div>
      )}
    </>
  );
}
