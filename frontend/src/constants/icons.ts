import {
  Archive, ArrowDownUp, Bell, CalendarDays, Code, FilePlus, FileText, Hash, House, Info,
  LayoutTemplate, Link, LogOut, Plus, Search, Settings, Sparkles, SunMoon, Trash2, User,
  type LucideIcon,
} from 'lucide-react';

export type NavIconKey =
  | 'home' | 'search' | 'objects' | 'today' | 'capture' | 'prompts' | 'snippets' | 'templates'
  | 'domainsTags' | 'trash' | 'settings' | 'notifications' | 'help' | 'profile' | 'appearance'
  | 'ai' | 'integrations' | 'activity' | 'data' | 'import' | 'signOut' | 'newObject';

/** The one place a navigation concept is tied to its icon. */
export const NAV_ICONS: Record<NavIconKey, LucideIcon> = {
  home: House,
  search: Search,
  objects: FileText,
  today: CalendarDays,
  capture: Plus,
  prompts: Sparkles,
  snippets: Code,
  templates: LayoutTemplate,
  domainsTags: Hash,
  trash: Trash2,
  settings: Settings,
  notifications: Bell,
  help: Info,
  profile: User,
  appearance: SunMoon,
  ai: Sparkles,
  integrations: Link,
  activity: Archive,
  data: ArrowDownUp,
  import: ArrowDownUp,
  signOut: LogOut,
  newObject: FilePlus,
};
