# Technology stack

| Area | Current implementation |
| --- | --- |
| Frontend | React 19, TypeScript and Vite 6. React Router loads volunteer, coordinator and auth routes. |
| UI | Tailwind CSS v4, locally maintained Radix-based components and Lucide icons. |
| Data and access | Supabase JS connects the browser to Supabase Auth and PostgreSQL. Row Level Security and role-checked database functions protect data and writes. |
| Email and scheduling | Supabase Auth sends authentication email. PostgreSQL queues application email. Edge Functions process the queue through SMTP, with scheduled jobs using `pg_cron` and `pg_net`. |
| Hosting | Vercel serves the Vite `dist` build. Another static host can serve the same output with an SPA fallback. |

The browser uses only the public Supabase URL and publishable/anon key. SMTP credentials and service-role secrets stay in server-side configuration.

| Repository area | Contents |
| --- | --- |
| [src/app/routes](../src/app/routes) | Screens and route workflows |
| [src/components](../src/components) | Shared interface and layout |
| [src/features](../src/features) | Data hooks and feature logic |
| [supabase/migrations](../supabase/migrations) | Versioned schema, permissions and transaction rules |
| [supabase/functions](../supabase/functions) | Email, waitlist and reminder workers |
| [supabase/tests](../supabase/tests) | Database regression checks |

See [deployment and handover](DEPLOYMENT.md) for ownership and [the README](../README.md#expected-hosting-cost) for costs.
