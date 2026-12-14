import type { Metadata } from "next";
import { Archivo, Geist_Mono } from "next/font/google";
import AppShell from "@/components/AppShell";
import { RoleProvider } from "@/context/RoleContext";
import { redirect } from "next/navigation";
import { getAuthUserId, getSessionUser } from "@/lib/auth";
import "./globals.css";

// Archivo: a grotesque with a width axis, used wide and italic for the BAYANI wordmark.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["wdth"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Bayani Trucking Services",
  description: "Delivery management system for Bayani Trucking Services",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getSessionUser();

  // Signed in, but the login has no access any more (employee marked inactive, or no
  // profile): end the session instead of rendering a half-working page.
  if (!user && (await getAuthUserId())) {
    redirect("/auth/signout?reason=inactive");
  }

  return (
    <html lang="en">
      <body
        className={`${archivo.variable} ${geistMono.variable} min-h-screen antialiased page-gradient`}
      >
        {user ? (
          <RoleProvider
            user={{
              id: user.id,
              email: user.email,
              role: user.role,
              employeeName: user.employeeName,
              isDriver: user.isDriver,
            }}
          >
            <AppShell>{children}</AppShell>
          </RoleProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
