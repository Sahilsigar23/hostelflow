import { pathToFileURL } from "node:url";
import {
  AccommodationMode,
  AgreementStatus,
  AllocationStatus,
  BedStatus,
  DocumentVerification,
  InvoiceLineKind,
  InvoiceStatus,
  LedgerEntryType,
  MembershipStatus,
  PaymentMethod,
  PaymentStatus,
  PlanTier,
  PrismaClient,
  ResidentStatus,
  StaffRole,
  TicketPriority,
  TicketStatus,
} from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient();

export const DEMO_PASSWORD =
  process.env.SEED_DEMO_PASSWORD?.trim() || "HfDemo!2026#Sep9";

export async function main(): Promise<void> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const org = await prisma.organization.upsert({
    where: { slug: "aarav-residency" },
    update: {
      name: "Aarav Residency",
      mode: AccommodationMode.PRIVATE_HOSTEL,
      plan: PlanTier.PROFESSIONAL,
      bedQuota: 200,
      timezone: "Asia/Kolkata",
      archivedAt: null,
    },
    create: {
      id: "org_aarav_residency",
      name: "Aarav Residency",
      slug: "aarav-residency",
      mode: AccommodationMode.PRIVATE_HOSTEL,
      plan: PlanTier.PROFESSIONAL,
      bedQuota: 200,
      timezone: "Asia/Kolkata",
    },
  });

  const owner = await prisma.user.upsert({
    where: { email: "owner@aaravresidency.in" },
    update: { name: "Vikram Mehta", passwordHash },
    create: {
      id: "usr_owner",
      name: "Vikram Mehta",
      email: "owner@aaravresidency.in",
      passwordHash,
      emailVerified: new Date("2026-12-01T09:00:00.000Z"),
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@aaravresidency.in" },
    update: { name: "Priya Nair", passwordHash },
    create: {
      id: "usr_admin",
      name: "Priya Nair",
      email: "admin@aaravresidency.in",
      passwordHash,
      emailVerified: new Date("2026-12-01T09:00:00.000Z"),
    },
  });

  const accountant = await prisma.user.upsert({
    where: { email: "accountant@aaravresidency.in" },
    update: { name: "Suresh Kulkarni", passwordHash },
    create: {
      id: "usr_accountant",
      name: "Suresh Kulkarni",
      email: "accountant@aaravresidency.in",
      passwordHash,
      emailVerified: new Date("2026-12-01T09:00:00.000Z"),
    },
  });

  const maintenance = await prisma.user.upsert({
    where: { email: "maintenance@aaravresidency.in" },
    update: { name: "Ramesh Gowda", passwordHash },
    create: {
      id: "usr_maintenance",
      name: "Ramesh Gowda",
      email: "maintenance@aaravresidency.in",
      passwordHash,
      emailVerified: new Date("2026-12-01T09:00:00.000Z"),
    },
  });

  const residentUser = await prisma.user.upsert({
    where: { email: "resident1@aaravresidency.in" },
    update: { name: "Rohan Verma", passwordHash },
    create: {
      id: "usr_resident1",
      name: "Rohan Verma",
      email: "resident1@aaravresidency.in",
      passwordHash,
      emailVerified: new Date("2026-12-01T09:00:00.000Z"),
    },
  });

  const staffMemberships: Array<{ userId: string; role: StaffRole }> = [
    { userId: owner.id, role: StaffRole.OWNER },
    { userId: admin.id, role: StaffRole.ADMINISTRATOR },
    { userId: accountant.id, role: StaffRole.ACCOUNTANT },
    { userId: maintenance.id, role: StaffRole.MAINTENANCE },
  ];

  for (const m of staffMemberships) {
    await prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: org.id,
          userId: m.userId,
        },
      },
      update: {
        role: m.role,
        status: MembershipStatus.ACTIVE,
      },
      create: {
        organizationId: org.id,
        userId: m.userId,
        role: m.role,
        status: MembershipStatus.ACTIVE,
      },
    });
  }

  const koramangala = await prisma.property.upsert({
    where: { id: "prop_koramangala" },
    update: {
      organizationId: org.id,
      name: "Koramangala Boys PG",
      addressLine: "42, 4th Block, 80 Feet Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560034",
      billingDay: 1,
      noticePeriodDays: 30,
      defaultDeposit: "15000.00",
      archivedAt: null,
    },
    create: {
      id: "prop_koramangala",
      organizationId: org.id,
      name: "Koramangala Boys PG",
      addressLine: "42, 4th Block, 80 Feet Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560034",
      billingDay: 1,
      noticePeriodDays: 30,
      defaultDeposit: "15000.00",
    },
  });

  const indiranagar = await prisma.property.upsert({
    where: { id: "prop_indiranagar" },
    update: {
      organizationId: org.id,
      name: "Indiranagar Studio Hostel",
      addressLine: "18, 12th Main, HAL 2nd Stage",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560008",
      billingDay: 1,
      noticePeriodDays: 30,
      defaultDeposit: "20000.00",
      archivedAt: null,
    },
    create: {
      id: "prop_indiranagar",
      organizationId: org.id,
      name: "Indiranagar Studio Hostel",
      addressLine: "18, 12th Main, HAL 2nd Stage",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560008",
      billingDay: 1,
      noticePeriodDays: 30,
      defaultDeposit: "20000.00",
    },
  });

  const assignments: Array<{ propertyId: string; userId: string }> = [
    { propertyId: koramangala.id, userId: admin.id },
    { propertyId: koramangala.id, userId: maintenance.id },
    { propertyId: koramangala.id, userId: accountant.id },
    { propertyId: indiranagar.id, userId: accountant.id },
  ];

  for (const a of assignments) {
    await prisma.propertyAssignment.upsert({
      where: {
        propertyId_userId: {
          propertyId: a.propertyId,
          userId: a.userId,
        },
      },
      update: {},
      create: a,
    });
  }

  // Buildings, Floors, RoomTypes, Rooms, Beds
  const kBuilding = await prisma.building.upsert({
    where: {
      propertyId_name: { propertyId: koramangala.id, name: "Block A" },
    },
    update: {},
    create: {
      id: "bld_k_a",
      propertyId: koramangala.id,
      name: "Block A",
    },
  });

  const kFloor1 = await prisma.floor.upsert({
    where: { buildingId_level: { buildingId: kBuilding.id, level: 1 } },
    update: { name: "First Floor" },
    create: {
      id: "flr_k_1",
      buildingId: kBuilding.id,
      name: "First Floor",
      level: 1,
    },
  });

  const kFloor2 = await prisma.floor.upsert({
    where: { buildingId_level: { buildingId: kBuilding.id, level: 2 } },
    update: { name: "Second Floor" },
    create: {
      id: "flr_k_2",
      buildingId: kBuilding.id,
      name: "Second Floor",
      level: 2,
    },
  });

  const kTwin = await prisma.roomType.upsert({
    where: {
      propertyId_name: { propertyId: koramangala.id, name: "Twin Sharing AC" },
    },
    update: { sharingCount: 2 },
    create: {
      id: "rt_k_twin",
      propertyId: koramangala.id,
      name: "Twin Sharing AC",
      sharingCount: 2,
    },
  });

  const kTriple = await prisma.roomType.upsert({
    where: {
      propertyId_name: { propertyId: koramangala.id, name: "Triple Sharing" },
    },
    update: { sharingCount: 3 },
    create: {
      id: "rt_k_triple",
      propertyId: koramangala.id,
      name: "Triple Sharing",
      sharingCount: 3,
    },
  });

  const kRoom101 = await prisma.room.upsert({
    where: { propertyId_number: { propertyId: koramangala.id, number: "101" } },
    update: { floorId: kFloor1.id, roomTypeId: kTwin.id, archivedAt: null },
    create: {
      id: "rm_k_101",
      propertyId: koramangala.id,
      floorId: kFloor1.id,
      roomTypeId: kTwin.id,
      number: "101",
    },
  });

  const kRoom201 = await prisma.room.upsert({
    where: { propertyId_number: { propertyId: koramangala.id, number: "201" } },
    update: { floorId: kFloor2.id, roomTypeId: kTriple.id, archivedAt: null },
    create: {
      id: "rm_k_201",
      propertyId: koramangala.id,
      floorId: kFloor2.id,
      roomTypeId: kTriple.id,
      number: "201",
    },
  });

  const kBed101A = await prisma.bed.upsert({
    where: { propertyId_code: { propertyId: koramangala.id, code: "101-A" } },
    update: {
      roomId: kRoom101.id,
      status: BedStatus.OCCUPIED,
      monthlyRent: "9500.00",
      archivedAt: null,
    },
    create: {
      id: "bed_k_101a",
      propertyId: koramangala.id,
      roomId: kRoom101.id,
      code: "101-A",
      status: BedStatus.OCCUPIED,
      monthlyRent: "9500.00",
    },
  });

  const kBed101B = await prisma.bed.upsert({
    where: { propertyId_code: { propertyId: koramangala.id, code: "101-B" } },
    update: {
      roomId: kRoom101.id,
      status: BedStatus.RESERVED,
      monthlyRent: "9500.00",
      archivedAt: null,
    },
    create: {
      id: "bed_k_101b",
      propertyId: koramangala.id,
      roomId: kRoom101.id,
      code: "101-B",
      status: BedStatus.RESERVED,
      monthlyRent: "9500.00",
    },
  });

  await prisma.bed.upsert({
    where: { propertyId_code: { propertyId: koramangala.id, code: "201-A" } },
    update: {
      roomId: kRoom201.id,
      status: BedStatus.VACANT,
      monthlyRent: "7500.00",
      archivedAt: null,
    },
    create: {
      id: "bed_k_201a",
      propertyId: koramangala.id,
      roomId: kRoom201.id,
      code: "201-A",
      status: BedStatus.VACANT,
      monthlyRent: "7500.00",
    },
  });

  const kBed201B = await prisma.bed.upsert({
    where: { propertyId_code: { propertyId: koramangala.id, code: "201-B" } },
    update: {
      roomId: kRoom201.id,
      status: BedStatus.MAINTENANCE,
      monthlyRent: "7500.00",
      archivedAt: null,
    },
    create: {
      id: "bed_k_201b",
      propertyId: koramangala.id,
      roomId: kRoom201.id,
      code: "201-B",
      status: BedStatus.MAINTENANCE,
      monthlyRent: "7500.00",
    },
  });

  await prisma.bed.upsert({
    where: { propertyId_code: { propertyId: koramangala.id, code: "201-C" } },
    update: {
      roomId: kRoom201.id,
      status: BedStatus.VACANT,
      monthlyRent: "7500.00",
      archivedAt: null,
    },
    create: {
      id: "bed_k_201c",
      propertyId: koramangala.id,
      roomId: kRoom201.id,
      code: "201-C",
      status: BedStatus.VACANT,
      monthlyRent: "7500.00",
    },
  });

  // Property 2: Indiranagar
  const iBuilding = await prisma.building.upsert({
    where: {
      propertyId_name: { propertyId: indiranagar.id, name: "Main Wing" },
    },
    update: {},
    create: {
      id: "bld_i_main",
      propertyId: indiranagar.id,
      name: "Main Wing",
    },
  });

  const iFloor1 = await prisma.floor.upsert({
    where: { buildingId_level: { buildingId: iBuilding.id, level: 1 } },
    update: { name: "First Floor" },
    create: {
      id: "flr_i_1",
      buildingId: iBuilding.id,
      name: "First Floor",
      level: 1,
    },
  });

  const iSingle = await prisma.roomType.upsert({
    where: {
      propertyId_name: {
        propertyId: indiranagar.id,
        name: "Single Studio AC",
      },
    },
    update: { sharingCount: 1 },
    create: {
      id: "rt_i_single",
      propertyId: indiranagar.id,
      name: "Single Studio AC",
      sharingCount: 1,
    },
  });

  const iRoom301 = await prisma.room.upsert({
    where: { propertyId_number: { propertyId: indiranagar.id, number: "301" } },
    update: { floorId: iFloor1.id, roomTypeId: iSingle.id, archivedAt: null },
    create: {
      id: "rm_i_301",
      propertyId: indiranagar.id,
      floorId: iFloor1.id,
      roomTypeId: iSingle.id,
      number: "301",
    },
  });

  const iRoom302 = await prisma.room.upsert({
    where: { propertyId_number: { propertyId: indiranagar.id, number: "302" } },
    update: { floorId: iFloor1.id, roomTypeId: iSingle.id, archivedAt: null },
    create: {
      id: "rm_i_302",
      propertyId: indiranagar.id,
      floorId: iFloor1.id,
      roomTypeId: iSingle.id,
      number: "302",
    },
  });

  const iBed301A = await prisma.bed.upsert({
    where: { propertyId_code: { propertyId: indiranagar.id, code: "301-A" } },
    update: {
      roomId: iRoom301.id,
      status: BedStatus.OCCUPIED,
      monthlyRent: "14500.00",
      archivedAt: null,
    },
    create: {
      id: "bed_i_301a",
      propertyId: indiranagar.id,
      roomId: iRoom301.id,
      code: "301-A",
      status: BedStatus.OCCUPIED,
      monthlyRent: "14500.00",
    },
  });

  await prisma.bed.upsert({
    where: { propertyId_code: { propertyId: indiranagar.id, code: "302-A" } },
    update: {
      roomId: iRoom302.id,
      status: BedStatus.VACANT,
      monthlyRent: "14500.00",
      archivedAt: null,
    },
    create: {
      id: "bed_i_302a",
      propertyId: indiranagar.id,
      roomId: iRoom302.id,
      code: "302-A",
      status: BedStatus.VACANT,
      monthlyRent: "14500.00",
    },
  });

  // Residents
  const resRohan = await prisma.resident.upsert({
    where: {
      organizationId_email: {
        organizationId: org.id,
        email: "resident1@aaravresidency.in",
      },
    },
    update: {
      propertyId: koramangala.id,
      userId: residentUser.id,
      firstName: "Rohan",
      lastName: "Verma",
      phone: "+91-9845011223",
      status: ResidentStatus.ACTIVE,
      agreementStatus: AgreementStatus.SIGNED,
    },
    create: {
      id: "res_rohan",
      organizationId: org.id,
      propertyId: koramangala.id,
      userId: residentUser.id,
      firstName: "Rohan",
      lastName: "Verma",
      email: "resident1@aaravresidency.in",
      phone: "+91-9845011223",
      status: ResidentStatus.ACTIVE,
      agreementStatus: AgreementStatus.SIGNED,
    },
  });

  await prisma.emergencyContact.upsert({
    where: { residentId: resRohan.id },
    update: {
      name: "Rajesh Verma",
      phone: "+91-9845099887",
      relationship: "Father",
    },
    create: {
      residentId: resRohan.id,
      name: "Rajesh Verma",
      phone: "+91-9845099887",
      relationship: "Father",
    },
  });

  await prisma.residentDocument.upsert({
    where: { id: "doc_rohan_1" },
    update: {
      residentId: resRohan.id,
      documentType: "PASSPORT",
      lastFour: "4821",
      status: DocumentVerification.VERIFIED,
    },
    create: {
      id: "doc_rohan_1",
      residentId: resRohan.id,
      documentType: "PASSPORT",
      lastFour: "4821",
      status: DocumentVerification.VERIFIED,
    },
  });

  const resKarthik = await prisma.resident.upsert({
    where: {
      organizationId_email: {
        organizationId: org.id,
        email: "karthik.rao@example.in",
      },
    },
    update: {
      propertyId: koramangala.id,
      firstName: "Karthik",
      lastName: "Rao",
      phone: "+91-9880123456",
      status: ResidentStatus.PROSPECT,
      agreementStatus: AgreementStatus.PENDING,
    },
    create: {
      id: "res_karthik",
      organizationId: org.id,
      propertyId: koramangala.id,
      firstName: "Karthik",
      lastName: "Rao",
      email: "karthik.rao@example.in",
      phone: "+91-9880123456",
      status: ResidentStatus.PROSPECT,
      agreementStatus: AgreementStatus.PENDING,
    },
  });

  const resAnanya = await prisma.resident.upsert({
    where: {
      organizationId_email: {
        organizationId: org.id,
        email: "ananya.sen@example.in",
      },
    },
    update: {
      propertyId: indiranagar.id,
      firstName: "Ananya",
      lastName: "Sen",
      phone: "+91-9740054321",
      status: ResidentStatus.ACTIVE,
      agreementStatus: AgreementStatus.SIGNED,
    },
    create: {
      id: "res_ananya",
      organizationId: org.id,
      propertyId: indiranagar.id,
      firstName: "Ananya",
      lastName: "Sen",
      email: "ananya.sen@example.in",
      phone: "+91-9740054321",
      status: ResidentStatus.ACTIVE,
      agreementStatus: AgreementStatus.SIGNED,
    },
  });

  // BedAllocations & CheckIns (idempotent by deterministic ID)
  const allocRohan = await prisma.bedAllocation.upsert({
    where: { id: "alloc_rohan_101a" },
    update: {
      bedId: kBed101A.id,
      residentId: resRohan.id,
      status: AllocationStatus.ACTIVE,
      startDate: new Date("2026-11-01T00:00:00.000Z"),
      monthlyRent: "9500.00",
      reason: "Initial move-in",
    },
    create: {
      id: "alloc_rohan_101a",
      bedId: kBed101A.id,
      residentId: resRohan.id,
      status: AllocationStatus.ACTIVE,
      startDate: new Date("2026-11-01T00:00:00.000Z"),
      monthlyRent: "9500.00",
      reason: "Initial move-in",
    },
  });

  await prisma.checkIn.upsert({
    where: { allocationId: allocRohan.id },
    update: {
      checkedInAt: new Date("2026-11-01T10:30:00.000Z"),
      rulesAcknowledged: true,
    },
    create: {
      allocationId: allocRohan.id,
      checkedInAt: new Date("2026-11-01T10:30:00.000Z"),
      rulesAcknowledged: true,
    },
  });

  await prisma.bedAllocation.upsert({
    where: { id: "alloc_karthik_101b" },
    update: {
      bedId: kBed101B.id,
      residentId: resKarthik.id,
      status: AllocationStatus.RESERVED,
      startDate: new Date("2026-12-10T00:00:00.000Z"),
      monthlyRent: "9500.00",
      reason: "Upcoming arrival hold",
    },
    create: {
      id: "alloc_karthik_101b",
      bedId: kBed101B.id,
      residentId: resKarthik.id,
      status: AllocationStatus.RESERVED,
      startDate: new Date("2026-12-10T00:00:00.000Z"),
      monthlyRent: "9500.00",
      reason: "Upcoming arrival hold",
    },
  });

  const allocAnanya = await prisma.bedAllocation.upsert({
    where: { id: "alloc_ananya_301a" },
    update: {
      bedId: iBed301A.id,
      residentId: resAnanya.id,
      status: AllocationStatus.ACTIVE,
      startDate: new Date("2026-11-15T00:00:00.000Z"),
      monthlyRent: "14500.00",
      reason: "Initial move-in",
    },
    create: {
      id: "alloc_ananya_301a",
      bedId: iBed301A.id,
      residentId: resAnanya.id,
      status: AllocationStatus.ACTIVE,
      startDate: new Date("2026-11-15T00:00:00.000Z"),
      monthlyRent: "14500.00",
      reason: "Initial move-in",
    },
  });

  await prisma.checkIn.upsert({
    where: { allocationId: allocAnanya.id },
    update: {
      checkedInAt: new Date("2026-11-15T12:00:00.000Z"),
      rulesAcknowledged: true,
    },
    create: {
      allocationId: allocAnanya.id,
      checkedInAt: new Date("2026-11-15T12:00:00.000Z"),
      rulesAcknowledged: true,
    },
  });

  // Deposits
  await prisma.securityDeposit.upsert({
    where: { residentId: resRohan.id },
    update: {
      amount: "15000.00",
      receivedAt: new Date("2026-11-01T10:30:00.000Z"),
    },
    create: {
      residentId: resRohan.id,
      amount: "15000.00",
      receivedAt: new Date("2026-11-01T10:30:00.000Z"),
    },
  });

  await prisma.securityDeposit.upsert({
    where: { residentId: resAnanya.id },
    update: {
      amount: "20000.00",
      receivedAt: new Date("2026-11-15T12:00:00.000Z"),
    },
    create: {
      residentId: resAnanya.id,
      amount: "20000.00",
      receivedAt: new Date("2026-11-15T12:00:00.000Z"),
    },
  });

  // Invoices, Payments, Ledger
  const invRohan = await prisma.invoice.upsert({
    where: {
      residentId_periodStart: {
        residentId: resRohan.id,
        periodStart: new Date("2026-12-01T00:00:00.000Z"),
      },
    },
    update: {
      status: InvoiceStatus.PARTIALLY_PAID,
      subtotal: "9500.00",
      total: "9500.00",
      issuedAt: new Date("2026-12-01T06:00:00.000Z"),
    },
    create: {
      id: "inv_rohan_2026_12",
      organizationId: org.id,
      propertyId: koramangala.id,
      residentId: resRohan.id,
      number: "INV-2026-12-0001",
      periodStart: new Date("2026-12-01T00:00:00.000Z"),
      periodEnd: new Date("2026-12-31T00:00:00.000Z"),
      status: InvoiceStatus.PARTIALLY_PAID,
      subtotal: "9500.00",
      total: "9500.00",
      issuedAt: new Date("2026-12-01T06:00:00.000Z"),
    },
  });

  await prisma.invoiceLine.upsert({
    where: { id: "invl_rohan_2026_12_rent" },
    update: {
      invoiceId: invRohan.id,
      kind: InvoiceLineKind.RENT,
      description: "December 2026 Bed Rent (101-A)",
      amount: "9500.00",
    },
    create: {
      id: "invl_rohan_2026_12_rent",
      invoiceId: invRohan.id,
      kind: InvoiceLineKind.RENT,
      description: "December 2026 Bed Rent (101-A)",
      amount: "9500.00",
    },
  });

  const payRohan = await prisma.payment.upsert({
    where: {
      organizationId_idempotencyKey: {
        organizationId: org.id,
        idempotencyKey: "seed_pay_rohan_dec_partial",
      },
    },
    update: {
      amount: "5000.00",
      status: PaymentStatus.CONFIRMED,
      method: PaymentMethod.UPI,
      receivedAt: new Date("2026-12-03T11:15:00.000Z"),
      note: "Partial UPI transfer",
    },
    create: {
      id: "pay_rohan_dec_1",
      organizationId: org.id,
      residentId: resRohan.id,
      amount: "5000.00",
      status: PaymentStatus.CONFIRMED,
      method: PaymentMethod.UPI,
      idempotencyKey: "seed_pay_rohan_dec_partial",
      receivedAt: new Date("2026-12-03T11:15:00.000Z"),
      note: "Partial UPI transfer",
    },
  });

  await prisma.paymentAllocation.upsert({
    where: {
      paymentId_invoiceId: {
        paymentId: payRohan.id,
        invoiceId: invRohan.id,
      },
    },
    update: { amount: "5000.00" },
    create: {
      paymentId: payRohan.id,
      invoiceId: invRohan.id,
      amount: "5000.00",
    },
  });

  await prisma.ledgerEntry.upsert({
    where: { id: "led_rohan_deposit" },
    update: {},
    create: {
      id: "led_rohan_deposit",
      organizationId: org.id,
      residentId: resRohan.id,
      type: LedgerEntryType.DEPOSIT_RECEIVED,
      amount: "15000.00",
      memo: "Security deposit received at check-in",
    },
  });

  await prisma.ledgerEntry.upsert({
    where: { id: "led_rohan_charge_dec" },
    update: {},
    create: {
      id: "led_rohan_charge_dec",
      organizationId: org.id,
      residentId: resRohan.id,
      type: LedgerEntryType.CHARGE,
      amount: "9500.00",
      memo: "Invoice INV-2026-12-0001 (December 2026)",
      invoiceId: invRohan.id,
    },
  });

  await prisma.ledgerEntry.upsert({
    where: { id: "led_rohan_pay_dec" },
    update: {},
    create: {
      id: "led_rohan_pay_dec",
      organizationId: org.id,
      residentId: resRohan.id,
      type: LedgerEntryType.PAYMENT,
      amount: "-5000.00",
      memo: "UPI payment received",
      invoiceId: invRohan.id,
      paymentId: payRohan.id,
    },
  });

  // Expense
  await prisma.expense.upsert({
    where: { id: "exp_k_water_dec" },
    update: {},
    create: {
      id: "exp_k_water_dec",
      organizationId: org.id,
      propertyId: koramangala.id,
      createdById: accountant.id,
      category: "Utilities",
      vendor: "BESCOM & BWSSB",
      amount: "12400.00",
      spentOn: new Date("2026-12-04T00:00:00.000Z"),
      note: "Monthly electricity and water bill",
    },
  });

  // Ticket + TicketEvent
  const ticket = await prisma.ticket.upsert({
    where: { id: "tkt_k_201b_ac" },
    update: {},
    create: {
      id: "tkt_k_201b_ac",
      organizationId: org.id,
      propertyId: koramangala.id,
      roomId: kRoom201.id,
      bedId: kBed201B.id,
      residentId: resRohan.id,
      assigneeId: maintenance.id,
      title: "Bed 201-B fan regulator replacement",
      description: "Regulator sparks at speed 3; bed marked in maintenance.",
      status: TicketStatus.ASSIGNED,
      priority: TicketPriority.HIGH,
    },
  });

  await prisma.ticketEvent.upsert({
    where: { id: "tkte_k_201b_1" },
    update: {},
    create: {
      id: "tkte_k_201b_1",
      ticketId: ticket.id,
      actorId: admin.id,
      status: TicketStatus.ASSIGNED,
      note: "Assigned to Ramesh Gowda for repair.",
    },
  });

  // Announcement + Notification
  await prisma.announcement.upsert({
    where: { id: "ann_k_water_tank" },
    update: {},
    create: {
      id: "ann_k_water_tank",
      organizationId: org.id,
      propertyId: koramangala.id,
      authorId: admin.id,
      title: "Overhead tank cleaning on Sunday 10 AM",
      body: "Water supply will pause between 10:00 AM and 12:30 PM on Sunday.",
    },
  });

  await prisma.notification.upsert({
    where: {
      userId_dedupeKey: {
        userId: residentUser.id,
        dedupeKey: "seed_welcome_resident1",
      },
    },
    update: {},
    create: {
      userId: residentUser.id,
      title: "Welcome to Aarav Residency",
      body: "Your Koramangala Boys PG portal is active for Bed 101-A.",
      dedupeKey: "seed_welcome_resident1",
    },
  });

  await prisma.auditLog.upsert({
    where: { id: "aud_seed_init" },
    update: {},
    create: {
      id: "aud_seed_init",
      organizationId: org.id,
      actorId: owner.id,
      action: "SEED_INITIALIZED",
      entityType: "Organization",
      entityId: org.id,
      summary:
        "Seeded demo organization, two properties, and five role accounts.",
    },
  });

  console.info("HostelFlow demo seed completed for organization:", org.name);
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main()
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
