import "@fontsource-variable/montserrat";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./style.css";
export const metadata = {
  title: "Action OS · Inventory",
  description:
    "Receive supplies, track stock and plan your next order across shifts.",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icon-192.png" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
