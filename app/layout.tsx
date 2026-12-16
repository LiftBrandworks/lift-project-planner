import type { Metadata } from "next";
import { EmbedResizeBridge } from "@/components/EmbedResizeBridge";
import "@fontsource/lato/latin-700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Build your free growth plan | LIFT Brandworks",
  description: "Personalised advice on branding, websites, marketing, AI and automation from Rob Allen."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <EmbedResizeBridge />
        {children}
      </body>
    </html>
  );
}
