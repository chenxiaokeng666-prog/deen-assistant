import type { Metadata } from "next";
import { BookCheck, Code2, Languages, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHero, Section } from "@/components/page-hero";

export const metadata: Metadata = { title: "Contributors | Deen Assistant", description: "Deen Assistant is built by Evolution Technologies Ltd. Scholars, translators and developers are welcome to contribute." };

const ways = [
  { icon: BookCheck, title: "Scholars & reviewers", text: "Review answers and sources, help us build a trusted set of reference questions, and flag mistakes." },
  { icon: Languages, title: "Translators", text: "Improve Bengali and Arabic wording across the interface and help with translation quality." },
  { icon: Code2, title: "Developers", text: "Help with accessibility, performance, offline support and new tools." },
];

export default function ContributorsPage() {
  return (
    <>
      <PageHero eyebrow="Contributors" title="Built by people, for the Ummah" subtitle="Deen Assistant is built and maintained by Evolution Technologies Ltd, and it grows with help from scholars, translators and developers.">
        <a href="mailto:admin@deenassistant.com?subject=Contribute%20to%20Deen%20Assistant"><Button size="lg"><Mail className="mr-2 h-4 w-4" />Get involved</Button></a>
      </PageHero>
      <Section title="Ways to contribute" className="pb-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ways.map((w) => (
            <Card key={w.title} className="hover:border-primary/40 transition-colors">
              <CardHeader className="space-y-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><w.icon className="h-5 w-5" /></span>
                <CardTitle className="text-lg">{w.title}</CardTitle>
                <CardDescription className="text-sm">{w.text}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
        <Card className="border-primary/30 bg-primary/5"><CardContent className="p-5 text-sm text-muted-foreground text-center">Email <a className="text-primary underline" href="mailto:admin@deenassistant.com?subject=Contribute%20to%20Deen%20Assistant">admin@deenassistant.com</a> and tell us how you would like to help.</CardContent></Card>
      </Section>
    </>
  );
}
