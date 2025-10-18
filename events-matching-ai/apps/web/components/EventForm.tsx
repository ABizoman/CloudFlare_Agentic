"use client";

import { FormEvent, useState } from "react";
import { createEventSchema, CreateEventInput } from "../lib/schemas";

interface EventFormProps {
  onSubmit?(payload: CreateEventInput): Promise<void> | void;
}

const defaultForm: CreateEventInput = {
  name: "",
  description: "",
  date: "",
};

export function EventForm({ onSubmit }: EventFormProps) {
  const [form, setForm] = useState<CreateEventInput>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = createEventSchema.safeParse(form);

    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    setError(null);

    if (onSubmit) {
      await onSubmit(validation.data);
    }

    setForm(defaultForm);
  }

  return (
    <form onSubmit={handleSubmit}>
      <fieldset>
        <legend>Create Event</legend>

        <label>
          Name
          <input
            value={form.name}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, name: event.target.value }))
            }
            required
          />
        </label>

        <label>
          Description
          <textarea
            value={form.description}
            onChange={(event) =>
              setForm((prev) => ({
                ...prev,
                description: event.target.value,
              }))
            }
            required
          />
        </label>

        <label>
          Date
          <input
            type="date"
            value={form.date}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, date: event.target.value }))
            }
            required
          />
        </label>

        {error && <p>{error}</p>}

        <button type="submit">Save</button>
      </fieldset>
    </form>
  );
}
