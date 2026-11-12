import type { Metadata } from "next";
import { Bug, Clock, Handshake, Lightbulb, Mail, ShieldCheck } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHero, Section } from "@/components/page-hero";

export const metadata: Metadata = { title: "Contact | Deen Assistant", description: "Get in touch with the Deen Assistant team: feedback, corrections, privacy requests and partnerships." };

const EMAIL = "admin@deenassistant.com";
const mail = (subject: string) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;

const topics = [
  { icon: Lightbulb, title: "Feedback & ideas", text: "Tell us what would make Deen Assistant more useful.", subject: "Feedback" },
  { icon: Bug, title: "Report an inaccurate answer", text: "Include the question and the reference you believe is wrong. Corrections from scholars are especially welcome.", subject: "Inaccurate answer report" },
  { icon: ShieldCheck, title: "Privacy & data requests", text: "Access, correct or delete your account and data.", subject: "Privacy request" },
  { icon: Handshake, title: "Partnerships & contributions", text: "Scholars, translators and developers who want to help.", subject: "Partnership / contribution" },
];

const faqs = [
  { q: "Can Deen Assistant give me a fatwa?", a: "No. It is an AI tool that shows what the Quran and Hadith say and, where relevant, the views of different schools. For personal rulings please ask a qualified scholar." },
  { q: "An answer looks wrong. What should I do?", a: "Open the Source section under the answer to check the references. If something is wrong, email us the question and the reference, and we will review it." },
  { q: "How do I delete my data?", a: "You can delete any conversation from the chat sidebar. To delete your whole account and everything linked to it, use “Delete account” in your Profile, or email us." },
  { q: "Which languages are supported?", a: "Bengali, English and Arabic. Change the language from the globe icon in the header or in your profile." },
  { q: "I could not sign in. What now?", a: "Try the same method you used before: Google, GitHub or email and password. If you forgot your password, use “Forgot password?” on the login page. If it still fails, email us with the address you used and we will help." },
];

export default function ContactPage() {
  return (
    <>
      <PageHero eyebrow="Contact" title="We'd love to hear from you" subtitle="Questions, corrections or ideas — every message is read by a person.">
        <a href={mail("Hello Deen Assistant")}><Button size="lg"><Mail className="mr-2 h-4 w-4" />{EMAIL}</Button></a>
      </PageHero>

      <Section>
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Clock className="h-4 w-4 text-primary" />We aim to reply within 24–48 hours.</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {topics.map((t) => (
            <a key={t.title} href={mail(t.subject)} className="group">
              <Card className="h-full transition-colors group-hover:border-primary/50">
                <CardHeader className="space-y-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><t.icon className="h-5 w-5" /></span>
                  <CardTitle className="text-lg">{t.title}</CardTitle>
                  <CardDescription className="text-sm">{t.text}</CardDescription>
                </CardHeader>
              </Card>
            </a>
          ))}
        </div>
      </Section>

      <Section title="Frequently asked questions" className="pb-16">
        <Card><CardContent className="p-2 sm:p-4">
          <Accordion type="single" collapsible className="w-full">
            {faqs.map((f, i) => (
              <AccordionItem key={f.q} value={`q${i}`}>
                <AccordionTrigger className="text-left">{f.q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent></Card>
      </Section>
    </>
  );
}
