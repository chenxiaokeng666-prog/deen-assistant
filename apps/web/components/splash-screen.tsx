import { LogoMark } from "@/components/logo";

export default function SplashScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-6">
        <LogoMark className="h-24 w-24 mx-auto animate-bounce rounded-[1.6rem] shadow-xl" />
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight animate-fade-in">Deen Assistant</h1>
          <p className="text-muted-foreground animate-fade-in" style={{ animationDelay: "0.5s" }}>Your Islamic AI Companion</p>
        </div>
      </div>
    </div>
  );
}
