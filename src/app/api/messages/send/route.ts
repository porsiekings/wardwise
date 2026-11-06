import { sendDueMessages } from "@/lib/messaging/send";

// POST /api/messages/send — for the scheduled job that sends retries every minute.
// Needs the MESSAGES_SECRET; without it set, the route is closed.
export async function POST(request: Request) {
  const secret = process.env.MESSAGES_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Not allowed.", { status: 401 });
  }
  return Response.json(await sendDueMessages());
}
