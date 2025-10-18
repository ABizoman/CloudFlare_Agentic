# Events Matching AI

This directory scaffolds a multi-runtime prototype with:

- `apps/web`: Next.js Pages app for creating events, reviewing shortlists, and browsing conversation threads.
- `apps/worker_py`: Python Cloudflare Worker responsible for AI calls, D1 access, and simulated messaging.
- `infra/d1`: Database schema and seed data for the D1 instance that stores events, talent, embeddings, and threads.

Each file contains starter placeholders so the app structure can evolve incrementally.
