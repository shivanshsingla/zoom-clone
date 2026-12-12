import "./globals.css";
import { ToastProvider } from "@/hooks/useToast";

export const metadata = {
  title: "Zoom Workplace Clone — Video Conferencing",
  description:
    "Independent full-stack assignment replicating Zoom Web Client UI, scheduling, pre-join, and conferencing workflows.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full bg-[var(--bg-canvas)] text-[var(--text-body)] antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
