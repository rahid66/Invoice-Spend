import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { deleteFinancialData } from "@/lib/data/delete-financial";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as Record<string, unknown>;

  if (body.confirm !== "DELETE") {
    return NextResponse.json(
      {
        ok: false,
        message: "Type DELETE to confirm wiping financial data.",
      },
      { status: 400 },
    );
  }

  deleteFinancialData();

  revalidatePath("/");
  revalidatePath("/vendors");
  revalidatePath("/review");
  revalidatePath("/settings");

  return NextResponse.json({ ok: true });
}
