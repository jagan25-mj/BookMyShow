import { Scanner } from "@/components/manage/Scanner";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Scan tickets" };

export default async function CheckIn() {
  await requireRole("/organizer/check-in", "organizer", "admin");
  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Scan tickets</h1>
      <p className="mt-2 text-muted">Point the camera at a ticket’s QR code, or type the code. Each ticket gets in once.</p>
      <Scanner />
    </div>
  );
}
