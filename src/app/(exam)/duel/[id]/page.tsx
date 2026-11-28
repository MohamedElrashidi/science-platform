import { redirect } from "next/navigation";
import { currentProfile } from "@/lib/auth";
import DuelRunner from "./DuelRunner";

export default async function DuelPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await currentProfile();
  if (!me) redirect("/login");
  if (me.role !== "student") redirect("/dashboard");
  return <DuelRunner id={Number((await params).id)} />;
}
