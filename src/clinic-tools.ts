/**
 * Clinic tools exposed to the model — the "site's tools" side of AI Connect.
 * Each tool has a JSON Schema (structured answers) and a handler that
 * validates its arguments instead of trusting the model blindly.
 * All clinic data is fictional sample data.
 */

export const TREATMENTS = [
  { id: "checkup-clean", name: "Check-up & clean", priceUsd: 60 },
  { id: "whitening", name: "Teeth whitening", priceUsd: 180 },
  { id: "filling", name: "Filling", priceUsd: 90 },
  { id: "implant", name: "Dental implant", priceUsd: 1200 },
  { id: "invisalign-consult", name: "Invisalign consult", priceUsd: 0 },
] as const;

export const OPENING_HOURS: Record<string, { open: string; close: string } | null> = {
  monday: { open: "09:00", close: "18:00" },
  tuesday: { open: "09:00", close: "18:00" },
  wednesday: { open: "09:00", close: "18:00" },
  thursday: { open: "09:00", close: "18:00" },
  friday: { open: "09:00", close: "18:00" },
  saturday: { open: "10:00", close: "14:00" },
  sunday: null,
};

export interface BookingRequest {
  name: string;
  phone: string;
  treatmentId: string;
  day: string;
  time: string;
}

const bookings: BookingRequest[] = [];

export const TOOLS = [
  {
    name: "get_treatment_prices",
    description: "List BrightSmile Dental treatments with prices in USD.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "check_availability",
    description: "Check whether the clinic is open on a weekday and its hours.",
    inputSchema: {
      type: "object",
      properties: {
        day: { type: "string", enum: Object.keys(OPENING_HOURS) },
      },
      required: ["day"],
      additionalProperties: false,
    },
  },
  {
    name: "book_appointment",
    description: "Record a booking request for the front desk to confirm.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", minLength: 1 },
        phone: { type: "string", minLength: 7 },
        treatmentId: { type: "string", enum: TREATMENTS.map((t) => t.id) },
        day: { type: "string", enum: Object.keys(OPENING_HOURS) },
        time: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
      },
      required: ["name", "phone", "treatmentId", "day", "time"],
      additionalProperties: false,
    },
  },
];

export function callTool(name: string, args: Record<string, unknown>): unknown {
  switch (name) {
    case "get_treatment_prices":
      return { treatments: TREATMENTS };
    case "check_availability": {
      const day = String(args.day ?? "").toLowerCase();
      if (!(day in OPENING_HOURS)) throw new Error(`Unknown day: ${day}`);
      const hours = OPENING_HOURS[day];
      return hours
        ? { day, open: true, openTime: hours.open, closeTime: hours.close }
        : { day, open: false, note: "Closed on Sundays." };
    }
    case "book_appointment": {
      const booking = args as unknown as BookingRequest;
      if (!TREATMENTS.some((t) => t.id === booking.treatmentId)) {
        throw new Error(`Unknown treatment: ${booking.treatmentId}`);
      }
      const hours = OPENING_HOURS[String(booking.day).toLowerCase()];
      if (!hours) throw new Error(`Clinic is closed on ${booking.day}.`);
      if (booking.time < hours.open || booking.time >= hours.close) {
        throw new Error(
          `${booking.time} is outside ${booking.day} hours (${hours.open}-${hours.close}).`,
        );
      }
      bookings.push(booking);
      return {
        status: "requested",
        booking,
        note: "Front desk will confirm shortly.",
      };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
