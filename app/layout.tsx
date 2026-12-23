import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FLYING HORSE — Live Audio",
  description: "FLYING HORSE live audio listening experience."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
