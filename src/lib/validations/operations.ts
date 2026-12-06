import { TicketPriority, TicketStatus } from "@prisma/client";
import { z } from "zod";

export const createTicketSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  title: z.string().trim().min(3, "Title is required").max(140),
  description: z.string().trim().min(5, "Description is required").max(1000),
  priority: z.nativeEnum(TicketPriority),
  roomId: z.string().trim().optional(),
  bedId: z.string().trim().optional(),
  residentId: z.string().trim().optional(),
  assigneeId: z.string().trim().optional(),
});

export const updateTicketSchema = z.object({
  ticketId: z.string().trim().min(1, "Ticket is required"),
  status: z.nativeEnum(TicketStatus),
  priority: z.nativeEnum(TicketPriority).optional(),
  assigneeId: z.string().trim().nullable().optional(),
  note: z.string().trim().min(2, "Update note is required").max(400),
});

export const createResidentTicketSchema = z.object({
  title: z.string().trim().min(3, "Subject is required").max(140),
  description: z.string().trim().min(5, "Please describe the issue").max(1000),
  priority: z.nativeEnum(TicketPriority),
});

export const reopenResidentTicketSchema = z.object({
  ticketId: z.string().trim().min(1, "Ticket is required"),
  note: z.string().trim().min(3, "Please state why you are reopening").max(300),
});

export const createAnnouncementSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  title: z.string().trim().min(3, "Title is required").max(140),
  body: z.string().trim().min(5, "Message body is required").max(2000),
  notifyResidents: z.boolean().default(true),
});

export const generateDueRemindersSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
});

export const markNotificationReadSchema = z.object({
  notificationId: z.string().trim().min(1, "Notification is required"),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type CreateResidentTicketInput = z.infer<
  typeof createResidentTicketSchema
>;
export type ReopenResidentTicketInput = z.infer<
  typeof reopenResidentTicketSchema
>;
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
