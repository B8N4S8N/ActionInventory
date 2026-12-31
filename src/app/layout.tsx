import "@fontsource-variable/montserrat";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./style.css";
export const metadata = {
  title: "Action OS · Inventory",
  description:
    "See what’s on hand, track supplies across shifts and plan your next order. Try the interactive inventory demo.",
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
