import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NetPulse",
  applicationName: "NetPulse",
  description: "台股與美股定期定額持股追蹤",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "NetPulse",
    statusBarStyle: "default",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant" data-theme="light" className="h-full antialiased">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light';}catch(e){document.documentElement.dataset.theme='light';}`,
          }}
        />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
