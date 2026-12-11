import { redirect } from "next/navigation";
import { authState } from "@/lib/auth";
import { getPrefs } from "@/lib/prefs";
import { tr } from "@/lib/i18n";
import DuelNotifier from "@/components/DuelNotifier";
import { cookies } from "next/headers";
import PhoneGate from "@/components/PhoneGate";
import AppShell, { type NavItem } from "@/components/AppShell";

export const dynamic = "force-dynamic";

const STAFF: NavItem[] = [
  { href: "/dashboard", label: "لوحة التحكم", icon: "home" },
  { href: "/classes", label: "الصفوف", icon: "layers" },
  { href: "/students", label: "الطلاب", icon: "users" },
  { href: "/parents", label: "أولياء الأمور", icon: "users" },
  { href: "/visitors", label: "الزوار", icon: "users" },
  { href: "/competitions", label: "المنافسات", icon: "award" },
  { href: "/messages", label: "رسائل الطلاب", icon: "users" },
  { href: "/exams", label: "الامتحانات", icon: "exam" },
  { href: "/import", label: "استيراد الامتحانات", icon: "upload" },
  { href: "/subjects", label: "المواد والدروس", icon: "book" },
  { href: "/files", label: "ملفات الطالب", icon: "file" },
  { href: "/ms/manage", label: "إدارة أنا والعلوم", icon: "spark" },
  { href: "/worksheets", label: "أوراق العمل", icon: "file" },
  { href: "/activities", label: "الأنشطة التفاعلية", icon: "spark" },
  { href: "/videos", label: "الفيديوهات", icon: "play" },
  { href: "/bank", label: "بنك الأسئلة", icon: "bank" },
  { href: "/alerts", label: "تنبيهات أولياء الأمور", icon: "spark" },
  { href: "/leaderboard", label: "منافسة الصف", icon: "award" },
  { href: "/awards", label: "المكافآت والشهادات", icon: "award" },
  { href: "/reports", label: "التقارير والتحليلات", icon: "chart" },
];
const ADMIN_EXTRA: NavItem[] = [{ href: "/teachers", label: "المعلمون", icon: "shield" }];
const SETTINGS: NavItem = { href: "/settings", label: "الإعدادات", icon: "settings" };
const STUDENT: NavItem[] = [{ href: "/dashboard", label: "الرئيسية", icon: "home" }, SETTINGS];
// الطالب: كل التبويبات موجودة لكنها مقفلة، والمفعّل الوحيد «اعرف مستواك» (إطار مضيء)
const L = (href: string, label: string, icon: string): NavItem => ({ href: "/locked?t=" + encodeURIComponent(href.slice(1)), label, icon, locked: true });
const STUDENT_ONLY: NavItem[] = [L("/dashboard", "الرئيسية", "home"), { href: "/ms/know", label: "اعرف مستواك", icon: "spark", glow: true }, L("/ms/develop", "طوّر مستواك", "spark"), L("/ms/intl", "نافس عالميًا يا بطل", "award"),
  L("/duels", "تحدَّ زميلك", "spark"), L("/files", "ملفات الطالب", "file"), L("/settings", "الإعدادات", "settings")];
const ROLE_AR = { admin: "مدير", teacher: "معلم", student: "طالب", parent: "ولي أمر", visitor: "زائر" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await authState();
  if (s.status === "anonymous") redirect("/login");

  // مسجّل دخول بلا ملف صالح: نعرض السبب ولا نحوّل (تفادي حلقة التحويل)
  if (s.status === "no-profile") {
    return (
      <div className="center">
        <div className="card" style={{ maxWidth: 520 }}>
          <h1>تعذر تحميل حسابك</h1>
          <p className="err" dir="auto">{s.reason}</p>
          <form action="/api/auth/logout" method="post"><button>تسجيل الخروج</button></form>
        </div>
      </div>
    );
  }

  const me = s.profile;
  if ((me.role === "student" || me.role === "parent") && !me.phone?.trim() && !(await cookies()).get("ae")) return <PhoneGate role={me.role} name={me.full_name} />;
  const VISITOR: NavItem[] = [...STAFF, ...ADMIN_EXTRA, SETTINGS].map((n) => n.href === "/dashboard" ? { ...n, label: "الرئيسية" } : { ...n, href: "/locked?t=" + encodeURIComponent(n.href.slice(1)) });
  const items = me.role === "visitor" ? VISITOR : me.role === "student" ? STUDENT_ONLY : me.role === "parent" ? STUDENT
    : [...STAFF, ...(me.role === "admin" ? ADMIN_EXTRA : []), SETTINGS];
  const { lang } = await getPrefs();
  const shown = items.map((n) => ({ ...n, label: tr(lang, n.label) }));
  return <AppShell items={shown} name={me.full_name} userId={me.id} roleLabel={tr(lang, ROLE_AR[me.role])} lang={lang} icons={me.role === "student" ? "student" : me.role === "admin" || me.role === "teacher" ? "staff" : undefined}>{me.role === "student" && <DuelNotifier />}{children}</AppShell>;
}
