import { connection } from "next/server";

export async function GET() {
  await connection(); // opt out of prerendering: health must be evaluated per request
  return Response.json({ data: { status: "ok" } });
}
