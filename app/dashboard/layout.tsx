import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { getOrCreateProfile } from "@/lib/actions/profile";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile = null;
  if (user) {
    const result = await getOrCreateProfile();
    profile = result.profile;
  }

  return (
    <DashboardShell
      user={
        user
          ? {
              email: user.email ?? "",
              id: user.id,
              full_name: profile?.full_name ?? null,
              username: profile?.username ?? null,
            }
          : null
      }
    >
      {children}
    </DashboardShell>
  );
}
