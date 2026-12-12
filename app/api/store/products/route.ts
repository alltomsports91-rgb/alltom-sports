import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageStore } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/utils";

async function requireOrganizer() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, response: NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 }) };
  }

  const admin = createAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!prof || !canManageStore(prof.role)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { ok: false, error: "Forbidden: only organizers can manage store products." },
        { status: 403 }
      ),
    };
  }

  return { ok: true as const, admin };
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await requireOrganizer();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const category = typeof body?.category === "string" ? body.category.trim() : "Accessories";
  const price = Number(body?.price);
  const stock = Number(body?.stock ?? 20);
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const imageUrl =
    typeof body?.image_url === "string" && body.image_url.trim()
      ? body.image_url.trim()
      : "/images/prod-jersey-home.jpg";
  const sizes = Array.isArray(body?.sizes) && body.sizes.length > 0 ? body.sizes : ["One Size"];

  if (!name || Number.isNaN(price) || price <= 0) {
    return NextResponse.json(
      { ok: false, error: "Valid product name and positive price are required." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.admin
    .from("products")
    .insert({
      name,
      category,
      price,
      stock: Math.max(0, Math.round(stock)),
      description,
      images: [imageUrl],
      sizes,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, product: data });
}

export async function PATCH(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await requireOrganizer();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "Product id is required." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body?.name === "string" && body.name.trim()) updates.name = body.name.trim();
  if (typeof body?.category === "string" && body.category.trim()) updates.category = body.category.trim();
  if (body?.price !== undefined && !Number.isNaN(Number(body.price))) {
    updates.price = Math.max(1, Number(body.price));
  }
  if (body?.stock !== undefined && !Number.isNaN(Number(body.stock))) {
    updates.stock = Math.max(0, Math.round(Number(body.stock)));
  }
  if (typeof body?.description === "string") updates.description = body.description.trim();
  if (typeof body?.image_url === "string" && body.image_url.trim()) {
    updates.images = [body.image_url.trim()];
  }
  if (Array.isArray(body?.sizes) && body.sizes.length > 0) {
    updates.sizes = body.sizes;
  }

  const { data, error } = await auth.admin
    .from("products")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, product: data });
}

export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }
  const auth = await requireOrganizer();
  if (!auth.ok) return auth.response;

  const idFromQuery = request.nextUrl.searchParams.get("id");
  const body = idFromQuery ? null : await request.json().catch(() => null);
  const id = idFromQuery || (typeof body?.id === "string" ? body.id : "");

  if (!id) {
    return NextResponse.json({ ok: false, error: "Product id is required." }, { status: 400 });
  }

  const { error } = await auth.admin.from("products").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
