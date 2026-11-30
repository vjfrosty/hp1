import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { CalendarDays, MapPin, UserRound } from "lucide-react";
import { inviteCodeSchema } from "@hp1/shared";

import { HERO_IMAGE } from "@/components/events/formatEvent";
import { AFTER_SIGN_IN_URL, SIGN_IN_URL, SIGN_UP_URL } from "@/lib/auth/config";
import { isServerAuthConfigured } from "@/lib/auth/current-user";
import { limitInviteLookupByIp } from "@/lib/events/invite-limit";
import { findInviteLanding } from "@/lib/events/landing";
import { formatSofiaDateTime } from "@/lib/events/rules";

export const metadata: Metadata = {
  title: "Покана — АЙДЕ ПО ЕДНА!",
  robots: { index: false, follow: false },
};

async function isSignedIn(): Promise<boolean> {
  if (!isServerAuthConfigured()) return false;
  const { userId } = await auth();
  return userId !== null;
}

const primaryButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-xl bg-tavern px-5 py-3 text-sm font-semibold text-canvas hover:bg-tavern-hover";
const secondaryButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line px-5 py-3 text-sm font-semibold text-tavern hover:bg-surface-muted";

/**
 * Public invite landing (proxy.ts lets signed-out visitors in). Shows only the
 * title, city, time and organiser nickname; the event page itself needs sign-in.
 */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!inviteCodeSchema.safeParse(code).success) notFound();

  const limit = await limitInviteLookupByIp({ headers: await headers() });
  if (!limit.ok) {
    return (
      <Shell>
        <h1 className="font-display text-2xl font-bold">Твърде много опити</h1>
        <p className="mt-3 text-ink-muted">Отвори поканата отново след малко.</p>
      </Shell>
    );
  }

  const event = await findInviteLanding(code);
  if (!event) notFound();

  const target = `/events/${encodeURIComponent(event.id)}?invite=${encodeURIComponent(code)}`;
  const signedIn = await isSignedIn();
  const returnTo = `redirect_url=${encodeURIComponent(target)}`;

  return (
    <Shell>
      <span className={`tavern-stamp ${event.isCancelled ? "text-burgundy" : "text-brass"}`}>
        {event.isCancelled ? "Отменена" : "Покана"}
      </span>
      <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-balance">{event.title}</h1>

      <dl className="mt-5 space-y-2 text-sm">
        <Detail icon={<CalendarDays className="h-4 w-4" />} label="Кога">
          <time dateTime={event.startsAt}>{formatSofiaDateTime(new Date(event.startsAt))}</time>
        </Detail>
        <Detail icon={<MapPin className="h-4 w-4" />} label="Град">
          {event.city}
        </Detail>
        <Detail icon={<UserRound className="h-4 w-4" />} label="Домакин">
          {event.organizerNickname || "домакин"}
        </Detail>
      </dl>

      {event.isCancelled ? (
        <>
          <p className="mt-6 font-semibold text-burgundy">Тази сбирка е отменена от домакина.</p>
          <div className="mt-4">
            <Link href={AFTER_SIGN_IN_URL} className={secondaryButton}>
              Към другите сбирки
            </Link>
          </div>
        </>
      ) : signedIn ? (
        <div className="mt-6">
          <Link href={target} className={primaryButton}>
            Виж поканата
          </Link>
        </div>
      ) : isServerAuthConfigured() ? (
        <>
          <p className="mt-6 text-sm text-ink-muted">
            Точното място вижда само одобрената дружина. Влез, за да се включиш.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`${SIGN_IN_URL}?${returnTo}`} className={primaryButton}>
              Вход
            </Link>
            <Link href={`${SIGN_UP_URL}?${returnTo}`} className={secondaryButton}>
              Регистрация
            </Link>
          </div>
        </>
      ) : (
        <p className="mt-6 text-sm text-ink-muted">Влизането временно не работи. Опитай пак по-късно.</p>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <Link href="/" className="font-display text-2xl font-bold tracking-tight">
        АЙДЕ ПО ЕДНА!
      </Link>
      <article className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
        <Image src={HERO_IMAGE} alt="" width={960} height={640} priority className="h-36 w-full object-cover" />
        <div className="p-6">{children}</div>
      </article>
      <p className="mt-6 text-center text-xs text-ink-muted">
        Само за пълнолетни (18+). Организираме компания, а не състезание по пиене.
      </p>
    </main>
  );
}

function Detail({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-tavern">{icon}</span>
      <dt className="sr-only">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
