import { CONTACT_EMAIL } from "@/lib/contact";

/** Public page the app stores link to for account deletion. */
export default function DeleteAccountPage() {
  return (
    <main className="min-h-screen bg-background p-6">
      <div className="max-w-xl mx-auto space-y-4 text-sm font-body text-foreground">
        <h1 className="font-display text-xl tracking-wider">Delete your NAVI.EXE account</h1>
        <p>In the app or on the website: sign in, open <strong>Settings</strong>, tap <strong>Delete Account</strong> and type DELETE.</p>
        <p>
          Can't sign in? Email <a className="text-primary underline" href={`mailto:${CONTACT_EMAIL}?subject=Delete%20my%20NAVI.EXE%20account`}>{CONTACT_EMAIL}</a> from
          the address on your account and ask us to delete it.
        </p>
        <p>
          Deleting removes your profile, quests, journal, chats, memories, uploads, messages, posts and reminders. It can't be undone.
          Payment records that Stripe must keep by law stay with Stripe. Cancel any paid plan first, from the Upgrade page.
        </p>
        <a href="/" className="text-primary underline">Back to NAVI.EXE</a>
      </div>
    </main>
  );
}
