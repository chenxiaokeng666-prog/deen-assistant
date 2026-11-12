import Link from "next/link";
import type { Metadata } from "next";
import { Clock, Cookie, Database, Eye, Lock, Mail, Server, Share2, Shield, UserCheck, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHero, Section } from "@/components/page-hero";

export const metadata: Metadata = { title: "Privacy Policy | Deen Assistant", description: "How Deen Assistant collects, uses and protects your data." };
const LAST_UPDATED = "November 13, 2026";

function Block({ id, icon: Icon, title, children }: { id: string; icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardContent className="p-5 md:p-6 space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-bold"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>{title}</h2>
        <div className="space-y-3 text-sm md:text-base text-muted-foreground leading-relaxed [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5">{children}</div>
      </CardContent>
    </Card>
  );
}

const toc = [["collect", "Data we collect"], ["ai", "How the AI uses your questions"], ["use", "How we use data"], ["cookies", "Cookies & storage"], ["sharing", "Sharing & providers"], ["rights", "Your rights"], ["security", "Security"], ["children", "Children"], ["changes", "Changes"], ["contact", "Contact"]];

export default function PrivacyPage() {
  return (
    <>
      <PageHero eyebrow="Privacy Policy" title="How we protect your data" subtitle="We collect only what we need to run Deen Assistant, and we do not sell your personal information.">
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><Clock className="h-4 w-4" />Last updated: {LAST_UPDATED}</span>
      </PageHero>

      <Section>
        <nav aria-label="Table of contents" className="flex flex-wrap justify-center gap-2">
          {toc.map(([id, label]) => <a key={id} href={`#${id}`} className="rounded-full border bg-background px-3 py-1 text-xs md:text-sm hover:border-primary hover:text-primary transition-colors">{label}</a>)}
        </nav>

        <Block id="collect" icon={Database} title="Data we collect">
          <ul>
            <li><strong>Account information:</strong> your name and email address, and, if you sign in with Google or GitHub, your profile picture and the provider&apos;s account identifier. For email accounts we store a hashed password, never the password itself.</li>
            <li><strong>Optional profile details:</strong> language, madhhab preference, preferred reciter, gender and location, only if you provide them.</li>
            <li><strong>Your content:</strong> your questions and the answers, saved conversations, bookmarks and Hifz progress.</li>
            <li><strong>Feedback:</strong> thumbs up or down on an answer and any reason you type. We use it to find and fix wrong answers.</li>
            <li><strong>Service metrics:</strong> for each answer we record the model used, token counts and response time (not your name or email) to monitor quality and cost.</li>
            <li><strong>Technical data:</strong> IP address and browser details recorded in sign-in sessions and server logs, used for security and to limit abuse.</li>
          </ul>
        </Block>

        <Block id="ai" icon={Eye} title="How the AI uses your questions">
          <p>To answer, we send your question, the recent messages of the same conversation, your selected language and madhhab preference to Google&apos;s Gemini API. We also send the text of your search query to Google to find relevant passages. <strong>We do not send your name or email address</strong> to the AI service.</p>
          <p>Quran and Hadith passages come from our own library. Please avoid putting sensitive personal details in your questions.</p>
          <ul>
            <li><strong>Voice questions:</strong> if you use the microphone, the recording is sent to Google for transcription when you stop recording. We do not store the audio, only the text you choose to send.</li>
            <li><strong>Places:</strong> to find prayer times, the place name you type (for example “Dhaka”) is sent to OpenStreetMap&apos;s Nominatim service to look up coordinates. If you save a location in your profile, we store the place name and coordinates.</li>
            <li><strong>Recitation audio:</strong> when you play a recitation, your browser downloads the audio from the islamic.network content network, which can see your IP address as for any web request.</li>
            <li><strong>Free trial without an account:</strong> visitors can ask a few questions without signing in. Those questions and answers are not stored by us. Your IP address is used only to count how many free questions you have used today.</li>
            <li><strong>Review by administrators:</strong> to find mistakes and improve answers, authorised administrators can read saved conversations and the feedback you give. Every time an administrator opens a conversation, it is recorded in an audit log. We do not use conversations for advertising and we do not sell them.</li>
            <li><strong>Reminders and emails (optional):</strong> if you turn on prayer reminders we store your browser&apos;s push subscription and the place you saved, to send notifications at prayer times. If you turn on the weekly email we use your email address to send it, with a one-click unsubscribe link. You can turn either off at any time.</li>
            <li><strong>Shared conversations:</strong> if you choose &ldquo;Share conversation&rdquo; we create a public link that shows that one conversation and its sources, without your name or email. Anyone with the link can read it until you stop sharing. Shared pages are not offered to search engines.</li>
            <li><strong>Product statistics:</strong> we count anonymous events such as visits, shares and free-trial questions in our own database, without third-party trackers or advertising cookies, to understand what helps people.</li>
            <li><strong>Prices:</strong> zakat uses gold and silver prices fetched by our server from public price services; no information about you is sent.</li>
          </ul>
        </Block>

        <Block id="use" icon={Server} title="How we use data">
          <ul>
            <li>To provide, maintain and improve Deen Assistant.</li>
            <li>To remember your preferences and show your previous conversations.</li>
            <li>To communicate with you about support requests or important service changes.</li>
            <li>To protect the service against misuse, spam and unauthorized access.</li>
          </ul>
        </Block>

        <Block id="cookies" icon={Cookie} title="Cookies & browser storage">
          <ul>
            <li><strong>Essential:</strong> a secure session cookie keeps you signed in.</li>
            <li><strong>Preferences:</strong> your theme and language are stored in your browser. Opened Quran surahs are cached so they can be read offline.</li>
            <li><strong>Advertising:</strong> we show ads through Google AdSense, which may use cookies to serve and measure ads. You can manage ad personalization in your Google account and your browser settings.</li>
          </ul>
          <p>You can control cookies in your browser. Blocking the essential cookie will prevent sign-in.</p>
        </Block>

        <Block id="sharing" icon={Share2} title="Sharing & service providers">
          <p>We do not sell your personal information. Data is shared only with the providers needed to run the service, and where the law requires:</p>
          <ul>
            <li><strong>Google:</strong> Gemini API (answers, search and voice transcription), Google Sign-In, and AdSense.</li>
            <li><strong>OpenStreetMap and islamic.network:</strong> place lookup and recitation audio, as described above.</li>
            <li><strong>GitHub:</strong> if you choose to sign in with GitHub.</li>
            <li><strong>Email delivery:</strong> a mail provider (Gmail SMTP) delivers password-reset emails to the address you give us.</li>
            <li><strong>Authorities:</strong> when legally required, or to protect our rights, users or the public.</li>
          </ul>
        </Block>

        <Block id="rights" icon={UserCheck} title="Your rights and choices">
          <ul>
            <li>Delete any conversation yourself from the chat sidebar on the <Link href="/" className="text-primary underline">chat page</Link>.</li>
            <li>Delete your whole account and everything linked to it yourself from your <Link href="/profile" className="text-primary underline">Profile</Link>.</li>
            <li>Edit your details in your <Link href="/profile" className="text-primary underline">Profile</Link>.</li>
            <li>Ask us to access, correct or delete your data and account, or to stop certain processing, by emailing us.</li>
          </ul>
        </Block>

        <Block id="security" icon={Lock} title="Data security">
          <p>We use technical and organizational measures such as encrypted connections, hashed passwords and access controls. No method of transmission or storage is 100% secure, so we cannot guarantee absolute security.</p>
        </Block>

        <Block id="children" icon={Users} title="Children's privacy">
          <p>Deen Assistant is not intended for children under 13 and we do not knowingly collect their personal information. If you believe a child has given us data, please contact us and we will delete it.</p>
        </Block>

        <Block id="changes" icon={Shield} title="Changes to this policy">
          <p>We may update this policy from time to time. The new version will be posted here with an updated date, so please review it periodically.</p>
        </Block>

        <Block id="contact" icon={Mail} title="Contact us">
          <p>Questions about this policy or your data? Email <a href="mailto:admin@deenassistant.com?subject=Privacy%20request" className="text-primary underline">admin@deenassistant.com</a>.</p>
        </Block>
      </Section>
    </>
  );
}
