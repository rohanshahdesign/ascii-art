import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "ASCII Art: turn a photo or video into letters",
  description:
    "Drop in a photo or video and get it back drawn in letters, as a vertical reel, an image or plain text. Files stay on your device.",
};

export const viewport: Viewport = { themeColor: "#171717", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
