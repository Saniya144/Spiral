import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMembership } from "@/lib/access";
import { getGroup } from "@/lib/queries";
import { Customizer } from "./Customizer";

export const metadata = { title: "Decorate" };

export default async function CustomizePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/g/${id}/customize`);
  if (!(await getMembership(user.id, id))) notFound();
  const group = (await getGroup(id))!;
  return (
    <main className="shell">
      <Customizer group={{ id: group.id, name: group.name, description: group.description, theme: group.theme }} />
    </main>
  );
}
