import { PageHero } from "@/components/page-hero";
import { PhoneMockup } from "@/components/phone-mockup";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  Download,
  Smartphone,
  Laptop,
  Info,
  CheckCircle,
  Chrome,
  Globe,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AndroidChromeExample,
  AndroidInstallPrompt,
  ChromeDesktopExample,
  EdgeDesktopExample,
  FirefoxDesktopExample,
  IOSAddToHomeScreen,
  IOSSafariExample,
  SafariMacOSExample,
} from "@/components/install/InstallExample";

export default function InstallPage() {
  return (
    <>
    <PageHero eyebrow="Install" title="Install Deen Assistant on Your Device" subtitle="Access Deen Assistant anytime from your home screen. No app store required!" />
    <div className="container max-w-5xl mx-auto py-8 px-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
        <div className="flex flex-col items-center justify-center">
          <PhoneMockup />
        </div>

        <div className="flex flex-col justify-center">
          <div className="bg-primary/10 p-4 rounded-lg mb-6">
            <div className="flex items-start gap-3">
              <Info className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
              <p className="text-sm">
                Deen Assistant is a Progressive Web App (PWA) that can be
                installed directly from your browser. No app store downloads or
                updates required!
              </p>
            </div>
          </div>

          <h2 className="text-lg md:text-2xl font-bold mb-4">Why Install?</h2>
          <ul className="space-y-3 mb-6">
            {[
              "Access Deen Assistant directly from your home screen",
              "Use the app any time",
              "Faster loading times and smoother experience",
              "Automatic updates without reinstalling",
              "No app store required",
            ].map((benefit, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>

          {/* <Button size="lg" className="w-full md:w-auto">
            <Download className="mr-2 h-4 w-4" /> Install Now
          </Button> */}
        </div>
      </div>

      <Tabs defaultValue="mobile" className="mb-12">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="mobile">
            <Smartphone className="mr-2 h-4 w-4" /> Mobile Devices
          </TabsTrigger>
          <TabsTrigger value="desktop">
            <Laptop className="mr-2 h-4 w-4" /> Desktop
          </TabsTrigger>
        </TabsList>

        <TabsContent value="mobile" className="mt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    width="20"
                    height="20">
                    <path
                      d="M16.5 2C15.5 3 14.5 4.5 15 6C16 6 17.5 5 18.5 4C19.5 3 20 2 19.5 1C18.5 1 17.5 1.5 16.5 2Z"
                      fill="currentColor"
                    />
                    <path
                      d="M12 22C9.5 22 8 20.5 6.5 18.5C5 16.5 4 14 4 12C4 9.5 5.5 8 7.5 8C9 8 9.5 9 12 9C14.5 9 15 8 16.5 8C18.5 8 20 9.5 20 12C20 14 19 16.5 17.5 18.5C16 20.5 14.5 22 12 22Z"
                      fill="currentColor"
                    />
                  </svg>
                  <CardTitle>iOS (iPhone & iPad)</CardTitle>
                </div>
                <CardDescription>
                  Follow these steps to install on iOS devices
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="font-medium">1. Open Safari browser</div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <IOSSafariExample />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    The installation process works only in Safari browser on
                    iOS.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="font-medium">
                    2. Tap the Share button and select "Add to Home Screen"
                  </div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <IOSAddToHomeScreen />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Tap the Share button (box with arrow) at the bottom of the
                    screen, then select "Add to Home Screen".
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Smartphone className="h-5 w-5" />
                  <CardTitle>Android</CardTitle>
                </div>
                <CardDescription>
                  Follow these steps to install on Android devices
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="font-medium">1. Open Chrome browser</div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <AndroidChromeExample />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    The installation works best in Chrome browser on Android.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="font-medium">
                    2. Tap the menu button and select "Install app"
                  </div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <AndroidInstallPrompt />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Tap the three dots menu in the top-right corner, then select
                    "Install app" or "Add to Home screen".
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="desktop" className="mt-6">
          <div className="grid grid-cols-1 gap-6">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Chrome className="h-5 w-5" />
                  <CardTitle>Google Chrome</CardTitle>
                </div>
                <CardDescription>
                  Most widely used browser with excellent PWA support
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="font-medium">
                    Look for the install icon in the address bar
                  </div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <ChromeDesktopExample />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Chrome shows an installation icon (plus sign) in the address
                    bar when a site can be installed. Click on it and then click
                    "Install" in the prompt that appears.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  <CardTitle>Microsoft Edge</CardTitle>
                </div>
                <CardDescription>
                  Microsoft's browser with excellent PWA support
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="font-medium">
                    Use the menu option or address bar icon
                  </div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <EdgeDesktopExample />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Edge shows a "+" icon in the address bar, or you can click
                    on the three dots menu, then "Apps" and select "Install this
                    site as an app".
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M12 6V12L16 14"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <CardTitle>Safari (macOS)</CardTitle>
                </div>
                <CardDescription>Apple's browser on macOS</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="font-medium">
                    Use the File menu to add to Dock
                  </div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <SafariMacOSExample />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    From the Safari File menu, select "Share" and then "Add to
                    Dock". Safari on macOS has limited PWA support compared to
                    Chrome or Edge.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  <CardTitle>Firefox</CardTitle>
                </div>
                <CardDescription>Mozilla's browser</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="font-medium">
                    Use the menu to add to desktop
                  </div>
                  <div className="bg-muted/30 rounded-md overflow-hidden">
                    <FirefoxDesktopExample />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Firefox has limited PWA support. Click the three lines menu,
                    then "More tools" and "Add to Desktop" to create a shortcut.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <div className="bg-muted p-6 rounded-lg">
        <h2 className="text-xl font-bold mb-4">Frequently Asked Questions</h2>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="item-1">
            <AccordionTrigger>
              Is the installed app the same as the website?
            </AccordionTrigger>
            <AccordionContent>
              Yes, it's the same app but with additional benefits like offline
              access (an internet connection is required to load data), faster
              loading, and a dedicated app icon. The PWA version provides a more
              app-like experience with full-screen viewing and integration with
              your device.
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-2">
            <AccordionTrigger>
              Will the app take up a lot of space on my device?
            </AccordionTrigger>
            <AccordionContent>
              No, PWAs are very lightweight compared to traditional apps. Deen
              Assistant typically uses less than 10MB of storage. The app caches
              only what it needs to run efficiently, making it much smaller than
              equivalent native apps that might be 50-100MB or more.
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-3">
            <AccordionTrigger>
              How do I update the app once it's installed?
            </AccordionTrigger>
            <AccordionContent>
              The app updates automatically when you use it. There's no need to
              manually update or reinstall. When you open the app, it checks for
              updates and applies them seamlessly in the background, ensuring
              you always have the latest features and security improvements.
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-4">
            <AccordionTrigger>
              Can I use the app when I'm offline?
            </AccordionTrigger>
            <AccordionContent>
              Yes, basic features will work offline. For full functionality
              including AI responses, an internet connection is required. The
              app saves essential content and your recent interactions so you
              can access them even without an internet connection.
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-5">
            <AccordionTrigger>
              How do I uninstall the app if needed?
            </AccordionTrigger>
            <AccordionContent>
              <p className="mb-2">On desktop:</p>
              <ul className="list-disc pl-5 mb-2 space-y-1">
                <li>
                  Windows: Go to Start menu &gt; Settings &gt; Apps &gt;
                  Installed apps, then find and uninstall Deen Assistant
                </li>
                <li>
                  macOS: In your Applications folder, drag the app to the Trash,
                  or right-click and select "Move to Trash"
                </li>
              </ul>
              <p className="mb-2">On mobile:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>iOS: Press and hold the app icon, then tap "Delete App"</li>
                <li>
                  Android: Press and hold the app icon, then drag to "Uninstall"
                  or tap "Uninstall"
                </li>
              </ul>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-6">
            <AccordionTrigger>
              Is the PWA secure? Does it protect my data?
            </AccordionTrigger>
            <AccordionContent>
              Yes, our PWA follows the same security protocols as our website.
              All data is encrypted during transmission using HTTPS, and we
              follow best practices for data storage and protection. Your
              conversations and personal information remain private and secure.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </div>
    </>
  );
}
