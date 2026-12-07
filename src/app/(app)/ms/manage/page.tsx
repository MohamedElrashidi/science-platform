import { currentProfile, isStaff } from "@/lib/auth";
import Manage from "./Manage";

export default async function Page() {
  const p = await currentProfile();
  if (!p || !isStaff(p.role)) return <div className="card"><p className="muted">هذه الصفحة للمعلمين والمدير.</p></div>;
  return <Manage />;
}
