import { TicketPriority, TicketStatus } from "@prisma/client";
import { describe, expect, test } from "vitest";
import {
  createAnnouncementSchema,
  createResidentTicketSchema,
  createTicketSchema,
  reopenResidentTicketSchema,
  updateTicketSchema,
} from "@/lib/validations/operations";

describe("Phase 7 unit tests: maintenance, announcement, and portal Zod schemas", () => {
  test("validates staff ticket creation and workflow updates", () => {
    const valid = createTicketSchema.parse({
      propertyId: "prop_koramangala",
      title: "AC compressor noise",
      description: "Floor 2 unit rattling during evening hours.",
      priority: TicketPriority.HIGH,
    });
    expect(valid.priority).toBe(TicketPriority.HIGH);

    const upd = updateTicketSchema.parse({
      ticketId: "tk_1",
      status: TicketStatus.RESOLVED,
      note: "Balanced fan blade and replaced cushion pad.",
    });
    expect(upd.status).toBe(TicketStatus.RESOLVED);
  });

  test("rejects short or empty descriptions and reopen notes", () => {
    expect(() =>
      createResidentTicketSchema.parse({
        title: "Wi",
        description: "bad",
        priority: TicketPriority.NORMAL,
      }),
    ).toThrow();

    expect(() =>
      reopenResidentTicketSchema.parse({
        ticketId: "tk_1",
        note: "x",
      }),
    ).toThrow();

    expect(() =>
      createAnnouncementSchema.parse({
        propertyId: "prop_koramangala",
        title: "No",
        body: "123",
      }),
    ).toThrow();
  });
});
