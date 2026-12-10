import { HomeCalendar } from "@/components/HomeCalendar";
import { HomeChatCard } from "@/components/HomeChatCard";
import { HomeTopicCard } from "@/components/HomeTopicCard";
import { MeetSpot } from "@/components/MeetSpot";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CLASS_DURATION_MS, SIGNUP_ON } from "@/lib/enrollment";
import { ensureUpcomingClasses } from "@/lib/ensure-classes";
import {
  attachWaitlistToClasses,
  loadWaitlistRows,
} from "@/lib/load-waitlist";
import { useLocalDemo } from "@/lib/demo";
import { getDemoClassesWithEnrollments } from "@/lib/demo-classes";
import { WelcomeLessons } from "@/components/WelcomeLessons";
import { HomeAnnouncements } from "@/components/HomeAnnouncements";
import { loadCurrentAnnouncements } from "@/lib/load-announcements";
import {
  loadTopicSummariesByClassIds,
  loadUpcomingHomeTopic,
} from "@/lib/load-class-topics";
import { needsProfileSetup } from "@/lib/profile";
import { SITE_NAME } from "@/lib/site-name";
import { withTimeout } from "@/lib/with-timeout";
import type { ClassRow, ClassTopicRow } from "@/lib/types";
import { redirect } from "next/navigation";

const HOME_QUERY_TIMEOUT_MS = 8_000;

function welcomeFirstName(displayName: string | null | undefined) {
  if (!displayName) return "there";
  const cleaned = displayName.replace(/\s*\([^)]*\)\s*/g, "").trim();
  return cleaned.split(/\s+/)[0] || "there";
}

async function loadClasses(userId: string | null, canEnroll: boolean) {
  if (useLocalDemo()) {
    return getDemoClassesWithEnrollments();
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return [] as ClassRow[];
  }

  try {
    await ensureUpcomingClasses();
    const supabase = await createClient();
    const { data: classes } = await withTimeout(
      Promise.resolve(
        supabase
          .from("classes")
          .select("*")
          .gte("starts_at", new Date(Date.now() - CLASS_DURATION_MS).toISOString())
          .order("starts_at", { ascending: true }),
      ),
      HOME_QUERY_TIMEOUT_MS,
      "home classes",
    );

    if (!classes?.length) return [] as ClassRow[];

    const ids = classes.map((c) => c.id);
    const counts = new Map<string, number>();
    const mine = new Set<string>();

    if (canEnroll && userId) {
      const [{ data: enrollments }, waitRows] = await Promise.all([
        withTimeout(
          Promise.resolve(
            supabase
              .from("enrollments")
              .select("class_id, user_id")
              .in("class_id", ids),
          ),
          HOME_QUERY_TIMEOUT_MS,
          "home enrollments",
        ),
        withTimeout(
          loadWaitlistRows(supabase, ids),
          HOME_QUERY_TIMEOUT_MS,
          "home waitlist",
        ).catch(() => [] as Awaited<ReturnType<typeof loadWaitlistRows>>),
      ]);

      for (const row of enrollments ?? []) {
        counts.set(row.class_id, (counts.get(row.class_id) ?? 0) + 1);
        if (row.user_id === userId) mine.add(row.class_id);
      }

      const withCounts = classes.map((c) => ({
        ...c,
        enrollment_count: counts.get(c.id) ?? 0,
        enrolled: mine.has(c.id),
      })) as ClassRow[];

      return attachWaitlistToClasses(withCounts, waitRows, userId);
    }

    return classes.map((c) => ({
      ...c,
      enrollment_count: counts.get(c.id) ?? 0,
      enrolled: mine.has(c.id),
    })) as ClassRow[];
  } catch (error) {
    console.error(
      "[home] loadClasses",
      error instanceof Error ? error.message : error,
    );
    return [] as ClassRow[];
  }
}

export default async function HomePage() {
  const { profile, userId } = await getProfile();
  if (profile?.status === "suspended") {
    redirect("/suspended");
  }
  const demoMode = useLocalDemo();

  const access =
    !profile
      ? "guest"
      : profile.status === "approved"
        ? "approved"
        : profile.status === "rejected"
          ? "rejected"
          : "pending";

  const canEnroll = access === "approved";

  const [classes, announcements, upcomingTopic] = await Promise.all([
    loadClasses(userId, canEnroll),
    withTimeout(
      loadCurrentAnnouncements(3),
      HOME_QUERY_TIMEOUT_MS,
      "home announcements",
    ).catch((error) => {
      console.error(
        "[home] announcements",
        error instanceof Error ? error.message : error,
      );
      return [];
    }),
    withTimeout(
      loadUpcomingHomeTopic(),
      HOME_QUERY_TIMEOUT_MS,
      "home upcoming topic",
    ).catch((error) => {
      console.error(
        "[home] upcoming topic",
        error instanceof Error ? error.message : error,
      );
      return null as ClassTopicRow | null;
    }),
  ]);

  const topicMap = await withTimeout(
    loadTopicSummariesByClassIds(classes.map((c) => c.id)),
    HOME_QUERY_TIMEOUT_MS,
    "home topics",
  ).catch((error) => {
    console.error(
      "[home] topics",
      error instanceof Error ? error.message : error,
    );
    return new Map<string, { id: string; title: string }>();
  });

  const topics: Record<string, { id: string; title: string }> = {};
  for (const [classId, topic] of topicMap) topics[classId] = topic;
  const firstName = welcomeFirstName(profile?.display_name);

  return (
    <div className="home">
      <section className="hero-stage">
        <div
          className={
            access === "approved"
              ? "hero-stage__copy hero-stage__copy--member"
              : "hero-stage__copy"
          }
        >
          {access === "approved" ? (
            <>
              <h1 className="hero-stage__brand">Welcome, {firstName}!</h1>
              {SIGNUP_ON && (
                <WelcomeLessons classes={classes} topics={topics} />
              )}
              {needsProfileSetup(profile) && (
                <aside className="home-profile-nudge">
                  <h2 className="home-profile-nudge__title">
                    Complete your profile
                  </h2>
                  <p className="home-profile-nudge__text">
                    Tell the group a little about yourself — where you&apos;re
                    from, languages you speak, and your interests.
                  </p>
                  <a href="/profile" className="btn-primary">
                    Complete profile
                  </a>
                </aside>
              )}
            </>
          ) : (
            <>
              <h1 className="hero-stage__brand">{SITE_NAME}</h1>
              <p className="hero-stage__lead">
                Practice English, meet new people, and enjoy the conversation.
              </p>
              {access === "guest" && (
                <div className="hero-stage__actions">
                  <a href="/register" className="btn-primary">
                    Apply to join
                  </a>
                  <a href="/login" className="btn-secondary">
                    Log in
                  </a>
                </div>
              )}
              {access === "pending" && (
                <div className="hero-stage__actions">
                  <a href="/pending" className="btn-secondary">
                    Application status
                  </a>
                </div>
              )}
            </>
          )}
          <HomeAnnouncements items={announcements} />
        </div>

        <HomeCalendar
          classes={classes}
          access={access}
          demoMode={demoMode}
          topics={topics}
        />

        <div className="hero-stage__aside">
          <HomeChatCard access={access} />
          {upcomingTopic ? <HomeTopicCard topic={upcomingTopic} /> : null}
        </div>
      </section>
      <MeetSpot />
    </div>
  );
}
