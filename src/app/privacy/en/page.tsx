// English version of the privacy policy.
//
// The app ships in Japanese to a Japanese audience, but Google's OAuth
// verification reviewers read English. The first submission came back with
// "your privacy policy does not specify any data protection mechanisms for
// sensitive data" — partly a missing section, partly a policy they could not
// read. Give them the URL of this page.
//
// **Keep this in step with /privacy.** Two policies that disagree are worse
// than one. When the Japanese page changes, change this one in the same commit.

export const metadata = {
  title: "Privacy Policy | Imbrex",
  alternates: { canonical: "/privacy/en", languages: { ja: "/privacy", en: "/privacy/en" } },
};

const UPDATED = "30 November 2026";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[13px] tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

const P = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[12px] text-muted-foreground leading-relaxed">{children}</p>
);

const UL = ({ children }: { children: React.ReactNode }) => (
  <ul className="text-[12px] text-muted-foreground leading-relaxed space-y-1">{children}</ul>
);

export default function PrivacyEnPage() {
  return (
    <main className="max-w-xl mx-auto px-7 py-12 space-y-8">
      <div>
        <h1 className="text-[22px] tracking-wide">Privacy Policy</h1>
        <p className="text-[11px] text-muted-foreground mt-1">Last updated: {UPDATED}</p>
        <p className="mt-2">
          <a href="/privacy" className="text-[11px] underline underline-offset-4 text-muted-foreground hover:text-foreground">
            日本語
          </a>
        </p>
      </div>

      <P>
        Imbrex (&quot;the app&quot;) helps one or two people who live together share chores,
        schedules and shopping. This policy describes what the app collects and how it is handled.
      </P>

      <Section title="Information we collect">
        <UL>
          <li>・Account details — the email address and display name from the Google or Apple account used to sign in</li>
          <li>・Content you enter — tasks, chores and their completion records, shopping lists, recipes and their photos, meal plans, expense records</li>
          <li>・Google Calendar events — read only, and only if you connect your calendar</li>
          <li>・Approximate location — latitude and longitude, used solely to show the weather</li>
          <li>・Paid plan status — whether you are subscribed, the product purchased, and its expiry</li>
          <li>・Referral records — your own referral code, whose code you used, and the rewards given to you and whether you have claimed them</li>
        </UL>
        <P>
          We do not collect payment card details or contacts, and we do not access your photo
          library as a whole. We do not collect advertising identifiers and do not track you for
          advertising purposes.
        </P>
      </Section>

      <Section title="How we use it">
        <P>
          Information is used only to provide the features of the app. It is not used for
          advertising or profiling, and is never sold or transferred to third parties.
        </P>
      </Section>

      <Section title="Sharing within a household">
        <P>
          When you approve someone&apos;s request to join your household, that household&apos;s data is
          shared with them. Shopping list items you mark as your own remain visible only to you.
        </P>
        <P>
          Recipes belong to the person who saved them. While you share a household you can see
          each other&apos;s recipes; once the household is dissolved each person keeps only their
          own. Expense records and the shared shopping list only cover the period you are
          currently sharing, so a new partner never sees records from a previous one.
        </P>
      </Section>

      <Section title="Third-party services">
        <UL>
          <li>・<strong>Supabase</strong> — stores your account and everything you save in the app</li>
          <li>・<strong>Cloudflare</strong> — serves the app and runs its server-side processing (traffic passes through it)</li>
          <li>・<strong>Google</strong> — sign-in and reading your calendar</li>
          <li>
            ・<strong>Anthropic</strong> — recipe import. Only when you use the import feature, the
            contents of the page you import from, or the photo you choose, are sent for analysis.
            Nothing is sent unless you use it.
          </li>
          <li>
            ・<strong>RevenueCat</strong> — managing the status of the paid plan. An in-app user ID
            (a random identifier) and the purchased product and its expiry are sent. Your name and
            email address are not.
          </li>
          <li>
            ・<strong>OpenWeatherMap</strong> — weather. Latitude and longitude are sent when you
            open the home screen. If the device cannot provide a location, an approximate one is
            derived from the connection.
          </li>
        </UL>
      </Section>

      <Section title="Google user data">
        <P>
          Imbrex&apos;s use and transfer of information received from Google APIs adheres to the{" "}
          <strong>Google API Services User Data Policy</strong>, including the Limited Use
          requirements.
        </P>
        <P>
          Calendar events are used solely to display them inside the app. They are not used for
          advertising, not sold to third parties, and not read by humans, except where required by
          law, necessary for a security investigation, or with your explicit consent.
        </P>
      </Section>

      <Section title="How we protect your data">
        <P>
          We take the following measures to protect your information, and in particular the
          credentials used to access your Google Calendar.
        </P>
        <UL>
          <li>
            ・<strong>Encryption in transit</strong> — all traffic between your device and our
            servers is encrypted with TLS (HTTPS). Our domain is on the HSTS preload list, so
            unencrypted connections are not possible.
          </li>
          <li>
            ・<strong>Encryption at rest for credentials</strong> — Google OAuth tokens are
            encrypted with AES-256-GCM before being stored. The decryption key is held outside the
            database, so the database contents alone cannot be used to decrypt them.
          </li>
          <li>
            ・<strong>Calendar events are not stored</strong> — events are fetched from Google each
            time they are displayed. They are never written to our database and exist only on the
            device that is showing them.
          </li>
          <li>
            ・<strong>Access control</strong> — the database enforces row-level security, so each
            record is readable only by its owner and the members of their household. OAuth tokens
            are stricter still: <strong>nobody but the owner can read them, not even a member of
            the same household.</strong>
          </li>
          <li>
            ・<strong>Least privilege</strong> — we request read-only calendar access
            (<code className="text-[11px]">calendar.readonly</code>) and nothing more. We do not
            request permission to create, modify or delete events.
          </li>
        </UL>
        <P>
          Data is stored with Supabase and the app is served by Cloudflare, and their respective
          security measures apply. You can disconnect your calendar at any time from the
          third-party access settings of your Google Account; once revoked, the app can no longer
          read it.
        </P>
      </Section>

      <Section title="Photos">
        <P>
          Photos attached to recipes are kept in private storage.{" "}
          <strong>Only you, and the person you share your household with while you share it, can
          see them.</strong> Each time a photo is shown, a link that expires after one hour is
          issued, so a link passed to someone else stops working once it expires. Recipes imported
          from a web page never include that site&apos;s images. To load faster, a photo you have
          viewed is kept on your device and shown from there next time; these copies are removed
          when you sign out or delete your account, and when the photo no longer appears in your
          list. Photos are deleted together with your account.
        </P>
      </Section>

      <Section title="Notifications">
        <P>
          Chore reminders are scheduled and shown by your device. Nothing is sent to a server for
          notifications and no device identifier is stored. You can change whether and when they
          appear from the app&apos;s settings at any time.
        </P>
      </Section>

      <Section title="Referral codes">
        <P>
          To run the referral programme, we record your own referral code and which referral code
          each person used. When a referred person subscribes, both the referrer and the referred
          person receive a reward (one free month), so we also record that reward and whether it has
          been claimed.
        </P>
        <P>
          <strong>The referrer and the referred person never see each other&apos;s name or email
          address.</strong> The app shows only your own code, how many people you have referred, and
          the rewards you received. These records are used solely to give rewards correctly (for
          example, to prevent the same reward being given twice or partners using each other&apos;s
          code).
        </P>
      </Section>

      <Section title="Payments">
        <P>
          Payments for the paid plan are processed by Apple. <strong>The app never receives your
          card number or any other payment details.</strong> It receives only the status of your
          purchase — whether you are subscribed, which product, and when it expires — and uses it
          solely to decide whether paid features are available.
        </P>
      </Section>

      <Section title="Deleting your data">
        <P>
          You can delete your account and the data stored with it from Settings → Delete account.
          This deletes your account, the recipes and photos you added, your Google credentials and
          the shopping items only you could see, along with your referral code and referral records. If someone else is in your household, the schedule,
          chores, shopping and expense records you shared stay with them.{" "}
          <strong>Deletion cannot be undone.</strong>
        </P>
      </Section>

      <Section title="If a data breach occurs">
        <P>
          If we find that information we hold about you has been, or may have been, leaked, lost or
          damaged, for example through unauthorized access, we will:
        </P>
        <UL>
          <li>・immediately take steps to stop further harm (revoking and reissuing credentials and encryption keys, revoking the Google connection, and so on)</li>
          <li>・investigate the scope and the cause</li>
          <li>・report it to the Personal Information Protection Commission of Japan as required by the Act on the Protection of Personal Information</li>
          <li>
            ・notify affected users promptly, in the app or by email, including what information was
            involved, the cause, what we have done, and what we ask you to do (such as disconnecting
            the app from your Google Account)
          </li>
          <li>・report it to Google as Google&apos;s policies require when Google user data is involved</li>
          <li>・put measures in place to prevent it from happening again, and let you know what they are</li>
        </UL>
      </Section>

      <Section title="Contact">
        <P>Questions: imbrex2026@gmail.com</P>
      </Section>
    </main>
  );
}
