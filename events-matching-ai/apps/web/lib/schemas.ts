import { z } from "zod";

export const createEventSchema = z.object({
  name: z.string().min(1, "Event name is required"),
  description: z.string().min(1, "Event description is required"),
  date: z.string().min(1, "Event date is required"),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
