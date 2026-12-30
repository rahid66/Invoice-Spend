import "server-only";

import { eq } from "drizzle-orm";
import { blockedSenders, db, vendors } from "@/lib/db";
import {
  learnableVendorDomain,
  normalizeSender,
  normalizeVendorName,
  parseVendorDomains,
  senderDomain,
  vendorMatchKey,
} from "@/lib/vendors/normalize";

function nowIso() {
  return new Date().toISOString();
}

export function listVendors() {
  return db.select().from(vendors).all();
}

export function findVendorById(id: number) {
  return db.select().from(vendors).where(eq(vendors.id, id)).get() ?? null;
}

export function findVendorByName(name: string) {
  const key = vendorMatchKey(name);
  if (!key) {
    return null;
  }

  return (
    listVendors().find((vendor) => vendorMatchKey(vendor.name) === key) ?? null
  );
}

export function findVendorByDomain(domain: string | null) {
  if (!domain) {
    return null;
  }

  const normalized = domain.toLowerCase();
  return (
    listVendors().find((vendor) =>
      parseVendorDomains(vendor.domains).includes(normalized),
    ) ?? null
  );
}

export function isSenderBlocked(fromEmail: string | null | undefined) {
  const email = normalizeSender(fromEmail);
  if (!email) {
    return false;
  }

  const domain = senderDomain(email);
  const blocked = db.select().from(blockedSenders).all();

  return blocked.some((row) => {
    if (row.kind === "email") {
      return row.sender === email;
    }

    return Boolean(domain && row.sender === domain);
  });
}

export function blockSender(fromEmail: string | null | undefined) {
  const email = normalizeSender(fromEmail);
  if (!email) {
    return null;
  }

  db.insert(blockedSenders)
    .values({
      sender: email,
      kind: "email",
    })
    .onConflictDoNothing()
    .run();

  return email;
}

function mergeDomains(existingJson: string, nextDomain: string | null) {
  const domains = new Set(parseVendorDomains(existingJson));
  if (nextDomain) {
    domains.add(nextDomain);
  }

  return JSON.stringify([...domains].sort());
}

// Confirming a vendor stores the name and, when it is safe, the sender
// domain. Later imports can reuse that vendor even if the display name
// is written slightly differently.
export function rememberVendor(input: {
  name: string;
  fromEmail?: string | null;
  billingType?: "subscription" | "one_time";
}) {
  const name = normalizeVendorName(input.name);
  if (!name) {
    throw new Error("Vendor name is required.");
  }

  const domain = learnableVendorDomain(input.fromEmail);
  const existing =
    findVendorByName(name) ?? (domain ? findVendorByDomain(domain) : null);
  const timestamp = nowIso();

  if (existing) {
    db.update(vendors)
      .set({
        domains: mergeDomains(existing.domains, domain),
        isBlocked: false,
        isSubscription:
          existing.isSubscription || input.billingType === "subscription",
        updatedAt: timestamp,
      })
      .where(eq(vendors.id, existing.id))
      .run();

    return db.select().from(vendors).where(eq(vendors.id, existing.id)).get()!;
  }

  const inserted = db
    .insert(vendors)
    .values({
      name,
      domains: JSON.stringify(domain ? [domain] : []),
      isSubscription: input.billingType === "subscription",
      isBlocked: false,
      updatedAt: timestamp,
    })
    .returning()
    .get();

  return inserted;
}
