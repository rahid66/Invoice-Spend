import { NextResponse } from "next/server";
import { disconnectGmail } from "@/lib/gmail/oauth";

export async function POST() {
  await disconnectGmail();
  return NextResponse.redirect(new URL("http://127.0.0.1:3000/settings"), 303);
}
