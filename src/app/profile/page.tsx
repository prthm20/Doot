import { db } from "@/lib/db";
import { hasProfile, toProfileData } from "@/lib/profile";
import { getSessionId } from "@/lib/session";
import { ProfileEditor } from "./ProfileEditor";

export const metadata = { title: "Profile" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const row = await db.profile.findUnique({ where: { id: await getSessionId() } });
  const initial = row && hasProfile(row) ? toProfileData(row) : null;

  return (
    <div>
      <h1 className="mb-1 text-3xl">Your profile</h1>
      <p className="mb-6 text-ink-2">Everything Doot ranks and writes comes from this, so keep it honest.</p>
      <ProfileEditor initial={initial} initialRaw={row?.rawText ?? ""} />
    </div>
  );
}
