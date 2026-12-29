import Dashboard from "@/components/Dashboard";
import { getPublicState } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialState = getPublicState();
  return <Dashboard initialState={initialState} />;
}
