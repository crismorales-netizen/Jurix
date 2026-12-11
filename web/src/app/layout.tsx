import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jurix",
  description: "Gestión de estudios jurídicos",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full font-sans">
        <Suspense>{children}</Suspense>
      </body>
    </html>
  );
}
