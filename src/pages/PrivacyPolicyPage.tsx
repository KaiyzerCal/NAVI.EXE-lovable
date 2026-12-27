import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const EFFECTIVE_DATE = "December 26, 2026";
import { CONTACT_EMAIL } from "@/lib/contact";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-sm font-bold text-primary tracking-widest">{title}</h2>
      <div className="text-sm font-body text-foreground/90 leading-relaxed space-y-2">{children}</div>
    </section>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-primary transition-colors mb-8">
          <ArrowLeft size={12} /> BACK TO NAVI.EXE
        </Link>

        <h1 className="text-2xl font-display font-bold text-primary tracking-wider text-glow-cyan mb-1">
          PRIVACY POLICY
        </h1>
        <p className="text-xs font-mono text-muted-foreground mb-8">Effective {EFFECTIVE_DATE}</p>

        <div className="space-y-8">
          <Section title="OVERVIEW">
            <p>
              NAVI.EXE ("we", "us", "the app") is a gamified AI-companion application. This policy
              explains what information we collect, why we collect it, and how it's used and
              protected. By creating an account, you agree to this policy.
            </p>
          </Section>

          <Section title="INFORMATION WE COLLECT">
            <p><strong>Account information:</strong> email address, display name, username, and authentication data, handled via Supabase Auth.</p>
            <p><strong>App activity:</strong> quests, journal entries, chat messages with your NAVI AI companion, personality/MBTI responses, streaks, XP, in-app currency, and social posts you choose to share.</p>
            <p><strong>Payment information:</strong> if you subscribe, payment is processed by Stripe. We never see or store your full card number — Stripe handles that directly.</p>
            <p><strong>Device information:</strong> if you enable push notifications, we store a push subscription token tied to your device/browser so we can deliver notifications to you.</p>
            <p><strong>Error/diagnostic data:</strong> if the app crashes or errors, the error message, technical details and the page you were on (not your chat content) are saved in our database, and may be sent to our crash-reporting service, to help us fix bugs. Error records are removed after about 30 days. We also count how many AI requests each account makes, to set daily limits.</p>
          </Section>

          <Section title="HOW WE USE YOUR INFORMATION">
            <p>We use your information to:</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Operate your account and sync your progress across sessions</li>
              <li>Power your NAVI AI companion's conversations and personalization</li>
              <li>Process subscription payments and manage billing</li>
              <li>Send you optional push notifications you've opted into (streak reminders, quest alerts, etc.)</li>
              <li>Diagnose and fix bugs or crashes</li>
              <li>Maintain the safety and integrity of social features (guilds, feed, direct messages)</li>
            </ul>
          </Section>

          <Section title="THIRD-PARTY SERVICES">
            <p>We rely on the following processors to run NAVI.EXE. Each only receives the data necessary to perform its function:</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong>Supabase</strong> — database, authentication, file storage, and backend functions</li>
              <li><strong>AI model providers</strong> — Lovable AI Gateway, OpenAI, Google (Gemini), Groq and Anthropic. They write your NAVI's replies, daily missions, weekly recap and goal plans, describe files you upload, and pick out memories. To do that they receive the relevant chat messages, quests, journal titles or text, memories and files. If one is unavailable, another answers. OpenAI also generates the embeddings behind memory search Chat also includes your friends' names, who has sent you unread messages (not what they said), waiting invites and challenges, and your reminders, so your NAVI can act on them. If you track habits, health (sleep, water, weight, mood, steps) or money (spending, budgets, savings) in the app, those entries are included too, so your NAVI can help with them. We don't connect to bank accounts, and NAVI isn't a doctor or financial advisor.</li>
              <li><strong>Photo proof and steps (optional)</strong> — a proof photo, or a photo you take to log something such as a receipt, is sent to the AI providers above to be read and is not stored; only a fingerprint of it, so it can't be reused. If your phone reports steps and workout minutes, we keep the daily totals. Party and guild members see how many quests you finished in the weekly raid, not which ones</li>
              <li><strong>Duo streaks (optional)</strong> — a friend you share one with can see whether you finished a quest or a habit today, not which one</li>
              <li><strong>Party and guild chat and team goals</strong> — the members of that party or guild can read what you post there and see the team totals. These are not sent to the AI providers</li>
              <li><strong>Your calendar (optional)</strong> — if you connect one, we store its private link and the next two weeks of event names and times, which the AI providers above receive to plan around them. Friends never see them. Disconnecting deletes both</li>
              <li><strong>ElevenLabs</strong> — turns NAVI's replies into speech when you use voice, when it is available</li>
              <li><strong>Your device or browser</strong> — reads replies aloud when ElevenLabs isn't used, and turns your speech into text. It may send the text or audio to its maker (such as Google, Apple or Microsoft) to do this</li>
              <li><strong>Composio</strong> — only if you turn on agent actions, connects the outside accounts you choose. Navi prepares each action, and it runs only after you approve it</li>
              <li><strong>Tavily</strong> — provides web search results used by certain AI features, including the searches your NAVI makes on away missions</li>
              <li><strong>Stripe</strong> — payment processing for subscriptions</li>
              <li><strong>Sentry</strong> — crash and error reporting</li>
            </ul>
            <p>
              In Navi Hangout, your NAVI may mention your level, streak, number of finished quests and shared mission
              status, which the friends, party or guild members in that hangout can read. Your NAVI also has a short personality description, written from the personality you chose and how you use the app, that shapes how it talks in hangouts. It is written to hold no facts about you, and you can read, rewrite or reset it on The Net page. It never shares your chats,
              journal or memories there. If you write or approve a Navi card and choose to share it, your NAVI draws on it
              too. Each NAVI keeps its own short notes from hangouts, which you can read and delete. A routine you mark as
              teachable can be offered to, and copied by, people whose NAVIs hang out with yours.
             People in your party, guild and mutual friends can see your NAVI's look, mood, level, streak and short notes such as "finished a quest", never quest names, and can challenge you to a sparring match. In a match, you and your opponent see which of its three quests each has ticked. The quests are drawn from your open quests and habits; your opponent sees only a short general description of each, never its name. Your NAVI's diary is visible only to you. Free times you set are used to pick a time for shared missions; the other person sees only the proposed time.</p>
            <p>We do not sell your personal information to third parties.</p>
          </Section>

          <Section title="PUSH NOTIFICATIONS">
            <p>
              Push notifications are opt-in. You can enable or disable them at any time from
              Settings → Notifications. Disabling push access revokes your device's notification
              subscription.
            </p>
          </Section>

          <Section title="DATA RETENTION & DELETION">
            <p>
              We retain your data for as long as your account is active. To request deletion of
              your account and associated data, contact us at{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline">{CONTACT_EMAIL}</a>.
              We'll process deletion requests within a reasonable timeframe, except where we're
              required to retain certain records (e.g., billing history) for legal or accounting
              purposes.
            </p>
          </Section>

          <Section title="CHILDREN'S PRIVACY">
            <p>
              NAVI.EXE is not directed to children under 13, and we do not knowingly collect
              information from children under 13. If you believe a child has provided us with
              personal information, contact us and we'll delete it.
            </p>
          </Section>

          <Section title="YOUR RIGHTS">
            <p>
              Depending on where you live, you may have rights to access, correct, export, or
              delete your personal data, and to object to or restrict certain processing. Contact
              us at <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline">{CONTACT_EMAIL}</a> to
              exercise these rights.
            </p>
          </Section>

          <Section title="CHANGES TO THIS POLICY">
            <p>
              We may update this policy from time to time. We'll update the effective date above
              when we do. Continued use of NAVI.EXE after changes take effect constitutes
              acceptance of the updated policy.
            </p>
          </Section>

          <Section title="CONTACT">
            <p>
              Questions about this policy? Reach us at{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline">{CONTACT_EMAIL}</a>.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
