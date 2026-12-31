import "@fontsource-variable/montserrat";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./style.css";
export const metadata = {
  title: "Action OS",
  description:
    "Manage nonprofit facilities, teams and inventory in one workspace. Assign access by site and track supplies across shifts.",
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
