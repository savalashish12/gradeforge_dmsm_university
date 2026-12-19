import {
  Activity, AlertTriangle, ArrowRight, ArrowUpDown, Award, BarChart3, Bell, BookMarked,
  BookOpen, Briefcase, Building2, Calendar, CalendarCheck, CheckCircle2, ChevronDown, ChevronLeft,
  ChevronRight,   ClipboardCheck, Clock, Eye, EyeOff, FileDown, FileText, Filter, GraduationCap,
  HeartHandshake, Home, Info, Layers, LifeBuoy, ListChecks, Menu, Moon, Network,
  Pencil, Plus, Rocket, Search, ShieldCheck, Sparkles, Sun, Trash2, TrendingUp,
  Trophy, Upload, UserCheck, UserCircle, UserPlus, Users, X, Languages, Globe, Star, Download,
  Landmark, School, XCircle, TriangleAlert, MapPin, Phone, Mail, Copy, Check, Wrench,
  QrCode, ScanLine, KeyRound,
  History, CircleHelp, Printer,
  type LucideIcon,
} from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faGithub, faInstagram, faLinkedin, faXTwitter, faYoutube, type IconDefinition,
} from "@fortawesome/free-brands-svg-icons";

/** UI-0 icon registry: the ONLY icon source for new code.
 *  Lucide for UI icons; Font Awesome brands for social logos. */

const LUCIDE: Record<string, LucideIcon> = {
  // sidebar / nav
  overview: Home,
  assignments: FileText,
  assignment: FileText,
  subjects: BookOpen,
  attendance: ClipboardCheck,
  attendanceExport: FileDown,
  marks: Award,
  results: Trophy,
  performance: TrendingUp,
  placement: Briefcase,
  services: HeartHandshake,
  helpdesk: LifeBuoy,
  notifications: Bell,
  profile: UserCircle,
  departments: Building2,
  courses: GraduationCap,
  years: Calendar,
  semesters: Layers,
  divisions: Users,
  teachers: UserCheck,
  students: GraduationCap,
  approvals: CheckCircle2,
  users: Users,
  alerts: AlertTriangle,
  structure: Network,
  security: ShieldCheck,
  health: Activity,
  companies: Building2,
  drives: Rocket,
  placements: Briefcase,
  review: Eye,
  rubrics: ListChecks,
  analytics: BarChart3,
  gradebook: BookMarked,
  // statuses
  ok: CheckCircle2,
  done: CheckCircle2,
  present: CheckCircle2,
  warn: AlertTriangle,
  flagged: AlertTriangle,
  pending: Clock,
  queued: Clock,
  error: AlertTriangle,
  failed: AlertTriangle,
  absent: X,
  overdue: AlertTriangle,
  info: Info,
  star: Star,
  // wings
  junior: BookOpen,
  ug: GraduationCap,
  pg: Sparkles,
  // features
  ai: Sparkles,
  evaluation: FileText,
  reports: BarChart3,
  upload: Upload,
  download: Download,
  edit: Pencil,
  delete: Trash2,
  add: Plus,
  search: Search,
  filter: Filter,
  sort: ArrowUpDown,
  menu: Menu,
  close: X,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  arrowRight: ArrowRight,
  sun: Sun,
  moon: Moon,
  language: Languages,
  globe: Globe,
  userPlus: UserPlus,
  calendarCheck: CalendarCheck,
  landmark: Landmark,
  school: School,
  xCircle: XCircle,
  shieldCheck: ShieldCheck,
  triangleAlert: TriangleAlert,
  mapPin: MapPin,
  phone: Phone,
  mail: Mail,
  copy: Copy,
  check: Check,
  history: History,
  circleHelp: CircleHelp,
  wrench: Wrench,
  eye: Eye,
  eyeOff: EyeOff,
  printer: Printer,
  qrCode: QrCode,
  scanLine: ScanLine,
  keyRound: KeyRound,
  gradCap: GraduationCap,
};

const BRANDS: Record<string, IconDefinition> = {
  github: faGithub,
  linkedin: faLinkedin,
  instagram: faInstagram,
  youtube: faYoutube,
  x: faXTwitter,
};

export type IconName = keyof typeof LUCIDE | keyof typeof BRANDS;

export function Icon({
  name, size = 20, label, className,
}: {
  name: IconName | string; size?: number; label?: string; className?: string;
}) {
  const brand = BRANDS[name];
  if (brand) {
    return (
      <FontAwesomeIcon
        icon={brand}
        style={{ fontSize: size }}
        className={className}
        aria-hidden={label ? undefined : true}
        aria-label={label}
        role={label ? "img" : undefined}
      />
    );
  }
  const Lucide = LUCIDE[name] ?? Info;
  return (
    <Lucide
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
    />
  );
}

/** Sidebar key → icon name lives in ./sidebarIcons (keeps this file component-only). */
