import { notFound } from "next/navigation";

// Unknown paths under a locale render the branded not-found page inside the locale layout,
// instead of the framework's default English 404.
export default function UnknownRoute() {
  notFound();
}
