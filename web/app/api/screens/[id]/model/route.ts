import { sql } from "@/lib/db";
import { isUuid } from "@/lib/api";
import { buildHall, type HallLayout } from "@/lib/halls/layout";

/**
 * The 3D model of a hall its cinema drew, built from the saved layout. A screen's layout never
 * changes (a redrawn hall is a new screen), so the model can be cached for good.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = isUuid(id)
    ? ((await sql`select name, layout from stadiums where id = ${id.toLowerCase()} and engine_venue = 'custom'`)[0] as { name: string; layout: HallLayout } | undefined)
    : undefined;
  if (!row) return Response.json({ error: "not_found" }, { status: 404 });
  const { model } = buildHall(row.layout, row.name);
  return Response.json(model, { headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" } });
}
